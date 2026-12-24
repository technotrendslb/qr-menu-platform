import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import { writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const r2Mode=process.argv.includes('--r2');
const cloud=r2Mode?await (await import('./helpers/r2-server.mjs')).startR2TestServer():null;
if(cloud)Object.assign(process.env,cloud.env);else process.env.ASSET_STORAGE='local';
const database = 'qr_platform_test_' + crypto.randomBytes(6).toString('hex');
process.env.MYSQL_DATABASE = database;
process.env.ADMIN_PASSWORD = 'platform-test-password';
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.TENANT_ASSET_ROOT = path.resolve('tmp', database);
const { createApp } = await import('../backend/index.js');
const { q, pool, closeDatabase, connectionOptions, identifier } = await import('../backend/database.js');
let app, server, root;
let similarDatabase;
const tenants = [];
try {
  app = await createApp();
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  root = `http://127.0.0.1:${server.address().port}`;
  const fetchAsset=async path=>{
    const response=await fetch(root+path,{redirect:'manual'});
    if(!cloud || response.status!==302)return response;
    const url=new URL(response.headers.get('location'));
    assert.equal(url.origin,'https://assets.example.test');
    return fetch(cloud.endpoint+'/test-bucket'+url.pathname);
  };
  const request = async (url, method='GET', body, token) => {
    const response = await fetch(root + url, { method, headers: { 'content-type':'application/json', ...(token ? {authorization:'Bearer '+token} : {}) }, body:body === undefined ? undefined : JSON.stringify(body) });
    const raw = await response.text();
    let data; try { data = JSON.parse(raw); } catch { throw new Error(url + ': ' + raw.slice(0,2000)); }
    return {status:response.status,data};
  };
  const login = await request('/api/login','POST',{password:process.env.ADMIN_PASSWORD});
  assert.equal(login.status,200); const token=login.data.token;
  const plans=(await request('/api/plans')).data;
  assert.deepEqual(plans.map(p=>p.code),['simple','deluxe','ordering']);
  assert.equal((await request('/api/plans/simple','PUT',{...plans[0],annual_price:45})).status,401);
  assert.equal((await request('/api/plans/simple','PUT',{...plans[0],annual_price:-1},token)).status,400);
  assert.equal((await request('/api/plans/simple','PUT',{...plans[0],annual_price:45},token)).status,200);
  assert.equal((await request('/api/plans')).data[0].annual_price,45);
  const customFeatures = ['Custom feature one','Custom feature two','Custom feature three','Custom feature four'];
  assert.equal((await request('/api/plans/simple','PUT',{...plans[0],features:['Only one']},token)).status,400);
  assert.equal((await request('/api/plans/simple','PUT',{...plans[0],features:['',...customFeatures.slice(1)]},token)).status,400);
  assert.equal((await request('/api/plans/simple','PUT',{...plans[0],annual_price:45,features:customFeatures},token)).status,200);
  assert.deepEqual((await request('/api/plans')).data[0].features,customFeatures);

  assert.equal((await request('/api/contact-settings','GET')).status,200);
  assert.equal((await request('/api/contact-settings','PUT',{mobile_phone:'123'})).status,401);
  const contactSettings={mobile_phone:'+961 70 123 456',whatsapp_number:'+961 76 765 054'};
  assert.equal((await request('/api/contact-settings','PUT',contactSettings,token)).status,200);
  assert.deepEqual((await request('/api/contact-settings')).data,{administration_email:'',...contactSettings});
  assert.equal((await request('/api/contact-settings','PUT',{...contactSettings,whatsapp_number:'call-me'},token)).status,400);
  const emailSettings={enabled:false,sender_email:'sender@example.test',display_name:'ScanGow',admin_email:'admin@example.test',per_minute:6,per_tenant_hour:60};
  assert.equal((await request('/api/email/settings','PUT',emailSettings,token)).status,200);
  assert.equal((await request('/api/contact-settings')).data.administration_email,emailSettings.admin_email);
  const identity={name:'Test Business',logo_url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',administration_email:'contact@example.test',mobile_phone:'+961 70 111 222',whatsapp_number:'+961 76 111 222'};
  assert.equal((await request('/api/platform-branding','PUT',identity)).status,401);
  assert.deepEqual((await request('/api/platform-branding','PUT',identity,token)).data,identity);
  assert.deepEqual((await request('/api/platform-branding')).data,identity);
  for(const invalid of [{administration_email:'invalid'},{mobile_phone:'call-me'},{logo_url:'data:image/png;base64,YmFk'}]){
    assert.equal((await request('/api/platform-branding','PUT',{...identity,...invalid},token)).status,400);
    assert.deepEqual((await request('/api/platform-branding')).data,identity);
  }
  assert.equal((await request('/api/contact-settings')).data.administration_email,identity.administration_email);
  assert.equal((await request('/api/email/settings','GET',undefined,token)).data.settings.display_name,identity.name);
  assert.equal((await request('/api/customers')).status,401);
  assert.equal((await request('/api/customers','POST',{restaurant:'Invalid'},token)).status,400);
  assert.equal((await request('/api/customers','POST',{restaurant:'Invalid',tenant_password:'restaurant-test-password',email:'invalid'},token)).status,400);
  assert.equal((await request('/api/lead','POST',{name:'',phone:'123'})).status,400);
  assert.equal((await request('/api/lead','POST',{name:'Visitor',phone:'123',message:'Contact me'})).status,200);
  assert.equal((await request('/api/leads','GET',undefined,token)).data[0].name,'Visitor');
  assert.equal((await request('/api/expenses','POST',{title:'Hosting',amount:12.5},token)).status,200);
  assert.equal((await request('/api/expenses','GET',undefined,token)).data[0].amount,12.5);
  const bill={title:'Annual hosting',category:'Hosting',amount:50,due_at:'2026-12-28'};
  assert.equal((await request('/api/expense-bills','POST',bill)).status,401);
  assert.equal((await request('/api/expense-bills','POST',{...bill,due_at:'2026-02-30'},token)).status,400);
  const scheduled=await request('/api/expense-bills','POST',bill,token);assert.equal(scheduled.status,200);
  const payUrl='/api/expense-bills/'+scheduled.data.id+'/pay';
  assert.equal((await request(payUrl,'POST',{paid_at:'2026-12-21',expected_due_at:bill.due_at,next_due_at:'2026-12-01'},token)).status,400);
  const paid=await request(payUrl,'POST',{paid_at:'2026-12-21',expected_due_at:bill.due_at,next_due_at:'2027-12-28'},token);assert.equal(paid.status,200);
  assert.equal((await request(payUrl,'POST',{paid_at:'2026-12-21',expected_due_at:bill.due_at},token)).status,400);
  assert.equal((await request('/api/expense-bills','GET',undefined,token)).data[0].due_at,'2027-12-28');
  assert.equal((await request('/api/expenses','GET',undefined,token)).data.filter(row=>row.title===bill.title).length,1);
  assert.equal((await request(payUrl,'POST',{paid_at:'2027-12-28',expected_due_at:'2027-12-28'},token)).status,200);
  assert.equal((await request('/api/expense-bills','GET',undefined,token)).data[0].status,'paid');
  if(cloud){
    cloud.state.failWrites=true;
    const failed=await request('/api/customers','POST',{restaurant:'Storage Failure Test',phone:'96170000000',tenant_password:'restaurant-test-password',expires_at:'2030-12-31'},token);
    assert.equal(failed.status,500);
    cloud.state.failWrites=false;
    assert.equal((await q('SELECT id FROM customers WHERE restaurant=?',['Storage Failure Test'])).length,0,'Cloud provisioning failures must roll back customer creation');
  }
  for (const name of ['Test Cedar','Test Olive']) {
    const result=await request('/api/customers','POST',{restaurant:name,menu_plan:name==='Test Olive'?'simple':'ordering',phone:'96170000000',tenant_password:'restaurant-test-password',expires_at:'2030-12-31',paid:true},token);
    assert.equal(result.status,200,JSON.stringify(result)); tenants.push(result.data);
  }
  const a='/r/'+tenants[0].slug, b='/r/'+tenants[1].slug;
  const html=await fetch(root+a+'/');assert.equal(html.status,200);assert.match(await html.text(),/\.\/assets\//);
  const menu=await request(a+'/api/menu');assert.equal(menu.data.settings.name,'Test Cedar');
  assert.equal(menu.data.settings.menu_plan,'ordering');
  assert.equal((await request(b+'/api/menu')).data.settings.menu_plan,'simple');
  const olive=(await request('/api/customers','GET',undefined,token)).data.find(c=>c.id===tenants[1].id);
  assert.equal(olive.price,45,'New restaurant must use the configured plan price');
  assert.equal((await request(b+'/api/orders','POST',{order_type:'pickup',guest:true,items:[]})).status,403);
  if(cloud)for(const tenant of tenants)for(const folder of ['','menu/','offers/','branding/'])assert.ok(cloud.objects.has('restaurants/'+tenant.slug+'/'+folder),'Missing restaurant folder '+folder);
  const authA=(await request(a+'/api/login','POST',{password:'restaurant-test-password'})).data.token;
  assert.ok(authA);
  assert.equal((await request(b+'/api/admin','GET',undefined,authA)).status,401);
  assert.equal((await request(a+'/api/settings','POST',{whatsapp:'96171123456'},authA)).status,200);
  assert.equal((await request(a+'/api/menu')).data.settings.whatsapp,'96171123456');
  const category=await request(a+'/api/categories','POST',{name:'Food',sort_order:0},authA);
  assert.equal(category.status,200);
  const form=new FormData();form.set('category_id',category.data.id);form.set('name','Lunch');form.set('price','7.50');form.set('unit','piece');form.set('is_available','1');
  const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII=','base64');
  const uploadAsset=async(kind,bytes,type,filename,auth=authA)=>{
    const payload=new FormData();payload.set('file',new Blob([bytes],{type}),filename);
    const response=await fetch(root+a+'/api/settings/'+kind,{method:'POST',headers:auth?{authorization:'Bearer '+auth}:{},body:payload});
    return {status:response.status,data:await response.json()};
  };
  assert.equal((await uploadAsset('logo',image,'image/png','logo.png','')).status,401);
  assert.equal((await uploadAsset('logo',Buffer.from('not an image'),'image/png','logo.png')).status,422);
  const logo=await uploadAsset('logo',image,'image/png','logo.png');
  assert.equal(logo.status,200,JSON.stringify(logo.data));
  assert.match(logo.data.logo,r2Mode ? /^r2\/branding\/brand_logo_[a-f0-9]{24}\.png$/ : /^brand_logo_[a-f0-9]{24}\.png$/);
  assert.equal((await fetchAsset(a+'/uploads/'+logo.data.logo)).status,200);
  assert.equal((await fetchAsset(b+'/uploads/'+logo.data.logo)).status,404);
  assert.equal((await request(a+'/api/menu')).data.settings.logo,logo.data.logo);
  assert.equal((await uploadAsset('cover',image,'image/png','header.png','')).status,401);
  assert.equal((await uploadAsset('cover',Buffer.from('not a photo'),'image/png','header.png')).status,422);
  const cover=await uploadAsset('cover',image,'image/png','header.png');assert.equal(cover.status,200);
  assert.match(cover.data.cover,r2Mode ? /^r2\/branding\/brand_cover_[a-f0-9]{24}\.png$/ : /^brand_cover_[a-f0-9]{24}\.png$/);
  assert.equal((await request(a+'/api/menu')).data.settings.cover,cover.data.cover);
  assert.equal((await fetchAsset(a+'/uploads/'+cover.data.cover)).status,200);
  assert.equal((await fetchAsset(b+'/uploads/'+cover.data.cover)).status,404);
  if(cloud){
    cloud.state.failWrites=true;
    assert.equal((await uploadAsset('cover',image,'image/png','failed.png')).status,502);
    cloud.state.failWrites=false;
    assert.equal((await request(a+'/api/menu')).data.settings.cover,cover.data.cover,'Failed uploads must preserve the previous image');
  }
  const replacement=await uploadAsset('cover',image,'image/png','header-new.png');assert.equal(replacement.status,200);
  assert.notEqual(replacement.data.cover,cover.data.cover);
  assert.equal((await fetchAsset(a+'/uploads/'+cover.data.cover)).status,404);
  assert.equal((await request(a+'/api/settings/cover','DELETE',undefined,authA)).status,200);
  assert.equal((await fetchAsset(a+'/uploads/'+replacement.data.cover)).status,404);
  assert.equal((await request(a+'/api/menu')).data.settings.cover,'');
  assert.equal((await uploadAsset('menu',image,'application/pdf','menu.pdf')).status,422);
  const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
  const menuAsset=await uploadAsset('menu',pdf,'application/pdf','menu.pdf');
  assert.equal(menuAsset.status,200,JSON.stringify(menuAsset.data));
  assert.equal((await fetchAsset(a+'/uploads/'+menuAsset.data.menu_file)).headers.get('content-type'),'application/pdf');
  assert.equal((await fetchAsset(b+'/uploads/'+menuAsset.data.menu_file)).status,404);
  const hours={name:'Cedar Restaurant',name_ar:'مطعم الأرز',hours_en:'Mon-Sat 10:00-22:00; Sunday closed',hours_ar:'الاثنين إلى السبت من ١٠ إلى ٢٢'};
  assert.equal((await request(a+'/api/settings','POST',hours,authA)).status,200);
  const updatedSettings=(await request(a+'/api/menu')).data.settings;
  for(const [key,value] of Object.entries(hours))assert.equal(updatedSettings[key],value);
  assert.equal((await request(b+'/api/menu')).data.settings.logo,undefined);
  assert.equal((await request(a+'/api/settings/logo','DELETE',undefined,authA)).status,200);
  assert.equal((await fetchAsset(a+'/uploads/'+logo.data.logo)).status,404);
  assert.equal((await request(a+'/api/menu')).data.settings.menu_file,menuAsset.data.menu_file);
  assert.equal((await request(a+'/api/settings/menu','DELETE',undefined,authA)).status,200);
  assert.equal((await fetchAsset(a+'/uploads/'+menuAsset.data.menu_file)).status,404);
  form.set('image',new Blob([image],{type:'image/png'}),'test.png');
  const itemResponse=await fetch(root+a+'/api/items',{method:'POST',headers:{authorization:'Bearer '+authA},body:form});
  const itemRaw=await itemResponse.text();
  let item;try { item=JSON.parse(itemRaw); } catch { throw new Error('Upload response: '+itemRaw.slice(0,2000)); }
  assert.equal(itemResponse.status,200,JSON.stringify(item));
  const catalogue=(await request(a+'/api/menu')).data;
  const imageName=catalogue.categories[0].items[0].image;
  assert.equal((await fetchAsset(a+'/uploads/'+imageName)).status,200);
  assert.equal((await fetchAsset(b+'/uploads/'+imageName)).status,404);
  assert.equal((await request(b+'/api/menu')).data.categories.length,0);
  await writeFile(path.join(process.env.TENANT_ASSET_ROOT,tenants[0].slug,'uploads','legacy.png'),image);
  assert.equal((await fetchAsset(a+'/uploads/legacy.png')).status,200,'Existing local images must still load');
  const offerForm=new FormData();offerForm.set('title','Lunch offer');offerForm.set('description','Special lunch');offerForm.set('is_active','1');offerForm.set('image',new Blob([image],{type:'image/png'}),'offer.png');
  const offerResponse=await fetch(root+a+'/api/offers',{method:'POST',headers:{authorization:'Bearer '+authA},body:offerForm});assert.equal(offerResponse.status,200);
  const offerId=(await offerResponse.json()).id;
  const offerImage=(await request(a+'/api/menu')).data.offers.find(o=>String(o.id)===String(offerId)).image;
  if(cloud){assert.match(imageName,/^r2\/menu\//);assert.match(offerImage,/^r2\/offers\//);const stored=cloud.objects.get('restaurants/'+tenants[0].slug+'/'+offerImage.slice(3));assert.deepEqual(stored.body,image);assert.equal(stored.cache,'public, max-age=31536000, immutable');}
  assert.equal((await fetchAsset(a+'/uploads/'+offerImage)).status,200);
  assert.equal((await fetchAsset(b+'/uploads/'+offerImage)).status,404);
  assert.equal((await request(a+'/api/offers/'+offerId,'DELETE',undefined,authA)).status,200);
  assert.equal((await fetchAsset(a+'/uploads/'+offerImage)).status,404);

  const order=await request(a+'/api/orders','POST',{order_type:'pickup',guest:true,items:[{id:Number(item.id),quantity:2,price:0}]});
  assert.equal(order.status,200,JSON.stringify(order));assert.equal(order.data.total,15);
  const receipt={id:order.data.id,token:order.data.status_token};
  assert.equal((await request(a+'/api/order-status','POST',receipt)).status,200);
  assert.equal((await request(b+'/api/order-status','POST',receipt)).status,404);
  const orders=await request(a+'/api/orders','GET',undefined,authA);assert.equal(orders.data.orders.length,1);
  assert.equal((await request(a+'/api/orders/'+order.data.id,'POST',{status:'accepted'},authA)).status,200);
  assert.equal((await request(a+'/api/order-status','POST',receipt)).data.status,'accepted');
  const label=(await request(a+'/api/labels','POST',{name:'Seasonal special',icon:'sun'},authA)).data;
  assert.ok(label.id);
  assert.equal((await request(a+'/api/labels','POST',{name:'Bad icon',icon:'<script>'},authA)).status,422);
  assert.equal((await request(a+'/api/labels','POST',{name:'Seasonal special',icon:'leaf'},authA)).status,422);
  assert.equal((await request(b+'/api/menu')).data.labels.some(l=>l.name==='Seasonal special'),false);
  const sizeForm=new FormData();for(const [k,v] of Object.entries({category_id:category.data.id,name:'Lunch',unit:'piece',is_available:1,label_ids:JSON.stringify([Number(label.id)]),sizes:JSON.stringify([{name:'Small',price:7.5,icon:'small'},{name:'Large',price:12,icon:'large'}])}))sizeForm.set(k,v);
  const sizedResponse=await fetch(root+a+'/api/items/'+item.id,{method:'POST',headers:{authorization:'Bearer '+authA},body:sizeForm});
  const sized=await sizedResponse.json();assert.equal(sizedResponse.status,200,JSON.stringify(sized));
  assert.equal(sized.sizes[1].icon,'large');assert.equal(sized.labels[0].icon,'sun');assert.equal(sized.unit,'piece');
  const publicItem=(await request(a+'/api/menu')).data.categories[0].items[0];
  assert.equal(publicItem.labels[0].name,'Seasonal special');assert.equal(publicItem.sizes[1].price,12);
  sizeForm.set('label_ids','[999999]');
  assert.equal((await fetch(root+a+'/api/items/'+item.id,{method:'POST',headers:{authorization:'Bearer '+authA},body:sizeForm})).status,422);
  assert.equal((await request(a+'/api/menu')).data.categories[0].items[0].labels.length,1,'Invalid updates must preserve labels');
  await request(a+'/api/labels/'+label.id,'POST',{name:'Market seasonal',icon:'leaf'},authA);
  assert.equal((await request(a+'/api/menu')).data.categories[0].items[0].labels[0].name,'Market seasonal');
  await request(a+'/api/labels/'+label.id,'DELETE',undefined,authA);
  assert.equal((await request(a+'/api/menu')).data.categories[0].items[0].labels.length,0);
  const cedar=(await request('/api/customers','GET',undefined,token)).data.find(c=>c.id===tenants[0].id);
  for(const menu_plan of ['simple','deluxe']){
    assert.equal((await request('/api/customers/'+cedar.id,'PUT',{...cedar,menu_plan},token)).status,200);
    assert.equal((await request(a+'/api/menu')).data.settings.menu_plan,menu_plan);
    assert.equal((await request(a+'/api/orders','POST',{order_type:'pickup',guest:true,items:[{id:Number(item.id),size_id:sized.sizes[0].id,quantity:1}]})).status,403);
  }
  assert.equal((await request(a+'/api/settings','POST',{menu_plan:'ordering'},authA)).status,200);
  assert.equal((await request(a+'/api/menu')).data.settings.menu_plan,'deluxe','Restaurant settings cannot override the subscription plan');
  assert.equal((await request('/api/customers/'+cedar.id,'PUT',{...cedar,menu_plan:'invalid'},token)).status,400);
  assert.equal((await request('/api/customers/'+cedar.id,'PUT',{...cedar,menu_plan:'ordering'},token)).status,200);
  const registry=await q('SELECT * FROM database_registry ORDER BY customer_id');
  similarDatabase=registry[0].db_name.replace('_','x');
  await pool.query('CREATE DATABASE '+identifier(similarDatabase));
  await pool.query('CREATE TABLE '+identifier(similarDatabase)+'.settings (k INT)');
  const limited=await mysql.createConnection({...connectionOptions,user:registry[0].db_user,password:registry[0].db_password,database:registry[0].db_name});
  try { await assert.rejects(limited.query('SELECT * FROM '+identifier(registry[1].db_name)+'.settings')); await assert.rejects(limited.query('SELECT * FROM '+identifier(similarDatabase)+'.settings')); await assert.rejects(limited.query('CREATE TABLE disallowed (id INT)')); } finally { await limited.end(); }
  assert.equal((await request('/api/customers/'+tenants[0].id+'/renew','POST',{amount:60},token)).status,200);
  const [renewed]=await q('SELECT expires_at FROM customers WHERE id=?',[tenants[0].id]);assert.equal(renewed.expires_at,'2031-12-31');
  await pool.execute('UPDATE customers SET expires_at=? WHERE id=?',['2000-01-01',tenants[1].id]);
  assert.equal((await request(b+'/api/menu')).status,403);
  assert.equal((await request('/api/customers/'+tenants[0].id,'DELETE',undefined,token)).data.archived,true);
  assert.equal((await request(a+'/api/menu')).status,403);
  assert.equal((await q('SELECT COUNT(*) n FROM '+identifier(registry[0].db_name)+'.orders'))[0].n,1);
  assert.equal((await request('/api/customers/'+tenants[0].id+'/restore','POST',{},token)).status,200);
  assert.equal((await request(a+'/api/menu')).status,200);
  console.log('PASS ('+(r2Mode?'Cloudflare R2 mock':'local storage')+'): plan pricing and selection, browse-only enforcement, item label lifecycle, size icons, MySQL provisioning, shared frontend, uploads, orders, receipts, tenant isolation, restricted grants, renewals, expiry and archive');
} finally {
  app?.locals.closeRestaurants?.();
  if(server) await new Promise(resolve=>server.close(resolve));
  if (!/^qr_platform_test_[a-f0-9]{12}$/.test(database)) throw new Error('Unsafe cleanup target');
  const rows=await q('SELECT db_name,db_user FROM database_registry').catch(()=>[]);
  if(similarDatabase){assert.match(similarDatabase,/^qrxtenant_\d+_[a-f0-9]{8}$/);await pool.query('DROP DATABASE '+identifier(similarDatabase));}
  for(const row of rows){
    assert.match(row.db_name,/^qr_tenant_\d+_[a-f0-9]{8}$/);assert.match(row.db_user,/^qr_\d+_[a-f0-9]{8}$/);
    await pool.query('DROP DATABASE '+identifier(row.db_name));
    await pool.query("DROP USER ?@'127.0.0.1'",[row.db_user]);
  }
  await pool.query('DROP DATABASE '+identifier(database));await closeDatabase();
  if(cloud)await cloud.close();
  const cleanup=path.resolve(process.env.TENANT_ASSET_ROOT);
  assert.equal(cleanup,path.resolve('tmp',database));
  await rm(cleanup,{recursive:true,force:true});
}
