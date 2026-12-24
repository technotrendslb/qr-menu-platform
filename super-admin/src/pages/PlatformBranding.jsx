import {useEffect,useState} from 'react';
import {api} from '../api';

export default function PlatformBranding({onSaved}){
 const [form,setForm]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{api('platform-branding').then(setForm).catch(e=>setError(e.message));},[]);
 const change=key=>e=>setForm(current=>({...current,[key]:e.target.value}));
 const upload=file=>{
  if(!file)return;
  setError('');
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>300*1024){setError('Choose a PNG, JPG or WEBP under 300 KB.');return;}
  const reader=new FileReader();
  reader.onload=()=>setForm(current=>({...current,logo_url:reader.result}));
  reader.onerror=()=>setError('The logo could not be read. Choose the file again.');
  reader.readAsDataURL(file);
 };
 const save=async e=>{
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{setForm(await api('platform-branding','PUT',form));setNotice('Business details saved.');onSaved?.();}
  catch(e){setError(e.message);}finally{setBusy(false);}
 };
 if(!form)return <section className="panel">{error?<p className="msg err" role="alert">{error}</p>:<p>Loading business details...</p>}</section>;
 return <form className="panel platform-brand-form" onSubmit={save}>
  <h3>Business details</h3>
  <fieldset disabled={busy}>
   <div className="form2">
    <label>Business name<input required maxLength={120} value={form.name} onChange={change('name')}/></label>
    <label>Contact email<input type="email" maxLength={254} value={form.administration_email||''} onChange={change('administration_email')}/></label>
    <label>Mobile number<input type="tel" maxLength={40} value={form.mobile_phone||''} onChange={change('mobile_phone')}/></label>
    <label>WhatsApp number<input type="tel" maxLength={40} value={form.whatsapp_number||''} onChange={change('whatsapp_number')}/></label>
   </div>
   <div className="form2 platform-logo-fields">
    <label>Upload business logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(e.target.files?.[0])}/><small>PNG, JPG or WEBP, up to 300 KB</small></label>
    <label>Logo URL<input type="url" placeholder="https://example.com/logo.png" value={form.logo_url.startsWith('data:')?'':form.logo_url} onChange={change('logo_url')}/></label>
   </div>
   <div className="platform-brand-preview">{form.logo_url?<img src={form.logo_url} alt="Business logo preview"/>:<span aria-hidden="true">{form.name.slice(0,1)}</span>}<b>{form.name}</b>{form.logo_url&&<button type="button" className="btn sm ghost" onClick={()=>setForm({...form,logo_url:''})}>Remove logo</button>}</div>
   <button className="btn" disabled={busy}>{busy?'Saving...':'Save business details'}</button>
  </fieldset>
  {error&&<p className="msg err" role="alert">{error}</p>}
  {notice&&<p className="msg" role="status">{notice}</p>}
 </form>;
}
