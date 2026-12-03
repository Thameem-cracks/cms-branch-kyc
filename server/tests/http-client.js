import {IncomingMessage,ServerResponse} from 'node:http';
import {Duplex} from 'node:stream';
import assert from 'node:assert/strict';
async function dispatch(app,route,method,headers,body){
  const prepared=new Request(`http://test.local${route}`,{method,headers,body});
  const bytes=body?Buffer.from(await prepared.arrayBuffer()):Buffer.alloc(0);
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error(`In-process request timed out: ${method} ${route}`)),5000);
    const socket=new Duplex({read(){},write(_chunk,_encoding,done){done();}});
    socket.remoteAddress='127.0.0.1';
    const req=new IncomingMessage(socket);req.method=method;req.url=route;req.httpVersion='1.1';req.httpVersionMajor=1;req.httpVersionMinor=1;
    req.headers=Object.fromEntries(prepared.headers);if(body)req.headers['content-length']=String(bytes.length);
    const res=new ServerResponse(req);res.assignSocket(socket);
    const output=[];const write=res.write.bind(res),end=res.end.bind(res);
    res.write=(chunk,...args)=>{if(chunk)output.push(Buffer.from(chunk));return write(chunk,...args);};
    res.end=(chunk,...args)=>{if(chunk)output.push(Buffer.from(chunk));return end(chunk,...args);};
    res.on('error',e=>{clearTimeout(timer);reject(e);});res.on('finish',()=>{clearTimeout(timer);socket.destroy();if(process.env.CMS_TEST_DEBUG)console.log(method,route,res.statusCode);resolve({status:res.statusCode,headers:res.getHeaders(),bytes:Buffer.concat(output)});});
    req.complete=true;app.handle(req,res);req.push(bytes.length?bytes:null);if(bytes.length)req.push(null);
  });
}
function client(app,persist=false){
  let cookie='';const instance={};
  for(const method of ['get','post','put','patch','delete'])instance[method]=route=>{
    let body,form;const headers={};
    const builder={
      set(key,value){headers[key]=value;return builder;},
      send(value){body=value;return builder;},
      field(key,value){form??=new FormData();form.append(key,value);return builder;},
      attach(key,bytes,name){form??=new FormData();form.append(key,new Blob([bytes]),name);return builder;},
      async expect(status){
        const response=await dispatch(app,route,method.toUpperCase(),{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},form||(body?JSON.stringify(body):undefined));
        const bytes=response.bytes;let parsed;try{parsed=JSON.parse(bytes.toString());}catch{parsed=bytes;}
        assert.equal(response.status,status,`${method.toUpperCase()} ${route}: ${JSON.stringify(parsed)}`);
        if(persist&&response.headers['set-cookie']){const value=response.headers['set-cookie'];cookie=(Array.isArray(value)?value[0]:value).split(';')[0];}
        return {body:parsed,status:response.status,headers:response.headers};
      },
    };return builder;
  };
  return instance;
}
function request(app){return client(app);}
request.agent=app=>client(app,true);
export default request;
export async function closeTestServer(){}
