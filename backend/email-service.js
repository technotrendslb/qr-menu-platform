import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import { q, run, pool, transaction, connectionOptions, masterName } from './database.js';
import { credentialsReady, encryptionReady, oauthConfig, authorizationUrl, tokenRequest, sendGmail, seal, unseal, digest, validEmail, MailError, retryDelay } from './gmail.js';
import { renderEmail } from './email-templates.js';
const defaults={enabled:false,sender_email:'',display_name:'ScanGow',admin_email:'',per_minute:6,per_tenant_hour:60};
const execute = async (connection,sql,args=[]) => connection ? (await connection.execute(sql,args))[0] : q(sql,args);
export async function service() {
  await run('INSERT IGNORE INTO email_service(id,settings) VALUES(1,?)',[JSON.stringify(defaults)]);
  const [row]=await q('SELECT * FROM email_service WHERE id=1');
  return {...row,settings:{...defaults,...(typeof row.settings==='string'?JSON.parse(row.settings):row.settings)}};
}
export async function emailStatus() {
  const row=await service();
  const stats=await q('SELECT status,COUNT(*) count FROM email_queue GROUP BY status');
  return {settings:row.settings,credentials_ready:credentialsReady(),redirect_uri:oauthConfig().redirectUri,auth_status:row.auth_status,auth_error:row.auth_error,stats:Object.fromEntries(stats.map(r=>[r.status,r.count]))};
}
export async function saveEmailSettings(body) {
  const settings={enabled:body.enabled===true,sender_email:String(body.sender_email||'').trim(),display_name:String(body.display_name||'').trim(),admin_email:String(body.admin_email||'').trim(),per_minute:Number(body.per_minute),per_tenant_hour:Number(body.per_tenant_hour)};
  if(!validEmail(settings.sender_email)||!settings.display_name||settings.display_name.length>120||(settings.admin_email&&!validEmail(settings.admin_email))||!Number.isInteger(settings.per_minute)||settings.per_minute<1||settings.per_minute>60||!Number.isInteger(settings.per_tenant_hour)||settings.per_tenant_hour<1||settings.per_tenant_hour>1000)throw new MailError('Enter a valid sender, display name and sending limits');
  await service(); await run('UPDATE email_service SET settings=? WHERE id=1',[JSON.stringify(settings)]);return {ok:true};
}
export async function getBrand(customerId,connection) {
  if(!customerId)return {};
  const [row]=await execute(connection,'SELECT c.restaurant,b.display_name,b.reply_to,b.accent,b.footer FROM customers c LEFT JOIN email_branding b ON b.customer_id=c.id WHERE c.id=?',[customerId]);
  if(!row)throw new MailError('restaurant_not_found');
  return {...row,display_name:row.display_name||row.restaurant};
}
export async function enqueueEmail({customerId=null,event,to,data={},dedupe,expiresMinutes=1440,credentialGuard},connection) {
  if(!validEmail(to))return false;
  if(!encryptionReady()){console.error('Email event skipped: configure the private EMAIL_ENCRYPTION_KEY.');return false;}
  const brand=await getBrand(customerId,connection);
  const rendered=renderEmail(event,data,brand);
  await execute(connection,'INSERT IGNORE INTO email_queue(customer_id,event_type,dedupe_key,recipient,payload_cipher,available_at,created_at,expires_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? MINUTE))',[customerId,event,dedupe,to,seal({...rendered,...(credentialGuard?{credentialGuard}:{})}),expiresMinutes]);
  return true;
}
export async function customerEvent(customerId,event,dedupe,extra={},connection) {
  const [c]=await execute(connection,'SELECT * FROM customers WHERE id=?',[customerId]);if(!c)return false;
  return enqueueEmail({customerId,event,to:c.email,data:{restaurant:c.restaurant,name:c.name,expiresAt:c.expires_at,actionUrl:c.admin_url,...extra},dedupe},connection);
}
export async function beginAuthorization() {
  if(!credentialsReady())throw new MailError('Configure server-side Google credentials and EMAIL_ENCRYPTION_KEY first');
  const state=crypto.randomBytes(32).toString('base64url'), browser=crypto.randomBytes(32).toString('base64url'), verifier=crypto.randomBytes(48).toString('base64url');
  await run('DELETE FROM email_oauth_states WHERE expires_at<UTC_TIMESTAMP()');
  await run('INSERT INTO email_oauth_states VALUES(?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE))',[digest(state),digest(browser),seal(verifier)]);
  const secure=oauthConfig().origin.startsWith('https:');
  return {url:authorizationUrl(state,verifier),cookie:`gmail_oauth=${browser}; Path=/api/email/oauth; HttpOnly; SameSite=Lax; Max-Age=600${secure?'; Secure':''}`};
}
async function storeToken(data,refreshToken) {
  await service();
  await run("UPDATE email_service SET refresh_cipher=?,access_cipher=?,access_expires=DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? SECOND),auth_status='connected',auth_error=NULL WHERE id=1",[seal(data.refresh_token||refreshToken),seal(data.access_token),Math.max(1,Number(data.expires_in)-60)]);
}
export async function finishAuthorization({state,code,error},cookie='') {
  const browser=cookie.split(';').map(c=>c.trim()).find(c=>c.startsWith('gmail_oauth='))?.slice(12)||'';
  if(typeof state!=='string'||typeof code!=='string'&& !error||!browser)throw new MailError('invalid_oauth_state');
  const row=await transaction(async c=>{
    const [rows]=await c.execute('SELECT * FROM email_oauth_states WHERE state_hash=? AND browser_hash=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[digest(state),digest(browser)]);
    if(!rows[0])throw new MailError('invalid_oauth_state');
    await c.execute('DELETE FROM email_oauth_states WHERE state_hash=?',[digest(state)]);return rows[0];
  });
  if(error)throw new MailError('google_authorization_cancelled');
  const data=await tokenRequest({grant_type:'authorization_code',code,redirect_uri:oauthConfig().redirectUri,code_verifier:unseal(row.verifier_cipher)});
  if(!data.refresh_token)throw new MailError('google_offline_consent_required');
  await storeToken(data,data.refresh_token);
}
async function authFailure(code) {
  const row=await service();
  const changed=await run("UPDATE email_service SET auth_status='authorization_required',auth_error=?,access_cipher=NULL,access_expires=NULL WHERE id=1 AND auth_status<>'authorization_required'",[code]);
  if(changed.affectedRows && validEmail(row.settings.admin_email)) {
    try{await enqueueEmail({event:'authorization_alert',to:row.settings.admin_email,data:{reason:code},dedupe:'auth-alert:'+crypto.randomUUID()});}catch{console.error('Google authorization alert email could not be queued.');}
  }
  if(changed.affectedRows)console.error('Gmail authorization requires Super Admin attention:',code);
}
export async function accessToken(force=false) {
  const row=await service();
  try {
    if(!force && row.access_cipher && row.access_expires && Date.parse(row.access_expires+'Z')>Date.now())return unseal(row.access_cipher);
    if(!row.refresh_cipher)throw new MailError('google_authorization_required','auth');
    const refresh=unseal(row.refresh_cipher);
    const data=await tokenRequest({grant_type:'refresh_token',refresh_token:refresh});
    await storeToken(data,refresh);return data.access_token;
  }catch(caught){
    const error=caught instanceof MailError?caught:new MailError('google_credentials_unreadable','auth');
    if(error.kind==='auth')await authFailure(error.code);throw error;
  }
}
export async function disconnectEmail() {
  // Remove local tokens immediately. Revoke the app in Google Account permissions if desired.
  await run("UPDATE email_service SET refresh_cipher=NULL,access_cipher=NULL,access_expires=NULL,auth_status='not_connected',auth_error=NULL WHERE id=1");return {ok:true};
}
export async function emailApi(path,method,body) {
  if(path[1]==='settings'&&method==='GET')return emailStatus();
  if(path[1]==='settings'&&method==='PUT')return saveEmailSettings(body);
  if(path[1]==='connect'&&method==='POST')return beginAuthorization();
  if(path[1]==='disconnect'&&method==='POST')return disconnectEmail();
  if(path[1]==='test'&&method==='POST'){
    const row=await service();if(!row.settings.enabled||row.auth_status!=='connected')throw new MailError('Enable email and connect Google before sending a test');
    if(!validEmail(body.to))throw new MailError('Enter a valid test email address');
    await transaction(async c=>{await c.execute('SELECT id FROM email_service WHERE id=1 FOR UPDATE');const [[recent]]=await c.execute("SELECT COUNT(*) count FROM email_queue WHERE event_type='test' AND created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE)");if(recent.count>=3)throw new MailError('Wait a minute before sending another test');await enqueueEmail({event:'test',to:body.to,dedupe:'test:'+crypto.randomUUID(),customerId:body.customer_id?Number(body.customer_id):null},c);});return {ok:true,message:'Test email queued. Check email logs for delivery.'};
  }
  if(path[1]==='logs'&&method==='GET')return q('SELECT e.id,e.customer_id,c.restaurant,e.recipient,e.event_type,e.status,e.attempts,e.last_error,e.created_at,e.sent_at,e.gmail_id FROM email_queue e LEFT JOIN customers c ON c.id=e.customer_id ORDER BY e.id DESC LIMIT 200');
  if(path[1]==='branding'&&method==='GET')return q('SELECT * FROM email_branding');
  if(path[1]==='branding'&&method==='PUT'){
    const id=Number(body.customer_id);if(!Number.isSafeInteger(id)||id<1)throw new MailError('Choose a restaurant');await getBrand(id);
    const name=String(body.display_name||'').trim(),reply=String(body.reply_to||'').trim(),accent=String(body.accent||'#183f32'),footer=String(body.footer||'').trim();
    if(name.length>120||footer.length>255||(reply&&!validEmail(reply))||!/^#[a-f0-9]{6}$/i.test(accent))throw new MailError('Check branding name, reply-to email, color and footer');
    await run('INSERT INTO email_branding(customer_id,display_name,reply_to,accent,footer) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE display_name=VALUES(display_name),reply_to=VALUES(reply_to),accent=VALUES(accent),footer=VALUES(footer)',[id,name,reply,accent,footer]);return {ok:true};
  }
  throw new MailError('Email endpoint not found');
}
export async function collectTenantOutbox() {
  const tenants=await q("SELECT c.id,r.db_name,r.db_user,r.db_password FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE r.status='active'");
  for(const tenant of tenants){let db;
    try{
      db=await mysql.createConnection({...connectionOptions,user:tenant.db_user,password:tenant.db_password,database:tenant.db_name});
      const [rows]=await db.execute('SELECT id,event_type,payload,created_at FROM email_outbox WHERE dispatched_at IS NULL ORDER BY id LIMIT 25');
      for(const row of rows){
        const data=typeof row.payload==='string'?JSON.parse(row.payload):row.payload;
        if(row.event_type!=='order_confirmation'||!validEmail(data.to)) {await db.execute('UPDATE email_outbox SET dispatched_at=UTC_TIMESTAMP(),payload=JSON_OBJECT() WHERE id=?',[row.id]);continue;}
        // The tenant ID comes from the registry connection, never from an outbox payload.
        if(Date.parse(row.created_at+'Z')>Date.now()-86400000)await enqueueEmail({customerId:tenant.id,event:'order_confirmation',to:data.to,data,dedupe:`outbox:${tenant.id}:${row.id}`});
        await db.execute('UPDATE email_outbox SET dispatched_at=UTC_TIMESTAMP(),payload=JSON_OBJECT() WHERE id=?',[row.id]);
      }
    }catch(error){if(error.code!=='ER_NO_SUCH_TABLE')console.error('Tenant email outbox unavailable:',tenant.id);}
    finally{await db?.end();}
  }
}
export async function collectExpirations(){
  const rows=await q("SELECT c.id,c.expires_at,c.expires_at<CURRENT_DATE expired FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE r.status='active' AND c.expires_at<=DATE_ADD(CURRENT_DATE,INTERVAL 7 DAY) AND c.expires_at>=DATE_SUB(CURRENT_DATE,INTERVAL 30 DAY)");
  for(const row of rows)await customerEvent(row.id,'expiration',`expiry:${row.id}:${row.expires_at}:${row.expired?'expired':'soon'}`,{expired:Boolean(row.expired),actionUrl:undefined});
}
export async function processEmailQueue({fetcher=fetch}={}) {
  const lock=await pool.getConnection();let held=false;
  try {
    const [[result]]=await lock.query("SELECT GET_LOCK(?,0) held",['qr_email_'+digest(masterName).slice(0,32)]);held=Boolean(result.held);if(!held)return;
    await run("UPDATE email_queue SET status='uncertain',last_error='worker_interrupted_delivery_unknown' WHERE status='processing' AND available_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 5 MINUTE)");
    await run("UPDATE email_queue SET status='expired',payload_cipher='' WHERE status='pending' AND expires_at<UTC_TIMESTAMP()");
    await run("UPDATE email_queue SET payload_cipher='' WHERE status IN ('failed','uncertain','expired') AND expires_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 7 DAY) AND payload_cipher<>''");
    const row=await service();if(!row.settings.enabled||row.auth_status!=='connected'||!credentialsReady())return;
    const gap=60000/row.settings.per_minute;
    if(row.last_attempt && Date.parse(row.last_attempt+'Z')>Date.now()-gap)return;
    const [job]=await q(`SELECT e.* FROM email_queue e LEFT JOIN database_registry r ON r.customer_id=e.customer_id WHERE e.status='pending' AND e.available_at<=UTC_TIMESTAMP() AND e.expires_at>UTC_TIMESTAMP() AND (e.customer_id IS NULL OR r.status='active') AND (SELECT COUNT(*) FROM email_logs l WHERE l.customer_id=e.customer_id AND l.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 HOUR))<? ORDER BY e.id LIMIT 1`,[row.settings.per_tenant_hour]);
    if(!job){if(row.access_expires && Date.parse(row.access_expires+'Z')<Date.now())try{await accessToken();}catch{}return;}
    await run("UPDATE email_queue SET status='processing',attempts=attempts+1,available_at=UTC_TIMESTAMP() WHERE id=?",[job.id]);
    await run('UPDATE email_service SET last_attempt=UTC_TIMESTAMP() WHERE id=1');
    let outcome='sent',errorCode=null;
    try{
      const payload=unseal(job.payload_cipher);
      if(job.event_type==='login_credentials'){
        const [current]=await q('SELECT c.email,r.admin_hash FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE c.id=?',[job.customer_id]);
        if(!current || current.admin_hash!==payload.credentialGuard || String(current.email).toLowerCase()!==job.recipient.toLowerCase())throw new MailError('login_details_superseded');
      }
      const token=await accessToken();const message={...payload,sender:row.settings.sender_email,to:job.recipient};if(!job.customer_id)message.name=row.settings.display_name;
      let gmailId;
      try{gmailId=await sendGmail(token,message,fetcher);}catch(error){if(error.kind!=='refresh')throw error;const renewed=await accessToken(true);gmailId=await sendGmail(renewed,message,fetcher);}
      await run("UPDATE email_queue SET status='sent',sent_at=UTC_TIMESTAMP(),gmail_id=?,last_error=NULL,payload_cipher='' WHERE id=?",[gmailId,job.id]);
    }catch(error){
      errorCode=error instanceof MailError?error.code:'email_processing_error';
      if(['auth','refresh'].includes(error.kind)){outcome='authorization_required';await authFailure(errorCode);await run("UPDATE email_queue SET status='pending',attempts=GREATEST(0,attempts-1),last_error=?,available_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE id=?",[errorCode,job.id]);}
      else if(error.kind==='transient'&&job.attempts+1<5){outcome='retry';await run("UPDATE email_queue SET status='pending',last_error=?,available_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? SECOND) WHERE id=?",[errorCode,retryDelay(job.attempts+1,error.retryAfter),job.id]);}
      else{outcome=error.kind==='uncertain'?'uncertain':'failed';await run('UPDATE email_queue SET status=?,last_error=? WHERE id=?',[outcome,errorCode,job.id]);}
    }
    await run('INSERT INTO email_logs(queue_id,customer_id,outcome,error_code,created_at) VALUES(?,?,?,?,UTC_TIMESTAMP())',[job.id,job.customer_id,outcome,errorCode]);
  }finally{try{if(held)await lock.query('SELECT RELEASE_LOCK(?)',['qr_email_'+digest(masterName).slice(0,32)]);}finally{lock.release();}}
}
export function startEmailWorker(){
  let busy=false,lastCollection=0,lastExpiry=0;
  const tick=async()=>{if(busy)return;busy=true;try{const state=await service();if(!state.settings.enabled){await processEmailQueue();return;}if(Date.now()-lastCollection>15000){await collectTenantOutbox();lastCollection=Date.now();}if(Date.now()-lastExpiry>3600000){await collectExpirations();lastExpiry=Date.now();}await processEmailQueue();}catch{console.error('Email worker needs attention; inspect email configuration and database connectivity.');}finally{busy=false;}};
  const timer=setInterval(tick,2000);timer.unref();void tick();return ()=>clearInterval(timer);
}
