import mongoose from 'mongoose';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const documentSchema = new mongoose.Schema({ id: String, key: String, name: String, mime: String, size: Number, expiry: String, publicId: String, localName: String, createdAt: String }, {_id: false});
const recordSchema = new mongoose.Schema({
  id: {type: String, unique: true}, type: {type: String, enum: ['custodian','guard','driver','vehicle'], required: true},
  employeeId: String, name: String, mobile: String, category: String, aadhaar: String, pan: String,
  address: String, gunLicenseNumber: String, drivingLicenseNumber: String,
  registration: String, vehicleModel: String, chassisNumber: String, ownerName: String,
  status: {type: String, enum:['active','inactive']}, notes: String, documents: [documentSchema],
  createdAt: String, updatedAt: String,
}, {versionKey: false});
recordSchema.index({employeeId: 1}, {unique: true, partialFilterExpression: {employeeId: {$type: 'string'}}});
recordSchema.index({registration: 1}, {unique: true, partialFilterExpression: {registration: {$type: 'string'}}});
export const User = mongoose.models.User || mongoose.model('User', new mongoose.Schema({email:{type:String,unique:true},name:String,passwordHash:String,recoveryIds:[String]},{versionKey:false}));
const Record = mongoose.models.Record || mongoose.model('Record', recordSchema);
const Setting = mongoose.models.Setting || mongoose.model('Setting', new mongoose.Schema({id:{type:String,unique:true},value:mongoose.Schema.Types.Mixed},{versionKey:false}));
const Event = mongoose.models.Event || mongoose.model('Event', new mongoose.Schema({id:String,action:String,label:String,at:String,user:String},{versionKey:false}));
export const defaultSettings = {company:'CMS Info Systems Ltd', branch:'Ambattur Branch', bank:'State Bank of India', bankUnit:'SCAB', managerName:'', designation:'Branch Manager', address:'Ambattur, Chennai, Tamil Nadu', signature:null};
function seed() {
  const now = new Date().toISOString();
  const employees = [
    ['custodian','DEMO-C001','Arun Kumar','permanent','active'],
    ['custodian','DEMO-C002','S. Balaji','temporary','active'],
    ['custodian','DEMO-C003','M. Karthik','permanent','active'],
    ['custodian','DEMO-C004','R. Vignesh','temporary','inactive'],
    ['guard','DEMO-G001','R. Saravanan','','active'],
    ['guard','DEMO-G002','V. Senthil','','active'],
    ['driver','DEMO-D001','P. Manikandan','','active'],
    ['driver','DEMO-D002','A. Prakash','','active'],
  ].map(([type,employeeId,name,category,status]) => ({id:randomUUID(),type,employeeId,name,category,status,mobile:'',aadhaar:'',pan:'',documents:[],createdAt:now,updatedAt:now,notes:'Fictional demo record. Replace with your own details.'}));
  const vehicles = ['DEMO-VEH-01','DEMO-VEH-02','DEMO-VEH-03'].map((registration,i)=>({id:randomUUID(),type:'vehicle',registration,vehicleModel:['Tata 407 • Cash van','Ashok Leyland Dost','Mahindra Bolero • Cash van'][i],ownerName:'CMS Info Systems Ltd',status:i===2?'inactive':'active',documents:[],createdAt:now,updatedAt:now,notes:'Fictional demo vehicle.'}));
  return {records:[...employees,...vehicles],settings:defaultSettings,events:[]};
}
export async function createStore({demo, mongoUri, directory = path.resolve('data')}) {
  if (!demo) {
    await mongoose.connect(mongoUri);
    await Record.init();
    return {
      directory,
      records: () => Record.find({}, {_id:0}).lean(),
      get: id => Record.findOne({id}, {_id:0}).lean(),
      save: async r => {await Record.replaceOne({id:r.id},r,{upsert:true,runValidators:true});return r;},
      remove: id => Record.deleteOne({id}),
      settings: async () => ({...defaultSettings,...(await Setting.findOne({id:'branch'}).lean())?.value}),
      saveSettings: async s => {await Setting.updateOne({id:'branch'},{$set:{value:s}},{upsert:true});return s;},
      events: () => Event.find({}, {_id:0}).sort({at:-1}).limit(30).lean(),
      event: e => Event.create(e),
    };
  }
  await mkdir(directory,{recursive:true});
  const file=path.join(directory,'demo.json');
  let db;
  try {db=JSON.parse(await readFile(file,'utf8'));} catch(e) {if(e.code!=='ENOENT') throw e; db=seed(); await writeFile(file,JSON.stringify(db,null,2));}
  let queue=Promise.resolve();
  const persist=() => {const snapshot=JSON.stringify(db,null,2);const operation=queue.then(async()=>{await writeFile(`${file}.tmp`,snapshot);await rename(`${file}.tmp`,file);});queue=operation.catch(()=>{});return operation;};
  const copy=x=>structuredClone(x);
  return {
    directory,
    records:async()=>copy(db.records), get:async id=>copy(db.records.find(r=>r.id===id)),
    save:async r=>{const i=db.records.findIndex(x=>x.id===r.id);if(i>=0)db.records[i]=copy(r);else db.records.push(copy(r));await persist();return copy(r);},
    remove:async id=>{db.records=db.records.filter(r=>r.id!==id);await persist();},
    settings:async()=>copy(db.settings), saveSettings:async s=>{db.settings=copy(s);await persist();return copy(s);},
    events:async()=>copy(db.events.slice(0,30)), event:async e=>{db.events.unshift(e);db.events=db.events.slice(0,200);await persist();},
  };
}
