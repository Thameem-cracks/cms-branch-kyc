// The private fragment is never part of the HTTP request or a referrer. Remove it
// immediately, retain it only in memory, and exchange it for an HttpOnly cookie.
export function consumeAccessLink(location,history){
  if(!location.hash.startsWith('#access='))return {key:null,error:''};
  const raw=location.hash.slice(8);
  history.replaceState(null,'',location.pathname+location.search);
  try{return {key:decodeURIComponent(raw),error:''};}
  catch{return {key:null,error:'This private link is not valid. Open your saved private dashboard link again.'};}
}
export async function initializeWorkspace(call,key){
  const health=await call('/health');
  let session=null;
  if(health.mode==='demo')session=await call('/auth/demo',{method:'POST',body:{}});
  else if(health.accessMode==='private-link'&&key)session=await call('/auth/access',{method:'POST',body:{key}});
  else{
    try{session=await call('/auth/me');}
    catch(error){if(error.status!==401)throw error;}
  }
  return {health,session};
}
