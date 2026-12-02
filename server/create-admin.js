import 'dotenv/config';
import mongoose from 'mongoose';
import {bootstrapAdmin} from './bootstrap-admin.js';
if(!process.env.MONGODB_URI){console.error('Set MONGODB_URI in .env before creating an administrator.');process.exit(1);}
try{
  await mongoose.connect(process.env.MONGODB_URI);
  const result=await bootstrapAdmin({...process.env,BOOTSTRAP_ADMIN:'true'});
  console.log(result.status==='created'?'Administrator created. You can now sign in.':'An administrator already exists. No credentials were changed.');
}finally{await mongoose.disconnect();}
