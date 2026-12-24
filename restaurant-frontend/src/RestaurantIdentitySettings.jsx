import {useState} from 'react';
import {api,img,tenantBase} from './api';
import {useWebsite} from './Website';
import {MenuIcon} from './MenuIcons';

export default function RestaurantIdentitySettings({settings,onChange,onAssetSaved}) {
 const {t}=useWebsite();
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const upload=async(kind,file)=>{
  if(!file)return;
  setError('');setNotice('');
  const allowed=kind!=='menu'?['image/png','image/jpeg','image/webp']:['application/pdf'];
  if(!allowed.includes(file.type)||file.size>2*1024*1024){setError(kind!=='menu'?t('Choose a PNG, JPG or WEBP under 2 MB.','اختر صورة PNG أو JPG أو WEBP أصغر من 2 ميغابايت.'):t('Choose a PDF under 2 MB.','اختر ملف PDF أصغر من 2 ميغابايت.'));return;}
  setBusy(kind);
  try{const form=new FormData();form.set('file',file);const saved=await api('/settings/'+kind,{method:'POST',form});const key=kind==='menu'?'menu_file':kind;onAssetSaved(key,saved[key]);setNotice(t('File uploaded.','تم رفع الملف.'));}
  catch(issue){setError(issue.message);}finally{setBusy('');}
 };
 const remove=async kind=>{
  setBusy(kind);setError('');setNotice('');
  try{await api('/settings/'+kind,{method:'DELETE'});onAssetSaved(kind==='menu'?'menu_file':kind,'');setNotice(t('File removed.','تم حذف الملف.'));}
  catch(issue){setError(issue.message);}finally{setBusy('');}
 };
 return <section className="restaurant-identity-settings">
  <h3>{t("Customer identity","هوية العميل")}</h3>
  <div className="website-settings-grid">
   <label className="website-setting">{t("Customer name (English)","اسم العميل بالإنجليزية")}<input maxLength={255} value={settings.name||''} onChange={e=>onChange({...settings,name:e.target.value})}/></label>
   <label className="website-setting">{t("Customer name (Arabic)","اسم العميل بالعربية")}<input dir="rtl" maxLength={255} value={settings.name_ar||''} onChange={e=>onChange({...settings,name_ar:e.target.value})}/></label>
  </div>
  <div className="restaurant-assets-grid">
   <div className="customer-cover-control"><label>{t('Header background photo','صورة خلفية العنوان')}</label><img className="customer-cover-preview" src={settings.cover?img(settings.cover):tenantBase+'/menu-photos/cover.jpg'} alt={t('Menu header preview','معاينة خلفية القائمة')}/><p className="muted">{t('Shown behind your business name in Simple and Deluxe menus.','تظهر خلف اسم نشاطك في القوائم البسيطة والديلوكس.')}</p><label>{t('Upload or replace photo','رفع الصورة أو تحديثها')}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!!busy} onChange={e=>{upload('cover',e.target.files?.[0]);e.target.value='';}}/></label><small>PNG, JPG, WEBP / 2 MB</small><div className="row"><a className="link" href={settings.cover?img(settings.cover):tenantBase+'/menu-photos/cover.jpg'} download={settings.cover?'menu-header-photo.'+settings.cover.split('.').pop():'menu-header-photo.jpg'}>{t('Download current photo','تنزيل الصورة الحالية')}</a>{settings.cover&&<button type="button" className="link danger" disabled={!!busy} onClick={()=>remove('cover')}>{t('Use default photo','استخدام الصورة الافتراضية')}</button>}</div></div>
   <div className="restaurant-logo-control">
    <div className="restaurant-logo-preview">{settings.logo?<img src={img(settings.logo)} alt={t("Customer logo preview","معاينة شعار العميل")}/>:<MenuIcon name="plate"/>}</div>
    <div><label>{t("Upload customer logo","رفع شعار العميل")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!!busy} onChange={e=>{upload('logo',e.target.files?.[0]);e.target.value='';}}/></label><small>PNG, JPG, WEBP / 2 MB</small>{settings.logo&&<button className="link danger" type="button" disabled={!!busy} onClick={()=>remove('logo')}>{t('Remove logo','حذف الشعار')}</button>}</div>
   </div>
   <div className="restaurant-menu-upload"><label>{t('Upload PDF menu','رفع قائمة PDF')}<input type="file" accept="application/pdf,.pdf" disabled={!!busy} onChange={e=>{upload('menu',e.target.files?.[0]);e.target.value='';}}/></label><small>PDF / 2 MB</small>{settings.menu_file&&<div className="row"><a className="link" href={img(settings.menu_file)} target="_blank" rel="noreferrer">{t('View PDF menu','عرض قائمة PDF')}</a><button className="link danger" type="button" disabled={!!busy} onClick={()=>remove('menu')}>{t('Remove PDF','حذف PDF')}</button></div>}</div>
  </div>
  {busy&&<p role="status">{t('Saving file...','جار حفظ الملف...')}</p>}{error&&<p className="err" role="alert">{error}</p>}{notice&&<p className="restaurant-asset-notice" role="status">{notice}</p>}
 </section>;
}
