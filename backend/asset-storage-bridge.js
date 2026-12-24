import express from 'express';
import crypto from 'node:crypto';
import {assetParts} from './asset-storage.js';

// Only PHP on this host can reach this listener. Never expose it through the public gateway.
export async function startAssetStorageBridge(storage,secret,{port=0,resolveTenant}={}) {
 if(storage.driver!=='r2') return null;
 const app=express();app.disable('x-powered-by');
 app.use((req,res,next)=>{
  const supplied=Buffer.from(req.get('x-platform-key')||'');const expected=Buffer.from(secret);
  if(supplied.length!==expected.length || !crypto.timingSafeEqual(supplied,expected))return res.status(403).json({error:'Forbidden'});
  next();
 });
 app.use(express.raw({type:()=>true,limit:'3mb'}));
 app.all('/:slug/:group/:name',async(req,res)=>{
  try{
   const {slug,group,name}=req.params;const reference='r2/'+group+'/'+name;
   try{assetParts(slug,reference);}catch{return res.status(422).json({error:'Invalid restaurant asset'});}
   if(resolveTenant){const tenant=await resolveTenant(slug);if(!tenant || tenant.status!=='active' || tenant.expires_at<new Date().toISOString().slice(0,10))return res.status(403).json({error:'Restaurant subscription is inactive'});}
   if(req.method==='PUT')return res.json({reference:await storage.put(slug,group,name,req.body,req.get('content-type')?.split(';')[0])});
   if(req.method==='DELETE'){await storage.remove(slug,reference);return res.json({ok:true});}
   res.status(405).json({error:'Method not allowed'});
  }catch(error){console.error('Cloudflare asset storage:',error.name||'StorageError');res.status(502).json({error:'Cloudflare storage is unavailable. Check the server storage configuration.'});}
 });
 app.use((error,req,res,next)=>res.status(error.type==='entity.too.large'?413:400).json({error:'Invalid asset upload'}));
 const server=await new Promise((resolve,reject)=>{const listener=app.listen(port,'127.0.0.1',()=>resolve(listener));listener.once('error',reject);});
 return {url:'http://127.0.0.1:'+server.address().port,close:()=>server.close()};
}
