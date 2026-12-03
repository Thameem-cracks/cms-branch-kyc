import bcrypt from 'bcryptjs';
import {User} from './store.js';
import {adminCredentials} from './bootstrap-admin.js';

// Hosting owners opt in through private environment settings. No HTTP recovery
// route exists, and an applied request ID cannot run again on later restarts.
export async function recoverAdmin(env=process.env,model=User){
  const requestId=(env.ADMIN_RECOVERY_ID||'').trim();
  if(!requestId)return {status:'disabled'};
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{7,99}$/.test(requestId))throw new Error('ADMIN_RECOVERY_ID must be a new identifier of 8–100 letters, numbers, dots, underscores or hyphens.');
  await model.init();
  if(await model.exists({recoveryIds:requestId}))return {status:'already-applied'};
  const {email,password,name}=adminCredentials(env,'Administrator recovery');
  const candidates=await model.find({}).limit(2);
  let target=candidates[0];
  if(candidates.length>1){
    target=await model.findOne({email});
    if(!target)throw new Error('Administrator recovery found multiple accounts. ADMIN_EMAIL must match an existing administrator; no credentials were changed.');
  }
  const passwordHash=await bcrypt.hash(password,12);
  if(!target){
    await model.create({email,name,passwordHash,recoveryIds:[requestId]});
    return {status:'created'};
  }
  const result=await model.updateOne({_id:target._id},{$set:{email,name,passwordHash},$addToSet:{recoveryIds:requestId}});
  if(result.matchedCount!==1)throw new Error('The administrator changed during recovery. No recovery was recorded; retry with a new ADMIN_RECOVERY_ID.');
  return {status:'recovered'};
}
