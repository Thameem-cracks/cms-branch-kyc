import {createHash} from 'node:crypto';

export function signParameters(params,secret){
  const text=Object.keys(params).sort().map(key=>`${key}=${params[key]}`).join('&');
  return createHash('sha256').update(text+secret).digest('hex');
}
// Cloudinary's signed REST API keeps credentials entirely on the server.
export function cloudClient(credentials,fetcher=fetch){
  const base=`https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloud_name)}`;
  async function post(action,params,file){
    const values={...params,timestamp:Math.floor(Date.now()/1000)};
    const form=new FormData();
    for(const [key,value]of Object.entries(values))form.append(key,String(value));
    form.append('api_key',credentials.api_key);form.append('signature',signParameters(values,credentials.api_secret));
    if(file)form.append('file',new Blob([file.buffer],{type:file.mime}),file.name);
    const response=await fetcher(`${base}/raw/${action}`,{method:'POST',body:form,signal:AbortSignal.timeout(60000)});
    const data=await response.json();
    if(!response.ok)throw Object.assign(new Error('Cloudinary request failed. Check the server credentials and account settings.'),{status:502});
    return data;
  }
  return {
    upload:async(publicId,file)=>post('upload',{public_id:publicId,type:'authenticated',overwrite:false},file),
    destroy:publicId=>post('destroy',{public_id:publicId,type:'authenticated',invalidate:true}),
    // A time-limited download is fetched by our authenticated API, never exposed.
    downloadUrl:publicId=>{
      const timestamp=Math.floor(Date.now()/1000);
      const params={public_id:publicId,type:'authenticated',timestamp,expires_at:timestamp+60};
      return `${base}/raw/download?${new URLSearchParams({...params,api_key:credentials.api_key,signature:signParameters(params,credentials.api_secret)})}`;
    },
  };
}
