import assert from 'node:assert/strict';
import {createAssetStorage,assetParts} from '../backend/asset-storage.js';
import {startAssetStorageBridge} from '../backend/asset-storage-bridge.js';
import {startR2TestServer} from './helpers/r2-server.mjs';

assert.equal(createAssetStorage({}).driver,'local');
assert.throws(()=>createAssetStorage({ASSET_STORAGE:'unknown'}));
assert.throws(()=>createAssetStorage({ASSET_STORAGE:'r2'}),/R2_ACCOUNT_ID/);
assert.throws(()=>assetParts('../other','r2/menu/photo.png'));
assert.throws(()=>assetParts('restaurant','r2/menu/../../other.png'));
assert.throws(()=>assetParts('restaurant','r2/offers/file.pdf'));
const cloud=await startR2TestServer();let bridge;
try {
 const storage=createAssetStorage(cloud.env);
 assert.throws(()=>createAssetStorage({...cloud.env,R2_PUBLIC_URL:'http://assets.example.test'}));
 assert.throws(()=>createAssetStorage({...cloud.env,R2_PUBLIC_URL:'https://assets.example.test?secret=wrong'}));
 assert.throws(()=>createAssetStorage({...cloud.env,R2_PREFIX:'../other'}));
 await storage.ensureRestaurant('cedar-restaurant');
 assert.equal(cloud.objects.size,4);
 const secret='test-storage-bridge-key-'.repeat(3);
 bridge=await startAssetStorageBridge(storage,secret,{resolveTenant:async slug=>slug==='cedar-restaurant'?{status:'active',expires_at:'2999-01-01'}:null});
 const path='/cedar-restaurant/menu/0123456789abcdef.png';
 assert.equal((await fetch(bridge.url+path,{method:'PUT',body:'test'})).status,403);
 const headers={'x-platform-key':secret,'content-type':'image/png'};
 const upload=await fetch(bridge.url+path,{method:'PUT',headers,body:Buffer.from('test-image')});
 assert.equal(upload.status,200);const reference=(await upload.json()).reference;
 assert.equal(reference,'r2/menu/0123456789abcdef.png');
 assert.equal(storage.publicUrl('cedar-restaurant',reference),'https://assets.example.test/restaurants/cedar-restaurant/menu/0123456789abcdef.png');
 assert.equal(cloud.objects.get('restaurants/cedar-restaurant/menu/0123456789abcdef.png').body.toString(),'test-image');
 assert.equal((await fetch(bridge.url+'/other/menu/0123456789abcdef.png',{method:'PUT',headers,body:'test'})).status,403);
 assert.equal((await fetch(bridge.url+'/cedar-restaurant/bad/0123456789abcdef.png',{method:'PUT',headers,body:'test'})).status,422);
 const deleted=await fetch(bridge.url+path,{method:'DELETE',headers});assert.equal(deleted.status,200);
 assert.equal(cloud.objects.has('restaurants/cedar-restaurant/menu/0123456789abcdef.png'),false);
 cloud.state.failWrites=true;
 assert.equal((await fetch(bridge.url+path,{method:'PUT',headers,body:'test'})).status,502);
 console.log('PASS: R2 configuration, restaurant folders, scoped object keys, bridge authentication, upload/delete, public URLs and provider failures');
} finally {bridge?.close();await cloud.close();}
