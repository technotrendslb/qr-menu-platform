import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { api } from '../api';

export default function CustomerPasswordReset({customer,onClose,onSaved}) {
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const dialog=useRef(null);
 useEffect(()=>{
  const previous=document.activeElement;
  dialog.current?.querySelector('input')?.focus();
  return()=>previous?.focus();
 },[]);
 const submit=async event=>{
  event.preventDefault();if(busy)return;setError('');
  if(password!==confirm){setError('Passwords must match.');return;}
  setBusy(true);
  try{const result=await api('customers/'+customer.id+'/reset-password','POST',{password});setPassword('');setConfirm('');onSaved(result.message);}
  catch(issue){setError(issue.message);}finally{setBusy(false);}
 };
 const keys=event=>{
  if(event.key==='Escape'&&!busy){event.preventDefault();onClose();}
  if(event.key!=='Tab')return;
  const controls=[...dialog.current.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
 };
 return <div className="admin-dialog-overlay" onClick={()=>{if(!busy)onClose();}} onKeyDown={keys}>
  <form ref={dialog} className="panel customer-password-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-password-title" aria-describedby="customer-password-description" onSubmit={submit} onClick={event=>event.stopPropagation()}>
   <div className="customer-password-heading"><span className="customer-password-icon"><KeyRound size={23}/></span><button type="button" className="customer-password-close" disabled={busy} aria-label="Close password reset" onClick={onClose}><X size={20}/></button></div>
   <span className="customer-preview-kicker">CUSTOMER ACCESS</span><h2 id="customer-password-title">Reset password</h2>
   <p id="customer-password-description">Set a new administrator password for <b>{customer.restaurant}</b>. Their current sessions will be signed out.</p>
   <label htmlFor="customer-new-password">New password</label><div className="customer-password-input"><input id="customer-new-password" type={visible?'text':'password'} autoComplete="new-password" minLength={10} maxLength={200} value={password} onChange={event=>setPassword(event.target.value)} required disabled={busy}/><button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div><small>Use 10–200 characters.</small>
   <label htmlFor="customer-confirm-password">Confirm new password</label><input id="customer-confirm-password" type={visible?'text':'password'} autoComplete="new-password" minLength={10} maxLength={200} value={confirm} onChange={event=>setConfirm(event.target.value)} required disabled={busy}/>
   {error&&<div className="msg err" role="alert">{error}</div>}
   <div className="customer-password-actions"><button className="customer-primary" disabled={busy}>{busy?'Saving password…':'Save new password'}</button><button className="customer-secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button></div>
   <p className="customer-password-note">Share the new password with the customer. You can use “Email login details” separately.</p>
  </form>
 </div>;
}
