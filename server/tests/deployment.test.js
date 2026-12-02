import {test} from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {loadConfig,validateConfig,listenHost} from '../config.js';
import {bootstrapAdmin} from '../bootstrap-admin.js';

const hosted={NODE_ENV:'production',DEMO_MODE:'false',RENDER:'true',RENDER_EXTERNAL_URL:'https://cms-test.onrender.com',PORT:'10000',JWT_SECRET:'test-only-secret-with-at-least-32-characters',MONGODB_URI:'mongodb://test.invalid/cms',CLOUDINARY_CLOUD_NAME:'test',CLOUDINARY_API_KEY:'test-key',CLOUDINARY_API_SECRET:'test-secret'};
test('Render configuration uses its assigned port, external HTTPS origin and public bind address',()=>{
  const c=loadConfig(hosted);assert.doesNotThrow(()=>validateConfig(c));assert.equal(c.port,10000);assert.equal(c.origin,'https://cms-test.onrender.com');assert.equal(listenHost(c,hosted),'0.0.0.0');
});
test('a custom domain overrides the Render hostname while the local demo remains loopback-only',()=>{
  const c=loadConfig({...hosted,APP_ORIGIN:'https://kyc.example.com/'});assert.equal(c.origin,'https://kyc.example.com');assert.doesNotThrow(()=>validateConfig(c));
  assert.equal(listenHost(loadConfig({}),{HOST:'0.0.0.0',RENDER:'true'}),'127.0.0.1');
});
test('production rejects demo mode, HTTP origins, origin paths and missing signing secrets',()=>{
  for(const changes of [{DEMO_MODE:'true'},{APP_ORIGIN:'http://example.com'},{APP_ORIGIN:'https://example.com/path'},{JWT_SECRET:''}])assert.throws(()=>validateConfig(loadConfig({...hosted,...changes})));
});
test('disabled bootstrap never touches the administrator model',async()=>{
  assert.deepEqual(await bootstrapAdmin({}, {init(){throw new Error('Should not query the database');}}),{status:'disabled'});
});
test('first-boot setup hashes the password and never changes credentials on later starts',async()=>{
  const created=[];const model={init:async()=>{},exists:async()=>created.length>0,create:async data=>created.push(data)};
  const env={BOOTSTRAP_ADMIN:'true',ADMIN_EMAIL:'  MANAGER@EXAMPLE.COM ',ADMIN_NAME:'Branch Manager',ADMIN_PASSWORD:'A long test password 123'};
  assert.deepEqual(await bootstrapAdmin(env,model),{status:'created'});
  assert.equal(created[0].email,'manager@example.com');assert.equal(created[0].password,undefined);assert.ok(await bcrypt.compare(env.ADMIN_PASSWORD,created[0].passwordHash));
  assert.deepEqual(await bootstrapAdmin({...env,ADMIN_EMAIL:'other@example.com',ADMIN_PASSWORD:'Different long password'},model),{status:'exists'});
  assert.deepEqual(await bootstrapAdmin({BOOTSTRAP_ADMIN:'true'},model),{status:'exists'});assert.equal(created.length,1);
});
test('first-boot setup rejects incomplete or weak credentials before creating a user',async()=>{
  let creates=0;const model={init:async()=>{},exists:async()=>false,create:async()=>creates++};
  for(const env of [{},{ADMIN_EMAIL:'not-an-email',ADMIN_PASSWORD:'A long password 123'},{ADMIN_EMAIL:'a@example.com',ADMIN_PASSWORD:'short'},{ADMIN_EMAIL:'a@example.com',ADMIN_PASSWORD:'a'.repeat(73)}])await assert.rejects(bootstrapAdmin({BOOTSTRAP_ADMIN:'true',...env},model),/First administrator setup requires/);
  assert.equal(creates,0);
});
