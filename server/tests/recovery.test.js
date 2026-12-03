import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {recoverAdmin} from '../recover-admin.js';
import {User,createStore} from '../store.js';
import {createApp} from '../app.js';
import request from './http-client.js';

const env={ADMIN_RECOVERY_ID:'test-recovery-001',ADMIN_EMAIL:' Manager@Example.com ',ADMIN_NAME:'Branch Manager',ADMIN_PASSWORD:'A new test password 123'};
function fakeModel(initial=[]){
  const documents=structuredClone(initial),writes=[];
  const model={
    init:async()=>{},
    exists:async query=>documents.some(d=>d.recoveryIds?.includes(query.recoveryIds)),
    find:()=>({limit:async n=>documents.slice(0,n)}),
    findOne:async query=>documents.find(d=>d.email===query.email),
    create:async data=>{documents.push({_id:'created',...data});writes.push({create:data});},
    updateOne:async(query,update)=>{const d=documents.find(d=>d._id===query._id);if(!d)return {matchedCount:0};Object.assign(d,update.$set);d.recoveryIds=[...new Set([...(d.recoveryIds||[]),update.$addToSet.recoveryIds])];writes.push({id:d._id,update});return {matchedCount:1};},
  };return {model,documents,writes};
}
test('normal restarts never attempt administrator recovery',async()=>{
  assert.deepEqual(await recoverAdmin({}, {init(){throw new Error('Must not access model');}}),{status:'disabled'});
});
test('an owner recovery request fixes the sole administrator and cannot be replayed',async()=>{
  const f=fakeModel([{_id:'existing',email:'old@example.com',passwordHash:'old-hash'}]);
  assert.deepEqual(await recoverAdmin(env,f.model),{status:'recovered'});
  assert.equal(f.documents[0].email,'manager@example.com');assert.ok(await bcrypt.compare(env.ADMIN_PASSWORD,f.documents[0].passwordHash));assert.equal(f.documents[0].password,undefined);
  assert.deepEqual(await recoverAdmin({...env,ADMIN_PASSWORD:undefined},f.model),{status:'already-applied'});
  const next={...env,ADMIN_RECOVERY_ID:'test-recovery-002',ADMIN_PASSWORD:'Another test password 456'};
  await recoverAdmin(next,f.model);
  assert.deepEqual(await recoverAdmin(env,f.model),{status:'already-applied'});
  assert.ok(await bcrypt.compare(next.ADMIN_PASSWORD,f.documents[0].passwordHash));assert.equal(f.writes.length,2);
});
test('recovery creates a missing account and validates credentials before changing anything',async()=>{
  const f=fakeModel();assert.deepEqual(await recoverAdmin(env,f.model),{status:'created'});assert.equal(f.documents.length,1);
  const invalid=fakeModel();
  await assert.rejects(recoverAdmin({...env,ADMIN_PASSWORD:'short'},invalid.model),/Administrator recovery requires/);
  await assert.rejects(recoverAdmin({...env,ADMIN_RECOVERY_ID:'bad id'},invalid.model),/ADMIN_RECOVERY_ID/);
  assert.equal(invalid.writes.length,0);
});
test('a database with multiple administrators updates only the matching email',async()=>{
  const f=fakeModel([{_id:'first',email:'manager@example.com',passwordHash:'hash-one'},{_id:'second',email:'other@example.com',passwordHash:'hash-two'}]);
  await assert.rejects(recoverAdmin({...env,ADMIN_EMAIL:'unknown@example.com'},f.model),/must match an existing administrator/);assert.equal(f.writes.length,0);
  await recoverAdmin(env,f.model);assert.equal(f.writes.length,1);assert.equal(f.writes[0].id,'first');assert.equal(f.documents[1].passwordHash,'hash-two');
});
test('login accepts a copied email with surrounding spaces and authenticates the recovered password',async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'cms-login-test-'));
  const passwordHash=await bcrypt.hash(env.ADMIN_PASSWORD,4);
  const lookup=mock.method(User,'findOne',async query=>query.email==='manager@example.com'?{id:'test-admin',name:'Test Manager',email:'manager@example.com',passwordHash}:null);
  try{
    const store=await createStore({demo:true,directory});
    const app=createApp({config:{demo:false,production:false,port:4000,origin:'http://localhost:5173',jwtSecret:'test-only-session-key-at-least-32-characters',cloud:{}},store});
    const agent=request.agent(app);
    await agent.post('/api/auth/login').send({email:'  MANAGER@EXAMPLE.COM ',password:env.ADMIN_PASSWORD}).expect(200);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/login').send({email:'manager@example.com',password:'Wrong password'}).expect(401);
  }finally{lookup.mock.restore();await rm(directory,{recursive:true,force:true});}
});
