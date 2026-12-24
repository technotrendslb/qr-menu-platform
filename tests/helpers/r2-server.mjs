import http from 'node:http';
export async function startR2TestServer() {
 const objects=new Map();const state={failWrites:false};
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;const key=decodeURIComponent(pathname.replace(/^\/test-bucket\//,''));
  if(req.method==='PUT'){
   if(state.failWrites){res.writeHead(503,{'content-type':'application/xml'});return res.end('<Error><Code>ServiceUnavailable</Code></Error>');}
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   objects.set(key,{body:Buffer.concat(chunks),type:req.headers['content-type'],cache:req.headers['cache-control']});res.writeHead(200,{etag:'"test"'});return res.end();
  }
  if(req.method==='DELETE'){objects.delete(key);res.writeHead(204);return res.end();}
  const object=objects.get(key);if(!object){res.writeHead(404);return res.end();}
  res.writeHead(200,{'content-type':object.type});res.end(object.body);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const endpoint='http://127.0.0.1:'+server.address().port;
 return {objects,state,endpoint,close:()=>new Promise(resolve=>server.close(resolve)),env:{ASSET_STORAGE:'r2',R2_ACCOUNT_ID:'a'.repeat(32),R2_ACCESS_KEY_ID:'fake-test-access-key',R2_SECRET_ACCESS_KEY:'fake-test-secret',R2_BUCKET:'test-bucket',R2_PREFIX:'restaurants',R2_PUBLIC_URL:'https://assets.example.test',R2_ENDPOINT:endpoint}};
}
