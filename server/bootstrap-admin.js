import bcrypt from 'bcryptjs';
import {z} from 'zod';
import {User} from './store.js';

export function adminCredentials(env,context='First administrator setup'){
  const parsed=z.object({
    email:z.string().trim().toLowerCase().email(),
    password:z.string().min(12).refine(value=>Buffer.byteLength(value,'utf8')<=72),
    name:z.string().trim().min(1).max(120),
  }).safeParse({email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD,name:env.ADMIN_NAME||'Branch Manager'});
  if(!parsed.success)throw new Error(`${context} requires ADMIN_EMAIL, ADMIN_PASSWORD (at least 12 characters, at most 72 UTF-8 bytes), and an ADMIN_NAME of 1–120 characters. Enter them in your hosting environment settings.`);
  return parsed.data;
}

// Create only the first administrator. Restarts never reset passwords or add users.
export async function bootstrapAdmin(env=process.env,model=User){
  if(env.BOOTSTRAP_ADMIN!=='true')return {status:'disabled'};
  await model.init();
  if(await model.exists({}))return {status:'exists'};
  const {email,password,name}=adminCredentials(env);
  await model.create({email,name,passwordHash:await bcrypt.hash(password,12)});
  return {status:'created'};
}
