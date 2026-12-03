import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import {randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {readFile,writeFile,unlink,mkdir} from 'node:fs/promises';
import {Readable} from 'node:stream';
import path from 'node:path';
import {z} from 'zod';
import {User} from './store.js';
import {parseFields,expirySchema} from './validation.js';
import {REQUIRED_DOCS,title} from '../shared/domain.js';
import {cloudClient} from './cloudinary.js';

function detect(buffer) {
  if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return ['image/png','png'];
  if(buffer[0]===255&&buffer[1]===216&&buffer[2]===255)return ['image/jpeg','jpg'];
  if(buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP')return ['image/webp','webp'];
  throw Object.assign(new Error('Upload a genuine JPG, PNG or WebP image. For a multi-page document, upload each scanned page separately.'),{status:400});
}
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export function createApp({config:c,store}) {
  const app=express();
  const privateAccess=!c.demo&&c.accessMode==='private-link';
  const accessMode=c.demo?'demo':privateAccess?'private-link':'password';
  const keyHash=createHash('sha256').update(c.dashboardKey||'').digest();
  const keyVersion=keyHash.toString('hex');
  app.disable('x-powered-by');
  app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'",'data:','blob:'],workerSrc:["'self'",'blob:'],connectSrc:["'self'"],fontSrc:["'self'",'data:'],objectSrc:["'none'"],frameAncestors:["'none'"]},useDefaults:true},crossOriginEmbedderPolicy:false,strictTransportSecurity:c.production?undefined:false}));
  app.use(express.json({limit:'100kb'}));
  app.use((req,_res,next)=>{req.cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(item=>item.trim().split(/=(.*)/s)).filter(parts=>parts.length>=2).map(([key,value])=>[key,value]));next();});
  app.use('/api',(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  app.use('/api',(req,res,next)=>{
    if(!['GET','HEAD','OPTIONS'].includes(req.method)) {
      const origin=req.get('origin');
      const allowed=new Set([c.origin]);
      if(!c.production){allowed.add('http://localhost:5173');allowed.add('http://127.0.0.1:5173');allowed.add(`http://127.0.0.1:${c.port}`);allowed.add(`http://localhost:${c.port}`);}
      if(origin&&!allowed.has(origin))return res.status(403).json({message:'Request origin is not allowed.'});
      if(req.get('sec-fetch-site')==='cross-site')return res.status(403).json({message:'Cross-site request blocked.'});
    }next();
  });
  const attempts=new Map();
  function loginLimiter(req,res,next){
    const now=Date.now();
    for(const [key,value]of attempts)if(value.until<=now)attempts.delete(key);
    const key=req.ip,entry=attempts.get(key)||{count:0,until:now+15*60*1000};
    if(entry.count>=20){res.set('Retry-After',String(Math.ceil((entry.until-now)/1000)));return res.status(429).json({message:'Too many sign-in attempts. Try again in 15 minutes.'});}
    entry.count++;attempts.set(key,entry);next();
  }
  app.get('/api/health',(_req,res)=>res.json({ok:true,mode:c.demo?'demo':'connected',accessMode}));
  const cookie={httpOnly:true,sameSite:'strict',secure:c.production,path:'/',maxAge:privateAccess?30*24*3600000:8*3600000};
  function signIn(res,user,claims={}) {const token=jwt.sign({id:user.id,name:user.name,email:user.email,...claims},c.jwtSecret,{expiresIn:privateAccess?'30d':'8h',algorithm:'HS256'});res.cookie('cms_session',token,cookie);return res.json({user,mode:c.demo?'demo':'connected',accessMode});}
  app.post('/api/auth/access',loginLimiter,(_req,res,next)=>{
    if(!privateAccess)return res.status(404).json({message:'Private dashboard access is not enabled.'});
    const input=z.object({key:z.string().min(32).max(256)}).safeParse(_req.body);
    if(!input.success||!timingSafeEqual(createHash('sha256').update(input.data.key).digest(),keyHash))return res.status(401).json({message:'This private dashboard link is invalid or has been replaced. Open your current private link.'});
    signIn(res,{id:'branch-owner',name:c.ownerName||'Branch Manager',email:''},{access:'private-link',keyVersion});
  });
  app.post('/api/auth/demo',loginLimiter,(_req,res)=>{if(!c.demo)return res.status(404).json({message:'Not available'});signIn(res,{id:'demo-manager',name:'Branch Manager',email:'demo@cms.local'});});
  app.post('/api/auth/login',loginLimiter,async(req,res)=>{
    if(privateAccess)return res.status(404).json({message:'Email/password login is disabled. Open your private dashboard link.'});
    if(c.demo)return res.status(400).json({message:'Use Explore demo to enter the demo workspace.'});
    const {email,password}=z.object({email:z.string().trim().toLowerCase().email(),password:z.string().min(1).max(128)}).parse(req.body);
    const user=await User.findOne({email:email.toLowerCase()});
    if(!user||!await bcrypt.compare(password,user.passwordHash))return res.status(401).json({message:'Email or password is incorrect.'});
    signIn(res,{id:user.id,name:user.name,email:user.email});
  });
  app.post('/api/auth/logout',(_req,res)=>res.clearCookie('cms_session',{...cookie,maxAge:undefined}).json({ok:true}));
  app.use('/api',(req,res,next)=>{
    try {
      req.user=jwt.verify(req.cookies.cms_session,c.jwtSecret,{algorithms:['HS256']});
      if(privateAccess&&(req.user.access!=='private-link'||req.user.keyVersion!==keyVersion))throw new Error('Private access changed');
      if(!privateAccess&&req.user.access==='private-link')throw new Error('Access mode changed');
      next();
    }
    catch {res.status(401).json({message:privateAccess?'Open your private dashboard link to continue.':'Please sign in to continue.'});}
  });
  app.get('/api/auth/me',(req,res)=>res.json({user:{id:req.user.id,name:req.user.name,email:req.user.email},mode:c.demo?'demo':'connected',accessMode}));
  app.get('/api/workspace',async(_req,res)=>res.json({records:await store.records(),settings:await store.settings(),events:await store.events()}));
  // Serialize writes in this single-process branch server to prevent two uploads
  // or edits from overwriting each other's document arrays.
  let writeQueue=Promise.resolve();
  app.use('/api',async(req,res,next)=>{
    if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
    const previous=writeQueue;let release;
    writeQueue=new Promise(resolve=>{release=resolve;});
    await previous;
    if(res.destroyed){release();return;}
    let released=false;const done=()=>{if(!released){released=true;release();}};
    res.once('finish',done);res.once('close',done);next();
  });
  const audit=async(req,action,label)=>store.event({id:randomUUID(),action,label,at:new Date().toISOString(),user:req.user.name});
  const load=async id=>{const r=await store.get(id);if(!r)throw fail('Record not found.',404);return r;};
  async function assertUnique(r,id) {
    const records=await store.records();
    if(records.some(x=>x.id!==id&&(r.type==='vehicle'?x.type==='vehicle'&&x.registration===r.registration:x.type!=='vehicle'&&x.employeeId===r.employeeId))) throw fail(r.type==='vehicle'?'This vehicle registration already exists.':'This employee ID already exists.',409);
  }
  app.post('/api/records',async(req,res)=>{
    const data=parseFields(req.body);await assertUnique(data);
    const now=new Date().toISOString();
    const r=await store.save({...data,id:randomUUID(),documents:[],createdAt:now,updatedAt:now});
    await audit(req,'created',title(r));res.status(201).json(r);
  });
  app.put('/api/records/:id',async(req,res)=>{
    const current=await load(req.params.id),data=parseFields(req.body);
    if(data.type!==current.type)throw fail('The master type cannot be changed.');
    await assertUnique(data,current.id);
    const r=await store.save({...current,...data,updatedAt:new Date().toISOString()});
    await audit(req,'updated',title(r));res.json(r);
  });
  app.patch('/api/records/:id/status',async(req,res)=>{
    const {status}=z.object({status:z.enum(['active','inactive'])}).parse(req.body),r=await load(req.params.id);
    r.status=status;r.updatedAt=new Date().toISOString();await store.save(r);await audit(req,status==='active'?'activated':'deactivated',title(r));res.json(r);
  });
  const cloudinary=cloudClient(c.cloud);
  const localDir=path.join(store.directory,'uploads');
  const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:10*1024*1024,files:1,fields:5}});
  async function saveFile(file,key,expiry='') {
    if(!file)throw fail('Choose a file to upload.');
    const [mime,ext]=detect(file.buffer);
    if(['photo','signature','managerSignature'].includes(key)&&mime==='application/pdf')throw fail('Photos and signatures must be JPG, PNG or WebP images.');
    const id=randomUUID(),base={id,key,name:file.originalname.replace(/[^a-zA-Z0-9._ ()-]/g,'_').slice(0,120),mime,size:file.size,expiry:expirySchema.parse(expiry),createdAt:new Date().toISOString()};
    if(c.demo){await mkdir(localDir,{recursive:true});const localName=`${id}.${ext}`;await writeFile(path.join(localDir,localName),file.buffer);return {...base,localName};}
    const publicId=`cms-kyc/${id}.${ext}`;
    await cloudinary.upload(publicId,{buffer:file.buffer,mime,name:base.name});
    return {...base,publicId};
  }
  async function destroy(doc){if(doc.localName)await unlink(path.join(localDir,path.basename(doc.localName))).catch(e=>{if(e.code!=='ENOENT')throw e;});else if(doc.publicId){const result=await cloudinary.destroy(doc.publicId);if(!['ok','not found'].includes(result.result))throw fail('Could not remove the Cloudinary document. Please retry.',502);}}
  app.post('/api/records/:id/documents',upload.single('file'),async(req,res)=>{
    const r=await load(req.params.id),key=req.body.key;
    if(!REQUIRED_DOCS[r.type].includes(key))throw fail('Invalid document type for this master.');
    if(r.documents.filter(d=>d.key===key).length>=10)throw fail('A maximum of 10 files is allowed per document type.');
    const doc=await saveFile(req.file,key,req.body.expiry||'');
    r.documents.push(doc);r.updatedAt=new Date().toISOString();
    try {await store.save(r);}catch(e){await destroy(doc);throw e;}
    await audit(req,'uploaded document for',title(r));res.status(201).json(r);
  });
  app.patch('/api/records/:id/documents/:docId',async(req,res)=>{
    const r=await load(req.params.id),d=r.documents.find(x=>x.id===req.params.docId);if(!d)throw fail('Document not found.',404);
    d.expiry=expirySchema.parse(req.body.expiry);r.updatedAt=new Date().toISOString();await store.save(r);await audit(req,'updated document expiry for',title(r));res.json(r);
  });
  app.delete('/api/records/:id/documents/:docId',async(req,res)=>{
    const r=await load(req.params.id),d=r.documents.find(x=>x.id===req.params.docId);if(!d)throw fail('Document not found.',404);
    await destroy(d);r.documents=r.documents.filter(x=>x.id!==d.id);r.updatedAt=new Date().toISOString();await store.save(r);await audit(req,'removed document from',title(r));res.json(r);
  });
  app.delete('/api/records/:id',async(req,res)=>{
    const r=await load(req.params.id);
    for(const d of r.documents)await destroy(d);
    await store.remove(r.id);await audit(req,'deleted',title(r));res.json({ok:true});
  });
  app.get('/api/files/:id',async(req,res)=>{
    let doc=(await store.settings()).signature;
    if(doc?.id!==req.params.id)doc=(await store.records()).flatMap(r=>r.documents).find(d=>d.id===req.params.id);
    if(!doc)throw fail('File not found.',404);
    res.set({'Content-Type':doc.mime,'Content-Disposition':`inline; filename="${doc.name.replace(/["\r\n]/g,'_')}"`,'X-Content-Type-Options':'nosniff'});
    if(doc.localName)return res.send(await readFile(path.join(localDir,path.basename(doc.localName))));
    const url=cloudinary.downloadUrl(doc.publicId);
    const upstream=await fetch(url,{signal:AbortSignal.timeout(30000)});
    if(!upstream.ok)throw fail('Cloudinary could not deliver this document. Please retry.',502);
    Readable.fromWeb(upstream.body).on('error',()=>res.destroy()).pipe(res);
  });
  app.put('/api/settings',async(req,res)=>{
    const data=z.object({company:z.string().trim().min(1).max(100),branch:z.string().trim().min(1).max(100),bank:z.string().trim().min(1).max(100),bankUnit:z.string().trim().max(100),managerName:z.string().trim().max(120),designation:z.string().trim().min(1).max(100),address:z.string().trim().max(500)}).parse(req.body);
    const s=await store.saveSettings({...await store.settings(),...data});await audit(req,'updated','Branch settings');res.json(s);
  });
  app.post('/api/settings/signature',upload.single('file'),async(req,res)=>{
    const s=await store.settings(),doc=await saveFile(req.file,'managerSignature');
    try{await store.saveSettings({...s,signature:doc});}catch(e){await destroy(doc);throw e;}
    if(s.signature)await destroy(s.signature);
    await audit(req,'updated','Manager signature');res.json({...s,signature:doc});
  });
  app.delete('/api/settings/signature',async(req,res)=>{const s=await store.settings();if(s.signature)await destroy(s.signature);await store.saveSettings({...s,signature:null});await audit(req,'removed','Manager signature');res.json({...s,signature:null});});
  app.use('/api',(_req,res)=>res.status(404).json({message:'API route not found.'}));
  const dist=path.resolve('dist');
  app.use(express.static(dist));
  app.get('/{*path}',(_req,res)=>res.sendFile(path.join(dist,'index.html')));
  app.use((err,_req,res,_next)=>{
    if(res.headersSent)return res.end();
    if(err instanceof z.ZodError)return res.status(400).json({message:err.issues.map(x=>x.message).join('. ')});
    if(err.code==='LIMIT_FILE_SIZE')return res.status(400).json({message:'File is too large. Maximum size is 10 MB.'});
    if(err.code===11000)return res.status(409).json({message:'Employee ID or registration number already exists.'});
    if(err instanceof multer.MulterError)return res.status(400).json({message:'Upload one file at a time (maximum 10 MB).'});
    if(!err.status)console.error('Request failed:',err.name,err.code||'');
    res.status(err.status||500).json({message:err.status?err.message:'Something went wrong. Please retry or check the server logs.'});
  });
  return app;
}
