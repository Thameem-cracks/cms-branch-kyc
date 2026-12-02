import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root=new URL('../../',import.meta.url);
const pkg=JSON.parse(readFileSync(new URL('package.json',root),'utf8'));
const lock=JSON.parse(readFileSync(new URL('package-lock.json',root),'utf8'));
test('every lockfile package, including optional platform binaries, has a valid version',()=>{
  for(const [location,entry]of Object.entries(lock.packages)){
    if(!location||entry.link)continue;
    assert.match(entry.version||'',/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/,`Missing or invalid version at ${location}`);
    assert.ok(entry.resolved,`Missing download location at ${location}`);
    assert.ok(entry.integrity,`Missing registry integrity at ${location}`);
  }
});
test('direct dependencies are pinned and agree with the lockfile',()=>{
  for(const group of ['dependencies','devDependencies'])for(const [name,version]of Object.entries(pkg[group]||{})){
    assert.match(version,/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/);
    assert.equal(lock.packages[''][group][name],version);
    assert.equal(lock.packages[`node_modules/${name}`].version,version);
  }
});
