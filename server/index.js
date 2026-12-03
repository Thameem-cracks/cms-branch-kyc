import {config,validateConfig,listenHost} from './config.js';
import {createStore} from './store.js';
import {createApp} from './app.js';
import {bootstrapAdmin} from './bootstrap-admin.js';
import {recoverAdmin} from './recover-admin.js';
validateConfig(config);
const store=await createStore({demo:config.demo,mongoUri:config.mongoUri});
if(!config.demo&&config.accessMode==='password'){
  const recovery=await recoverAdmin();
  if(['created','recovered'].includes(recovery.status))console.log('Administrator recovery applied. Sign in using the ADMIN_EMAIL and ADMIN_PASSWORD configured for this recovery.');
  const admin=await bootstrapAdmin();
  if(admin.status==='created')console.log('First administrator created. You can now sign in.');
}
const app=createApp({config,store});
const host=listenHost(config);
app.listen(config.port,host,()=>console.log(`CMS KYC API: http://${host}:${config.port} • ${config.demo?'DEMO (local data)':'MongoDB + Cloudinary'}`));
