import crypto from 'node:crypto';
import { transaction } from './database.js';
import { adminHash, verifyAdminPassword } from './tenants.js';
import { MailError, encryptionReady, validEmail } from './gmail.js';
import { service, enqueueEmail } from './email-service.js';
export async function resetCustomerPassword(customerId,body) {
 const password=body.password;
 if(typeof password!=='string'||password.length<10||password.length>200)throw new MailError('Enter a password containing 10 to 200 characters.');
 const hash=adminHash(password);
 return transaction(async c=>{
  const [[customer]]=await c.execute('SELECT c.restaurant,r.status FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE c.id=? FOR UPDATE',[customerId]);
  if(!customer)throw new MailError('This customer does not have a connected administrator account.');
  if(customer.status!=='active')throw new MailError('Restore this customer’s access before resetting its password.');
  await c.execute('UPDATE database_registry SET admin_hash=?,token_secret=? WHERE customer_id=?',[hash,crypto.randomBytes(48).toString('hex'),customerId]);
  await c.execute('UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP() WHERE customer_id=? AND used_at IS NULL',[customerId]);
  return {ok:true,message:`Password updated for ${customer.restaurant}. Existing customer admin sessions have been signed out.`};
 });
}
export async function emailRestaurantLogin(customerId,body) {
 const settings=await service();
 if(!settings.settings.enabled || settings.auth_status!=='connected' || !encryptionReady())throw new MailError('Connect Google and enable email delivery in Settings before sending login details.');
 const password=body.password;
 if(typeof password!=='string'||password.length<10||password.length>200)throw new MailError('Enter a password containing 10 to 200 characters.');
 const reset=body.reset_password===true;
 return transaction(async c=>{
  const [[restaurant]]=await c.execute("SELECT c.*,r.admin_hash,r.status FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE c.id=? FOR UPDATE",[customerId]);
  if(!restaurant || restaurant.status!=='active')throw new MailError('Choose an active restaurant account.');
  if(!validEmail(restaurant.email))throw new MailError('Save a valid contact email for this restaurant first.');
  const [[recent]]=await c.execute("SELECT COUNT(*) n FROM email_queue WHERE customer_id=? AND event_type='login_credentials' AND created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 HOUR)",[customerId]);
  if(recent.n>=3)throw new MailError('Login details can be emailed up to three times per restaurant per hour.');
  if(!reset && !verifyAdminPassword(password,restaurant.admin_hash))throw new MailError('That password does not match this restaurant account. Enter the current password or choose to set a new one.');
  const hash=reset?adminHash(password):restaurant.admin_hash;
  if(reset){await c.execute('UPDATE database_registry SET admin_hash=?,token_secret=? WHERE customer_id=?',[hash,crypto.randomBytes(48).toString('hex'),customerId]);await c.execute('UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP() WHERE customer_id=? AND used_at IS NULL',[customerId]);}
  await enqueueEmail({customerId,event:'login_credentials',to:restaurant.email,data:{restaurant:restaurant.restaurant,name:restaurant.name,menuUrl:restaurant.menu_url,adminUrl:restaurant.admin_url,actionUrl:restaurant.admin_url,password},dedupe:'login:'+customerId+':'+crypto.randomUUID(),expiresMinutes:60,credentialGuard:hash},c);
  return {ok:true,message:reset?'New password saved and login email queued. Existing restaurant admin sessions have been signed out.':'Login details queued for the restaurant’s saved email address.'};
 });
}
