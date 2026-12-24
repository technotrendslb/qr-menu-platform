import crypto from 'node:crypto';
export const SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/.test(value);
export const digest = value => crypto.createHash('sha256').update(value).digest('hex');
function key() {
  const value = process.env.EMAIL_ENCRYPTION_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error('EMAIL_ENCRYPTION_KEY must be 64 hexadecimal characters');
  return Buffer.from(value, 'hex');
}
export function seal(value) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm',key(),iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return [iv,cipher.getAuthTag(),data].map(b=>b.toString('base64url')).join('.');
}
export function unseal(value) {
  const [iv,tag,data] = value.split('.').map(v=>Buffer.from(v,'base64url'));
  const cipher = crypto.createDecipheriv('aes-256-gcm',key(),iv); cipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([cipher.update(data),cipher.final()]).toString('utf8'));
}
export function oauthConfig() {
  const { GOOGLE_CLIENT_ID:clientId, GOOGLE_CLIENT_SECRET:clientSecret } = process.env;
  const origin = new URL(process.env.PUBLIC_ORIGIN || 'http://localhost:3000');
  if (origin.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(origin.hostname)) throw new Error('Email OAuth requires HTTPS');
  return {clientId,clientSecret,redirectUri:new URL('/api/email/oauth/callback',origin).href,origin:origin.origin};
}
export function encryptionReady() { try { key(); return true; } catch { return false; } }
export function credentialsReady() {
  try { key(); const c=oauthConfig(); return Boolean(c.clientId && c.clientSecret); } catch { return false; }
}
export function authorizationUrl(state, verifier) {
  const c=oauthConfig();
  const params=new URLSearchParams({client_id:c.clientId,redirect_uri:c.redirectUri,response_type:'code',scope:SEND_SCOPE,access_type:'offline',prompt:'consent',state,code_challenge:digestBase64(verifier),code_challenge_method:'S256'});
  return 'https://accounts.google.com/o/oauth2/v2/auth?'+params;
}
const digestBase64 = value => crypto.createHash('sha256').update(value).digest('base64url');
export class MailError extends Error {
  constructor(code, kind='permanent', retryAfter=0) { super(code); this.code=code; this.kind=kind; this.retryAfter=retryAfter; }
}
export async function tokenRequest(parameters, fetcher=fetch) {
  const c=oauthConfig(); let response;
  try { response=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.clientId,client_secret:c.clientSecret,...parameters}),signal:AbortSignal.timeout(15000)}); }
  catch { throw new MailError('token_endpoint_unavailable','transient'); }
  const data=await response.json().catch(()=>({}));
  if (!response.ok) {
    const revoked=['invalid_grant','invalid_client','unauthorized_client'].includes(data.error);
    throw new MailError(revoked?'google_authorization_required':'google_token_error',revoked?'auth':response.status>=500||response.status===429?'transient':'permanent');
  }
  if (!data.access_token || !Number.isFinite(Number(data.expires_in))) throw new MailError('invalid_token_response','auth');
  if (data.scope && data.scope.split(' ').some(s=>s!==SEND_SCOPE)) throw new MailError('unexpected_google_permissions','auth');
  if (data.scope && !data.scope.split(' ').includes(SEND_SCOPE)) throw new MailError('gmail_send_permission_missing','auth');
  return data;
}
export function mimeMessage({sender,to,replyTo,name,subject,html,text}) {
  if(!validEmail(sender)||!validEmail(to)||(replyTo&&!validEmail(replyTo)))throw new MailError('invalid_email_address');
  const encoded = value => '=?UTF-8?B?'+Buffer.from(String(value)).toString('base64')+'?=';
  const boundary='qr_'+crypto.randomBytes(16).toString('hex');
  const base64=value=>Buffer.from(value).toString('base64').match(/.{1,76}/g)?.join('\r\n')||'';
  return [`From: ${encoded(name)} <${sender}>`,`To: <${to}>`,...(replyTo?[`Reply-To: <${replyTo}>`]:[]),`Subject: ${encoded(subject)}`,'MIME-Version: 1.0',`Content-Type: multipart/alternative; boundary="${boundary}"`,'',`--${boundary}`,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',base64(text),`--${boundary}`,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',base64(html),`--${boundary}--`,''].join('\r\n');
}
export async function sendGmail(accessToken, message, fetcher=fetch) {
  let response;
  try { response=await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{authorization:'Bearer '+accessToken,'content-type':'application/json'},body:JSON.stringify({raw:Buffer.from(mimeMessage(message)).toString('base64url')}),signal:AbortSignal.timeout(20000)}); }
  catch { throw new MailError('gmail_delivery_unknown','uncertain'); }
  const body=await response.json().catch(()=>({}));
  if(response.ok){if(!body.id)throw new MailError('gmail_delivery_unknown','uncertain');return body.id;}
  if(response.status===401) throw new MailError('gmail_access_token_rejected','refresh');
  const reason=body.error?.errors?.[0]?.reason;
  if(response.status===429 || ['rateLimitExceeded','userRateLimitExceeded','dailyLimitExceeded'].includes(reason) || response.status>=500) {
    const raw=response.headers.get('retry-after');const seconds=/^\d+$/.test(raw||'')?Number(raw):Math.max(0,(Date.parse(raw)-Date.now())/1000)||0;
    throw new MailError('gmail_rate_or_server_limit','transient',Math.min(seconds,86400));
  }
  if(response.status===403)throw new MailError('gmail_permission_or_api_disabled','auth');
  throw new MailError('gmail_request_rejected');
}
export const retryDelay = (attempt,retryAfter=0) => Math.max(retryAfter,Math.min(3600,30*2**Math.max(0,attempt-1))) + Math.floor(Math.random()*10);
