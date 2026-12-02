export async function api(url,options={}) {
  const form=options.body instanceof FormData;
  const response=await fetch(`/api${url}`,{...options,credentials:'same-origin',headers:{...(options.body&&!form?{'Content-Type':'application/json'}:{}),...options.headers},body:options.body&&!form?JSON.stringify(options.body):options.body});
  const data=await response.json().catch(()=>({message:'The server could not be reached.'}));
  if(!response.ok){const e=new Error(data.message||'Request failed');e.status=response.status;throw e;}
  return data;
}
export const fileUrl=d=>d?`/api/files/${d.id}`:null;
