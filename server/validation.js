import {z} from 'zod';
export const fields = z.object({
  type:z.enum(['custodian','guard','driver','vehicle']),
  employeeId:z.string().trim().max(40).transform(v=>v.toUpperCase()).optional(),
  name:z.string().trim().max(120).optional(), mobile:z.string().trim().regex(/^$|^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number').default(''),
  category:z.enum(['permanent','temporary','']).default(''),
  aadhaar:z.string().trim().regex(/^$|^\d{12}$/, 'Aadhaar must contain 12 digits').default(''),
  pan:z.string().trim().toUpperCase().regex(/^$|^[A-Z]{5}\d{4}[A-Z]$/, 'Enter a valid PAN number').default(''),
  address:z.string().trim().max(1000).default(''), gunLicenseNumber:z.string().trim().max(100).default(''), drivingLicenseNumber:z.string().trim().max(100).default(''),
  registration:z.string().trim().max(40).transform(v=>v.toUpperCase()).optional(),vehicleModel:z.string().trim().max(100).optional(),
  chassisNumber:z.string().trim().max(100).default(''),ownerName:z.string().trim().max(120).default(''),
  status:z.enum(['active','inactive']).default('active'),notes:z.string().trim().max(2000).default(''),
}).superRefine((r,ctx)=>{
  const check=(condition,path,message)=>{if(condition)ctx.addIssue({code:'custom',path:[path],message});};
  if(r.type==='vehicle') {check(!r.registration,'registration','Registration number is required');check(!r.vehicleModel,'vehicleModel','Vehicle model is required');}
  else {check(!r.employeeId,'employeeId','Employee ID is required');check(!r.name,'name','Employee name is required');}
  check(r.type==='custodian'&&!r.category,'category','Choose permanent or temporary');
});
export function parseFields(input) {
  const r=fields.parse(input);
  if(r.type==='vehicle'){delete r.employeeId;delete r.name;}
  else{delete r.registration;delete r.vehicleModel;}
  return r;
}
export const expirySchema=z.string().refine(v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(`${v}T12:00:00Z`).toISOString().slice(0,10)===v),'Enter a valid expiry date');
