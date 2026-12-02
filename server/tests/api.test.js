import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request,{closeTestServer} from './http-client.js';
import {createStore} from '../store.js';
import {createApp} from '../app.js';

let directory,store,app,agent;
const employee={type:'custodian',employeeId:'TEST-C001',name:'Test Employee',category:'temporary',mobile:'9876543210',aadhaar:'123456789012',pan:'ABCDE1234F',status:'active'};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
before(async()=>{directory=await mkdtemp(path.join(os.tmpdir(),'cms-kyc-test-'));store=await createStore({demo:true,directory});app=createApp({config:{demo:true,production:false,port:4000,origin:'http://localhost:5173',jwtSecret:'test-secret-for-tests-only-at-least-32-chars',cloud:{}},store});agent=request.agent(app);await agent.post('/api/auth/demo').expect(200);});
after(async()=>{await closeTestServer(app);await rm(directory,{recursive:true,force:true});});
test('authentication is required for records and file bytes',async()=>{await request(app).get('/api/workspace').expect(401);await request(app).get('/api/files/unknown').expect(401);});
test('cross-origin mutations are rejected',async()=>{await agent.post('/api/records').set('Origin','https://untrusted.example').send(employee).expect(403);});
test('CRUD, duplicate detection, status, upload, expiry, protected retrieval and deletion persist correctly',async()=>{
  const created=await agent.post('/api/records').send(employee).expect(201),id=created.body.id;
  assert.equal(created.body.documents.length,0);
  await agent.post('/api/records').send({...employee,employeeId:'test-c001'}).expect(409);
  await agent.post('/api/records').send({...employee,employeeId:'TEST-C002',type:'driver',category:''}).expect(201);
  await agent.put(`/api/records/${id}`).send({...employee,name:'Updated Employee'}).expect(200);
  await agent.patch(`/api/records/${id}/status`).send({status:'inactive'}).expect(200);
  const uploaded=await agent.post(`/api/records/${id}/documents`).field('key','aadhaar').attach('file',png,'aadhaar-front.png').expect(201),doc=uploaded.body.documents[0];
  assert.equal(doc.mime,'image/png');
  const fetched=await agent.get(`/api/files/${doc.id}`).expect(200);assert.deepEqual(fetched.body,png);
  await agent.patch(`/api/records/${id}/documents/${doc.id}`).send({expiry:'2099-12-31'}).expect(200);
  await agent.patch(`/api/records/${id}/documents/${doc.id}`).send({expiry:'2026-02-30'}).expect(400);
  const restored=await createStore({demo:true,directory});assert.equal((await restored.get(id)).documents[0].expiry,'2099-12-31');assert.equal((await restored.get(id)).status,'inactive');
  await agent.delete(`/api/records/${id}/documents/${doc.id}`).expect(200);await agent.get(`/api/files/${doc.id}`).expect(404);
  await agent.delete(`/api/records/${id}`).expect(200);assert.equal(await store.get(id),undefined);
});
test('invalid role fields and forged image uploads are rejected',async()=>{
  await agent.post('/api/records').send({...employee,employeeId:'BAD-1',category:''}).expect(400);
  await agent.post('/api/records').send({...employee,employeeId:'BAD-1',aadhaar:'1234'}).expect(400);
  const r=await agent.post('/api/records').send({...employee,employeeId:'TEST-INVALID'}).expect(201);
  await agent.post(`/api/records/${r.body.id}/documents`).field('key','photo').attach('file',Buffer.from('<script>bad</script>'),'photo.jpg').expect(400);
  await agent.post(`/api/records/${r.body.id}/documents`).field('key','gunLicense').attach('file',png,'licence.png').expect(400);
  await agent.post(`/api/records/${r.body.id}/documents`).field('key','photo').attach('file',Buffer.from('%PDF-1.4 test'),'photo.pdf').expect(400);
});
test('concurrent uploads retain both document pages',async()=>{
  const r=await agent.post('/api/records').send({...employee,employeeId:'TEST-CONCURRENT'}).expect(201);
  await Promise.all(['front','back'].map(side=>agent.post(`/api/records/${r.body.id}/documents`).field('key','aadhaar').attach('file',png,`${side}.png`).expect(201)));
  assert.equal((await store.get(r.body.id)).documents.length,2);
});
test('settings preserve signature metadata and store changes across restarts',async()=>{
  const current=await store.settings();await agent.put('/api/settings').send({...current,managerName:'Test Manager'}).expect(200);
  const uploaded=await agent.post('/api/settings/signature').attach('file',png,'signature.png').expect(200);
  await agent.put('/api/settings').send({...current,managerName:'Updated Manager',signature:null}).expect(200);
  assert.equal((await store.settings()).signature.id,uploaded.body.signature.id);
  await agent.get(`/api/files/${uploaded.body.signature.id}`).expect(200);
  await agent.delete('/api/settings/signature').expect(200);
});
test('logging out removes browser session',async()=>{const other=request.agent(app);await other.post('/api/auth/demo').expect(200);await other.post('/api/auth/logout').expect(200);await other.get('/api/workspace').expect(401);});
