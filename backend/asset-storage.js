import {S3Client,PutObjectCommand,DeleteObjectCommand,ListObjectsV2Command,DeleteObjectsCommand} from '@aws-sdk/client-s3';

export const assetGroups = ['menu','offers','branding'];
const mimeTypes = {jpg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf'};
export function assetParts(slug,reference) {
 if(!/^[a-z0-9-]{1,110}$/.test(slug)) throw new Error('Invalid restaurant storage folder');
 const match=/^r2\/(menu|offers|branding)\/([a-z0-9_]{1,80}\.(jpg|png|webp|pdf))$/.exec(reference);
 if(!match || (match[3]==='pdf' && match[1]!=='menu')) throw new Error('Invalid restaurant asset');
 return {group:match[1],name:match[2],type:mimeTypes[match[3]]};
}
export function createAssetStorage(env=process.env,{client}={}) {
 const driver=env.ASSET_STORAGE || 'local';
 if(driver==='local') return {driver,ensureRestaurant:async()=>{},removeRestaurant:async()=>{}};
 if(driver!=='r2') throw new Error('ASSET_STORAGE must be local or r2');
 for(const key of ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET','R2_PUBLIC_URL']) if(!env[key]) throw new Error('Cloudflare storage requires '+key);
 if(!/^[a-f0-9]{32}$/i.test(env.R2_ACCOUNT_ID)) throw new Error('Invalid R2_ACCOUNT_ID');
 const publicBase=new URL(env.R2_PUBLIC_URL);
 if(publicBase.protocol!=='https:' || publicBase.username || publicBase.password || publicBase.search || publicBase.hash) throw new Error('R2_PUBLIC_URL must be a public HTTPS bucket domain');
 const prefix=(env.R2_PREFIX || 'restaurants').replace(/\/$/,'');
 if(!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(prefix)) throw new Error('Invalid R2_PREFIX');
 const endpoint=env.R2_ENDPOINT || 'https://'+env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com';
 const endpointUrl=new URL(endpoint);
 if(endpointUrl.protocol!=='https:' && !(endpointUrl.protocol==='http:' && ['127.0.0.1','localhost'].includes(endpointUrl.hostname))) throw new Error('R2_ENDPOINT must use HTTPS');
 const s3=client || new S3Client({region:'auto',endpoint,forcePathStyle:true,credentials:{accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY},requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED',maxAttempts:2});
 const bucket=env.R2_BUCKET;
 const send=command=>s3.send(command,{abortSignal:AbortSignal.timeout(25000)});
 const root=slug=>{assetParts(slug,'r2/menu/check.png');return prefix+'/'+slug+'/';};
 const key=(slug,reference)=>{const {group,name}=assetParts(slug,reference);return root(slug)+group+'/'+name;};
 return {
  driver,
  async ensureRestaurant(slug) {
   const folder=root(slug);
   for(const suffix of ['',...assetGroups.map(group=>group+'/')]) await send(new PutObjectCommand({Bucket:bucket,Key:folder+suffix,Body:Buffer.alloc(0),ContentType:'application/x-directory'}));
  },
  async removeRestaurant(slug) {
   const folder=root(slug);let token;
   do {
    const page=await send(new ListObjectsV2Command({Bucket:bucket,Prefix:folder,...(token?{ContinuationToken:token}:{})}));
    const objects=(page.Contents||[]).map(item=>({Key:item.Key})).filter(item=>item.Key);
    if(objects.length){
     const result=await send(new DeleteObjectsCommand({Bucket:bucket,Delete:{Objects:objects,Quiet:true}}));
     if(result.Errors?.length)throw new Error('Could not delete all restaurant assets');
    }
    if(page.IsTruncated&&!page.NextContinuationToken)throw new Error('Could not finish listing restaurant assets');
    token=page.IsTruncated?page.NextContinuationToken:undefined;
   } while(token);
  },
  async put(slug,group,name,body,type) {
   const reference='r2/'+group+'/'+name;
   const parts=assetParts(slug,reference);
   if(parts.type!==type || !Buffer.isBuffer(body) || !body.length || body.length>3*1024*1024) throw new Error('Invalid asset upload');
   await s3.send(new PutObjectCommand({Bucket:bucket,Key:key(slug,reference),Body:body,ContentType:type,CacheControl:'public, max-age=31536000, immutable',...(type==='application/pdf'?{ContentDisposition:'inline; filename="menu.pdf"'}:{})}));
   return reference;
  },
  async remove(slug,reference) {await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:key(slug,reference)}));},
  publicUrl(slug,reference) {return publicBase.href.replace(/\/$/,'')+'/'+key(slug,reference).split('/').map(encodeURIComponent).join('/');},
 };
}
let storage;
export const getAssetStorage=()=>storage ??= createAssetStorage();
