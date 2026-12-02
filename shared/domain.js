export const TYPES = ['custodian', 'guard', 'driver', 'vehicle'];
export const TYPE_LABELS = { custodian: 'Custodian', guard: 'Armed guard', driver: 'Driver', vehicle: 'Vehicle' };
export const DOC_LABELS = {
  photo: 'Candidate photo', companyId: 'Company ID card', aadhaar: 'Aadhaar card',
  pan: 'PAN card', pvc: 'Police verification certificate', gunLicense: 'Gun licence',
  signature: 'Employee signature', drivingLicense: 'Driving licence',
  rc: 'RC book', fitness: 'Fitness certificate', pollution: 'Pollution certificate', insurance: 'Insurance copy',
};
export const REQUIRED_DOCS = {
  custodian: ['photo', 'companyId', 'aadhaar', 'pan', 'pvc', 'signature'],
  guard: ['photo', 'companyId', 'aadhaar', 'pan', 'pvc', 'gunLicense', 'signature'],
  driver: ['photo', 'companyId', 'aadhaar', 'pan', 'pvc', 'drivingLicense', 'signature'],
  vehicle: ['rc', 'fitness', 'pollution', 'insurance'],
};
export const EXPIRING_DOCS = ['pvc', 'gunLicense', 'drivingLicense', 'fitness', 'pollution', 'insurance'];
export const title = r => r.type === 'vehicle' ? r.registration : r.name;
export const identifier = r => r.type === 'vehicle' ? r.vehicleModel : r.employeeId;
export function daysLeft(date, now = new Date()) {
  if (!date) return null;
  const delta=(new Date(`${date}T23:59:59+05:30`).getTime() - now.getTime()) / 86400000;
  return delta < 0 ? Math.floor(delta) : Math.ceil(delta);
}
export function compliance(record) {
  const required = REQUIRED_DOCS[record.type];
  const missing = required.filter(key => !record.documents.some(d => d.key === key));
  const expired = record.documents.filter(d => daysLeft(d.expiry) !== null && daysLeft(d.expiry) < 0);
  const expiring = record.documents.filter(d => daysLeft(d.expiry) !== null && daysLeft(d.expiry) >= 0 && daysLeft(d.expiry) <= 30);
  const undated = record.documents.filter(d => EXPIRING_DOCS.includes(d.key) && !d.expiry);
  return { missing, expired, expiring, undated, uploaded: required.length - missing.length, total: required.length,
    ready: missing.length === 0 && expired.length === 0 && undated.length === 0 };
}
export const maskAadhaar = value => value ? `XXXX XXXX ${value.slice(-4)}` : 'Not provided';
export const formatDate = value => value ? new Date(value.length === 10 ? `${value}T12:00:00+05:30` : value).toLocaleDateString('en-IN', {day:'2-digit', month:'short', year:'numeric', timeZone:'Asia/Kolkata'}) : '—';
