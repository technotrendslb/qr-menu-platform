import {q,run,transaction} from './database.js';
import {service} from './email-service.js';
import {getContactSettings} from './contact-settings.js';
export async function getPlatformBranding(){
 const contacts=await getContactSettings();const email=await service();const [row]=await q('SELECT settings FROM platform_settings WHERE id=1');
 const saved=typeof row.settings==='string'?JSON.parse(row.settings):row.settings;
 return {name:email.settings.display_name,logo_url:String(saved.logo_url||''),...contacts};
}
export async function savePlatformBranding(body){
 const current=await getPlatformBranding();
 const mobile=String(body.mobile_phone??current.mobile_phone).trim(),whatsapp=String(body.whatsapp_number??current.whatsapp_number).trim(),email=String(body.administration_email??current.administration_email).trim();
 const validPhone=value=>!value||(value.length<=40&&/^\+?[0-9().\-\s]+$/.test(value)&&/\d/.test(value));
 if(!validPhone(mobile)||!validPhone(whatsapp))throw new Error('Enter a valid mobile and WhatsApp number');
 if(email&&(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||/[\u0000-\u001f\u007f]/.test(email)))throw new Error('Enter a valid contact email');
 const name=String(body.name||'').trim(),logo=String(body.logo_url||'').trim();
 if(!name||name.length>120||/[\u0000-\u001f\u007f]/.test(name))throw new Error('Enter a platform name (120 characters maximum)');
 if(logo){
  if(logo.startsWith('data:')){
   const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(logo);
   if(!match||logo.length>410000)throw new Error('Upload a PNG, JPG or WEBP logo under 300 KB');
   const bytes=Buffer.from(match[2],'base64');
   const valid=match[1]==='png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):match[1]==='jpeg'?bytes[0]===255&&bytes[1]===216:bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
   if(!valid||bytes.length>300*1024)throw new Error('Upload a PNG, JPG or WEBP logo under 300 KB');
  }else{
   let url;try{url=new URL(logo);}catch{throw new Error('Enter a valid HTTPS logo URL');}
   if(logo.length>2048||url.username||url.password||!(url.protocol==='https:'||(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))))throw new Error('Enter a valid HTTPS logo URL');
  }
 }
 await transaction(async c=>{await c.execute("UPDATE email_service SET settings=JSON_SET(settings,'$.display_name',?,'$.admin_email',?) WHERE id=1",[name,email]);await c.execute("UPDATE platform_settings SET settings=JSON_SET(settings,'$.logo_url',?,'$.mobile_phone',?,'$.whatsapp_number',?) WHERE id=1",[logo,mobile,whatsapp]);});
 return getPlatformBranding();
}
