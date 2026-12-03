import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from './http-client.js';
import {createStore} from '../store.js';
import {createApp} from '../app.js';
import {loadConfig,validateConfig} from '../config.js';
import {consumeAccessLink,initializeWorkspace} from '../../src/access.js';

const key='test-only-random-private-dashboard-key-1234567890';
const config={demo:false,production:true,port:4000,origin:'https://kyc.example.com',accessMode:'private-link',dashboardKey:key,ownerName:'Branch Owner',jwtSecret:'test-only-jwt-signing-secret-at-least-32-characters',cloud:{}};
let directory,store,app;
before(async()=>{directory=await mkdtemp(path.join(os.tmpdir(),'cms-private-test-'));store=await createStore({demo:true,directory});app=createApp({config,store});});
after(async()=>{await rm(directory,{recursive:true,force:true});});
const cookieFrom=r=>{const value=r.headers['set-cookie'];return (Array.isArray(value)?value[0]:value).split(';')[0];};
test('private mode exposes neither records nor documents without its owner session',async()=>{
  const health=await request(app).get('/api/health').expect(200);
  assert.equal(health.body.accessMode,'private-link');assert.equal(JSON.stringify(health.body).includes(key),false);
  await request(app).get('/api/workspace').expect(401);
  await request(app).get('/api/files/unknown').expect(401);
  await request(app).post('/api/records').send({}).expect(401);
  await request(app).post('/api/auth/login').send({email:'owner@example.com',password:'Anything'}).expect(404);
  await request(app).post('/api/auth/demo').expect(404);
});
test('a valid private link opens the workspace with a secure 30-day HttpOnly session',async()=>{
  const agent=request.agent(app);
  await agent.post('/api/auth/access').send({key:'wrong-private-dashboard-key-1234567890'}).expect(401);
  const opened=await agent.post('/api/auth/access').send({key}).expect(200);
  assert.equal(opened.body.user.id,'branch-owner');assert.equal(opened.body.user.name,'Branch Owner');
  const headers=String(opened.headers['set-cookie']);assert.match(headers,/HttpOnly/);assert.match(headers,/Secure/);assert.match(headers,/SameSite=Strict/);assert.match(headers,/Max-Age=2592000/);
  await agent.get('/api/workspace').expect(200);
  const r=await agent.post('/api/records').send({type:'vehicle',registration:'TEST-PRIVATE-01',vehicleModel:'Test cash van',status:'active'}).expect(201);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  // Use a real local fixture file to test the protected proxy without contacting
  // Cloudinary; real uploads are covered separately by the storage/API tests.
  await mkdir(path.join(directory,'uploads'),{recursive:true});await writeFile(path.join(directory,'uploads','private-rc.png'),png);
  const saved=await store.get(r.body.id);saved.documents.push({id:'private-rc-test',key:'rc',name:'rc.png',mime:'image/png',size:png.length,localName:'private-rc.png'});await store.save(saved);
  const image=await agent.get('/api/files/private-rc-test').expect(200);assert.deepEqual(image.body,png);
  await request(app).get('/api/files/private-rc-test').expect(401);
  await agent.post('/api/auth/logout').expect(200);await agent.get('/api/workspace').expect(401);
});
test('rotating the access key revokes previous links and sessions; legacy login tokens cannot bypass it',async()=>{
  const old=await request(app).post('/api/auth/access').send({key}).expect(200);
  const rotated=createApp({config:{...config,dashboardKey:'replacement-random-private-key-9876543210'},store});
  await request(rotated).get('/api/workspace').set('Cookie',cookieFrom(old)).expect(401);
  await request(rotated).post('/api/auth/access').send({key}).expect(401);
  await request(rotated).post('/api/auth/access').send({key:'replacement-random-private-key-9876543210'}).expect(200);
  const legacy=jwt.sign({id:'admin',name:'Administrator'},config.jwtSecret,{algorithm:'HS256'});
  await request(app).get('/api/workspace').set('Cookie',`cms_session=${legacy}`).expect(401);
  const passwordMode=createApp({config:{...config,accessMode:'password'},store});
  await request(passwordMode).get('/api/workspace').set('Cookie',cookieFrom(old)).expect(401);
});
test('private-link exchange retains origin protection',async()=>{
  await request(app).post('/api/auth/access').set('Origin','https://untrusted.example').send({key}).expect(403);
});
test('production private mode fails closed without a sufficiently long access key',()=>{
  const env={NODE_ENV:'production',DEMO_MODE:'false',ACCESS_MODE:'private-link',APP_ORIGIN:'https://kyc.example.com',JWT_SECRET:config.jwtSecret,MONGODB_URI:'mongodb://test.invalid/cms',CLOUDINARY_CLOUD_NAME:'test',CLOUDINARY_API_KEY:'test',CLOUDINARY_API_SECRET:'test'};
  for(const value of ['', 'short', 'a'.repeat(31), 'a'.repeat(32)+' ', '"'+'a'.repeat(32)+'"'])assert.throws(()=>validateConfig(loadConfig({...env,DASHBOARD_ACCESS_KEY:value})),/DASHBOARD_ACCESS_KEY/);
  assert.doesNotThrow(()=>validateConfig(loadConfig({...env,DASHBOARD_ACCESS_KEY:key})));
});
test('private fragments are consumed without leaking into page URLs and preserve plus characters',()=>{
  const urls=[];const history={replaceState(_state,_title,url){urls.push(url);}};
  const result=consumeAccessLink({hash:'#access=abc+def%2Fghi%3D',pathname:'/',search:'?view=overview'},history);
  assert.equal(result.key,'abc+def/ghi=');assert.deepEqual(urls,['/?view=overview']);
  const invalid=consumeAccessLink({hash:'#access=bad%escape',pathname:'/',search:''},history);
  assert.equal(invalid.key,null);assert.ok(invalid.error);assert.equal(invalid.error.includes('bad%escape'),false);
});
test('workspace initialization opens private links or existing sessions without an admin form',async()=>{
  const calls=[];const session={user:{id:'branch-owner'}};
  const call=async(url,options)=>{calls.push({url,options});return url==='/health'?{mode:'connected',accessMode:'private-link'}:session;};
  const opened=await initializeWorkspace(call,key);assert.equal(opened.session,session);assert.deepEqual(calls.map(c=>c.url),['/health','/auth/access']);assert.equal(calls[1].options.body.key,key);
  calls.length=0;await initializeWorkspace(call,null);assert.deepEqual(calls.map(c=>c.url),['/health','/auth/me']);
});
test('local demo starts automatically and unauthorized public visits stay outside the workspace',async()=>{
  const calls=[];await initializeWorkspace(async url=>{calls.push(url);return url==='/health'?{mode:'demo',accessMode:'demo'}:{user:{id:'demo-manager'}};},null);
  assert.deepEqual(calls,['/health','/auth/demo']);
  const result=await initializeWorkspace(async url=>{if(url==='/health')return {mode:'connected',accessMode:'private-link'};throw Object.assign(new Error('Private link required'),{status:401});},null);
  assert.equal(result.session,null);
  await assert.rejects(initializeWorkspace(async url=>{if(url==='/health')return {mode:'connected',accessMode:'private-link'};throw Object.assign(new Error('Server unavailable'),{status:503});},null),/Server unavailable/);
});
