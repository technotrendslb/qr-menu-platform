import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { rm } from 'node:fs/promises';
const database='qr_email_test_'+crypto.randomBytes(6).toString('hex');
Object.assign(process.env,{MYSQL_DATABASE:database,ADMIN_PASSWORD:'email-integration-test',JWT_SECRET:crypto.randomBytes(48).toString('hex'),EMAIL_ENCRYPTION_KEY:crypto.randomBytes(32).toString('hex'),GOOGLE_CLIENT_ID:'fake-client.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'fake-private-secret',PUBLIC_ORIGIN:'http://localhost:3000',TENANT_ASSET_ROOT:path.resolve('tmp',database)});
const {createApp}=await import('../backend/index.js');
const {q,run,pool,closeDatabase,identifier}=await import('../backend/database.js');
const gmail=await import('../backend/gmail.js');
const email=await import('../backend/email-service.js');
const {renderEmail}=await import('../backend/email-templates.js');
const originalFetch=globalThis.fetch;let app,server,root,adminToken;
const reply=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json',...headers}});
let sent=[],mode='success',refreshes=0;
globalThis.fetch=async(url,opts)=>{
 if(String(url).startsWith('https://oauth2.googleapis.com/')){refreshes++;if(mode==='revoked')return reply({error:'invalid_grant'},400);const params=new URLSearchParams(opts.body);assert.equal(params.get('client_secret'),process.env.GOOGLE_CLIENT_SECRET);return reply({access_token:'fake-access-token',refresh_token:params.get('grant_type')==='authorization_code'?'fake-refresh-token':undefined,expires_in:3600,scope:gmail.SEND_SCOPE});}
 if(String(url).startsWith('https://gmail.googleapis.com/')){assert.match(String(url),/users\/me\/messages\/send$/);if(mode==='timeout')throw new Error('network interrupted');if(mode==='rate')return reply({error:{errors:[{reason:'rateLimitExceeded'}]}},429,{'retry-after':'120'});if(mode==='reject-once'){mode='success';return reply({error:{}},401);}sent.push(JSON.parse(opts.body));return reply({id:'gmail-'+sent.length});}
 return originalFetch(url,opts);
};
const request=async(url,method='GET',body,token=adminToken)=>{const r=await originalFetch(root+url,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
const ready=()=>run("UPDATE email_service SET last_attempt=NULL WHERE id=1");
const newest=async()=> (await q('SELECT * FROM email_queue ORDER BY id DESC LIMIT 1'))[0];
try{
 assert.equal(gmail.validEmail('user@example.com\r\nBcc: evil@example.com'),false);
 const cipher=gmail.seal({secret:'private'});assert.ok(!cipher.includes('private'));assert.deepEqual(gmail.unseal(cipher),{secret:'private'});assert.throws(()=>gmail.unseal(cipher.slice(0,-3)+'abc'));
 const escaped=renderEmail('order_confirmation',{orderId:12,name:'<script>alert(1)</script>',items:[{quantity:2,name:'<img src=x>',price:5}],total:10,currency:'USD'},{display_name:'Cedar & Olive',accent:'#ffffff;display:none'});assert.ok(!escaped.html.includes('<script>'));assert.ok(!escaped.html.includes('<img src=x>'));assert.match(escaped.html,/#183f32/);
 const mime=gmail.mimeMessage({sender:'sender@example.com',to:'guest@example.com',name:'Restaurant\r\nBcc: attacker@example.com',subject:'Hello\r\nBcc: attacker@example.com',html:'<b>Hello</b>',text:'Hello'});assert.ok(!mime.includes('\r\nBcc:'));assert.match(mime,/multipart\/alternative/);
 app=await createApp();server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));root='http://127.0.0.1:'+server.address().port;
 adminToken=(await request('/api/login','POST',{password:process.env.ADMIN_PASSWORD},'')).data.token;assert.ok(adminToken);
 assert.equal((await request('/api/email/settings','GET',undefined,'')).status,401);
 const tenants=[];
 for(const name of ['Email Cedar','Email Olive']){const result=await request('/api/customers','POST',{restaurant:name,email:name.startsWith('Email Cedar')?'owner-a@example.com':'owner-b@example.com',tenant_password:'restaurant-password-123',expires_at:'2030-12-31'});assert.equal(result.status,200,JSON.stringify(result));tenants.push(result.data);}
 assert.equal((await q("SELECT COUNT(*) n FROM email_queue WHERE event_type IN ('registration','activation')"))[0].n,4);
 const start=await originalFetch(root+'/api/email/connect',{method:'POST',headers:{authorization:'Bearer '+adminToken,'content-type':'application/json'},body:'{}'});const auth=await start.json();const authUrl=new URL(auth.url);assert.equal(authUrl.searchParams.get('scope'),gmail.SEND_SCOPE);assert.equal(authUrl.searchParams.get('access_type'),'offline');assert.equal(authUrl.searchParams.get('code_challenge_method'),'S256');const cookie=start.headers.get('set-cookie').split(';')[0];
 const callback='/api/email/oauth/callback?state='+authUrl.searchParams.get('state')+'&code=fake-code';
 const wrong=await originalFetch(root+callback,{redirect:'manual',headers:{cookie:'gmail_oauth=wrong'}});assert.match(wrong.headers.get('location'),/authorization_failed/);
 const connected=await originalFetch(root+callback,{redirect:'manual',headers:{cookie}});assert.match(connected.headers.get('location'),/email=connected/);
 assert.match((await originalFetch(root+callback,{redirect:'manual',headers:{cookie}})).headers.get('location'),/authorization_failed/);
 const settings={enabled:true,sender_email:'sender@example.com',display_name:'QR Service',admin_email:'admin@example.com',per_minute:60,per_tenant_hour:60};assert.equal((await request('/api/email/settings','PUT',settings)).status,200);
 const exposed=JSON.stringify((await request('/api/email/settings')).data);for(const secret of ['fake-private-secret','fake-access-token','fake-refresh-token','refresh_cipher','access_cipher'])assert.ok(!exposed.includes(secret));
 await request('/api/email/branding','PUT',{customer_id:tenants[0].id,display_name:'Cedar private branding',reply_to:'cedar@example.com',accent:'#255a33',footer:'Cedar footer'});
 const [stored]=await q('SELECT refresh_cipher FROM email_service');assert.ok(!stored.refresh_cipher.includes('fake-refresh-token'));assert.equal(gmail.unseal(stored.refresh_cipher),'fake-refresh-token');
 // Verify transactional order emails, table merging and tenant-derived routing.
 for(const tenant of tenants){
  const base='/r/'+tenant.slug;const tenantToken=(await request(base+'/api/login','POST',{password:'restaurant-password-123'},'')).data.token;
  assert.equal((await request('/api/email/logs','GET',undefined,tenantToken)).status,401);
  const category=(await request(base+'/api/categories','POST',{name:'Lunch'},tenantToken)).data;
  const form=new FormData();for(const [k,v] of Object.entries({category_id:category.id,name:'Soup',price:'5',unit:'piece',is_available:'1'}))form.set(k,v);
  const r=await originalFetch(root+base+'/api/items',{method:'POST',headers:{authorization:'Bearer '+tenantToken},body:form});const item=await r.json();assert.equal(r.status,200);
  const table=(await request(base+'/api/tables','POST',{name:'Patio 1'},tenantToken)).data;
  for(let n=0;n<2;n++){const order=await request(base+'/api/orders','POST',{order_type:'table',table_id:table.id,customer_email:'guest-'+tenant.id+'@example.com',items:[{id:item.id,quantity:1}]},'');assert.equal(order.status,200,JSON.stringify(order));assert.equal(order.data.merged,n===1);}
  const invalid=await request(base+'/api/orders','POST',{order_type:'pickup',guest:true,customer_email:'bad\r\n@example.com',items:[{id:item.id,quantity:1}]},'');assert.equal(invalid.status,422);
 }
 await email.collectTenantOutbox();await email.collectTenantOutbox();
 const orderJobs=await q("SELECT * FROM email_queue WHERE event_type='order_confirmation' ORDER BY id");assert.equal(orderJobs.length,4);assert.deepEqual(orderJobs.map(j=>j.customer_id),[tenants[0].id,tenants[0].id,tenants[1].id,tenants[1].id]);
 const first=gmail.unseal(orderJobs[0].payload_cipher),secondBrand=gmail.unseal(orderJobs[2].payload_cipher);assert.match(first.html,/Cedar private branding/);assert.ok(!secondBrand.html.includes('Cedar private branding'));assert.equal(first.replyTo,'cedar@example.com');
 await request('/api/customers/'+tenants[0].id+'/renew','POST',{amount:60});assert.equal((await q("SELECT COUNT(*) n FROM email_queue WHERE event_type='renewal'"))[0].n,1);
 await run('UPDATE customers SET expires_at=CURRENT_DATE WHERE id=?',[tenants[1].id]);await email.collectExpirations();await email.collectExpirations();assert.equal((await q("SELECT COUNT(*) n FROM email_queue WHERE event_type='expiration'"))[0].n,1);
 // Super Admin resets individual customer passwords without requiring email delivery.
 const tenantLogin='/r/'+tenants[0].slug+'/api/login';
 const previousTenantToken=(await request(tenantLogin,'POST',{password:'restaurant-password-123'},'')).data.token;
 const resetPath='/api/customers/'+tenants[0].id+'/reset-password';
 assert.equal((await request(resetPath,'POST',{password:'new-password-123'},'')).status,401);
 assert.equal((await request(resetPath,'POST',{password:'short'})).status,400);
 assert.equal((await request('/api/password-reset/request','POST',{email:'admin@example.com'},'')).status,404);
 assert.equal((await request('/api/password-reset/confirm','POST',{token:'a'.repeat(43),password:'new-password-123'},'')).status,404);
 await request('/api/email/settings','PUT',{...settings,enabled:false});
 const queueBefore=(await q('SELECT COUNT(*) n FROM email_queue'))[0].n;
 assert.equal((await request(resetPath,'POST',{password:'new-password-123'})).status,200);
 assert.equal((await q('SELECT COUNT(*) n FROM email_queue'))[0].n,queueBefore);
 assert.equal((await request(tenantLogin,'POST',{password:'restaurant-password-123'},'')).status,401);
 assert.equal((await request(tenantLogin,'POST',{password:'new-password-123'},'')).status,200);
 assert.equal((await request('/r/'+tenants[0].slug+'/api/admin','GET',undefined,previousTenantToken)).status,401);
 assert.equal((await request('/r/'+tenants[1].slug+'/api/login','POST',{password:'restaurant-password-123'},'')).status,200);
 assert.equal((await request('/api/login','POST',{password:process.env.ADMIN_PASSWORD},'')).status,200);
 await run("UPDATE database_registry SET status='archived' WHERE customer_id=?",[tenants[0].id]);
 assert.equal((await request(resetPath,'POST',{password:'archived-password-123'})).status,400);
 await run("UPDATE database_registry SET status='active' WHERE customer_id=?",[tenants[0].id]);
 await request('/api/email/settings','PUT',settings);
 // Isolate transport work from already checked lifecycle events.
 await run("UPDATE email_queue SET status='expired' WHERE status='pending'");
 await email.enqueueEmail({customerId:tenants[0].id,event:'test',to:'guest@example.com',dedupe:'transport:success'});await ready();const sends=sent.length;await email.processEmailQueue();assert.equal(sent.length,sends+1);assert.equal((await newest()).status,'sent');assert.equal((await newest()).payload_cipher,'');
 const decoded=Buffer.from(sent.at(-1).raw,'base64url').toString();assert.match(decoded,/Reply-To: <cedar@example.com>/);
 await email.enqueueEmail({event:'test',to:'guest@example.com',dedupe:'transport:rate'});mode='rate';await ready();await email.processEmailQueue();const rate=await newest();assert.equal(rate.status,'pending');assert.equal(rate.attempts,1);assert.ok(Date.parse(rate.available_at+'Z')>Date.now()+110000);
 await run("UPDATE email_queue SET status='expired' WHERE id=?",[rate.id]);
 await email.enqueueEmail({event:'test',to:'guest@example.com',dedupe:'transport:unknown'});mode='timeout';await ready();await email.processEmailQueue();assert.equal((await newest()).status,'uncertain');
 await email.enqueueEmail({event:'test',to:'guest@example.com',dedupe:'transport:refresh'});mode='reject-once';await ready();const refreshCount=refreshes;await email.processEmailQueue();assert.equal((await newest()).status,'sent');assert.ok(refreshes>refreshCount);
 // Global throttling, tenant caps, retry ceiling, expiration and concurrent workers.
 await email.enqueueEmail({customerId:tenants[0].id,event:'test',to:'guest@example.com',dedupe:'transport:tenant-cap'});await email.saveEmailSettings({...settings,per_tenant_hour:1});await ready();const prior=sent.length;await email.processEmailQueue();assert.equal(sent.length,prior);assert.equal((await newest()).attempts,0);await email.saveEmailSettings(settings);await ready();await Promise.all([email.processEmailQueue(),email.processEmailQueue()]);assert.equal(sent.length,prior+1);
 await email.enqueueEmail({event:'test',to:'guest@example.com',dedupe:'transport:global-cap'});await email.processEmailQueue();assert.equal((await newest()).attempts,0);await run("UPDATE email_queue SET status='expired' WHERE dedupe_key='transport:global-cap'");
 await email.enqueueEmail({event:'test',to:'guest@example.com',dedupe:'transport:ceiling'});await run("UPDATE email_queue SET attempts=4 WHERE dedupe_key='transport:ceiling'");mode='rate';await ready();await email.processEmailQueue();assert.equal((await newest()).status,'failed');assert.equal((await newest()).attempts,5);
 await email.enqueueEmail({event:'test',to:'guest@example.com',dedupe:'transport:expired'});await run("UPDATE email_queue SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE dedupe_key='transport:expired'");await ready();await email.processEmailQueue();assert.equal((await newest()).status,'expired');assert.equal((await newest()).payload_cipher,'');
 await email.enqueueEmail({event:'test',to:'guest@example.com',dedupe:'transport:revoked'});mode='revoked';await run('UPDATE email_service SET access_expires=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 HOUR)');await ready();await email.processEmailQueue();assert.equal((await q("SELECT status FROM email_queue WHERE dedupe_key='transport:revoked'"))[0].status,'pending');assert.equal((await email.emailStatus()).auth_status,'authorization_required');assert.equal((await newest()).event_type,'authorization_alert');
 const logs=JSON.stringify((await request('/api/email/logs')).data);assert.ok(!logs.includes('fake-refresh-token'));assert.ok(!logs.includes('reset-password?token='));
 console.log('PASS: send-only OAuth + PKCE/state/cookie checks, encrypted secrets, escaped MIME/templates, lifecycle emails, transactional tenant-isolated order outboxes, authenticated per-customer password reset, Gmail delivery, token refresh, retry backoff, ambiguous sends and revocation alerts');
}finally{
 globalThis.fetch=originalFetch;app?.locals.closeRestaurants?.();if(server)await new Promise(r=>server.close(r));
 assert.match(database,/^qr_email_test_[a-f0-9]{12}$/);
 for(const row of await q('SELECT db_name,db_user FROM database_registry').catch(()=>[])){assert.match(row.db_name,/^qr_tenant_\d+_[a-f0-9]{8}$/);assert.match(row.db_user,/^qr_\d+_[a-f0-9]{8}$/);await pool.query('DROP DATABASE '+identifier(row.db_name));await pool.query("DROP USER ?@'127.0.0.1'",[row.db_user]);}
 await pool.query('DROP DATABASE '+identifier(database));await closeDatabase();const cleanup=path.resolve(process.env.TENANT_ASSET_ROOT);assert.equal(cleanup,path.resolve('tmp',database));await rm(cleanup,{recursive:true,force:true});
}
