import {test} from 'node:test';
import assert from 'node:assert/strict';
import {REQUIRED_DOCS,compliance,daysLeft,maskAadhaar} from '../../shared/domain.js';
test('readiness requires each role-specific document, valid certificates and recorded expiry dates',()=>{
  const future='2099-12-31';
  const record={type:'guard',documents:REQUIRED_DOCS.guard.map(key=>({id:key,key,expiry:['pvc','gunLicense'].includes(key)?future:''}))};
  assert.equal(compliance(record).ready,true);
  record.documents.find(d=>d.key==='gunLicense').expiry='2000-01-01';
  assert.equal(compliance(record).ready,false);assert.equal(compliance(record).expired.length,1);
  record.documents.find(d=>d.key==='gunLicense').expiry='';
  assert.equal(compliance(record).undated.length,1);
  record.documents=record.documents.filter(d=>d.key!=='photo');
  assert.deepEqual(compliance(record).missing,['photo']);
});
test('validity lasts through the expiry day in India, independent of host timezone',()=>{
  assert.equal(daysLeft('2026-12-02',new Date('2026-12-02T18:29:00Z')),1);
  assert.equal(daysLeft('2026-12-02',new Date('2026-12-02T18:30:01Z')),-1);
  assert.equal(maskAadhaar('123456789012'),'XXXX XXXX 9012');
  assert.equal(maskAadhaar(''),'Not provided');
});
