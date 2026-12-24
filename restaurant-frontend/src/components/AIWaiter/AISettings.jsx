import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useWebsite } from '../../Website';

const initial = { enabled: 0, allow_ordering: 1, recommend_offers: 1, welcome_message: '', provider_configured: false };

export default function AISettings() {
  const { t } = useWebsite();
  const [settings,setSettings]=useState(null),[error,setError]=useState(''),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;api('/ai/settings').then(data=>{if(active)setSettings(data);}).catch(issue=>{if(active)setError(issue.message);});return()=>{active=false;};},[]);
  const change=(key,value)=>{setSaved(false);setSettings(current=>({...current,[key]:value}));};
  const save=async event=>{
    event.preventDefault();setBusy(true);setError('');setSaved(false);
    try{setSettings(await api('/ai/settings',{method:'POST',body:settings}));setSaved(true);}
    catch(issue){setError(issue.message);}
    finally{setBusy(false);}
  };
  if(!settings)return <section className="panel ai-settings"><h3>{t('AI Waiter','النادل الذكي')}</h3>{error?<p className="err" role="alert">{error}</p>:<p className="muted">{t('Loading AI waiter settings…','جارٍ تحميل إعدادات النادل الذكي…')}</p>}</section>;
  return <form className="panel ai-settings" onSubmit={save}>
    <span className="eyebrow">{t('AI SERVICE','خدمة الذكاء الاصطناعي')}</span>
    <h3>{t('AI Waiter settings','إعدادات النادل الذكي')}</h3>
    <p className="muted">{t("Configure the AI waiter for this customer. Its menu, cart and settings are isolated from other customers.","اضبط النادل الذكي لهذا العميل. تبقى قائمته وسلته وإعداداته معزولة عن العملاء الآخرين.")}</p>
    {!settings.provider_configured&&<p className="ai-provider-warning" role="status">{t('To activate AI: add GEMINI_API_KEY=your-key to the server environment (the project root .env for the bundled PHP service), restart the platform, then enable and save this setting. Never put the key in frontend code.','لتفعيل الذكاء الاصطناعي: أضف GEMINI_API_KEY=your-key إلى بيئة الخادم (ملف .env في جذر المشروع عند استخدام خدمة PHP المضمنة)، ثم أعد تشغيل المنصة وفعّل هذا الخيار واحفظه. لا تضع المفتاح في كود الواجهة.')}</p>}
    <label className="chk settings-toggle"><input type="checkbox" checked={!!Number(settings.enabled)} onChange={event=>change('enabled',event.target.checked?1:0)} />{t('Enable AI waiter on the public menu','تفعيل النادل الذكي في القائمة العامة')}</label>
    <label className="chk settings-toggle"><input type="checkbox" checked={!!Number(settings.recommend_offers)} onChange={event=>change('recommend_offers',event.target.checked?1:0)} />{t('Recommend current offers','اقتراح العروض الحالية')}</label>
    <label className="ai-welcome-field">{t('Welcome message','رسالة الترحيب')}<input maxLength={255} value={settings.welcome_message} onChange={event=>change('welcome_message',event.target.value)} /></label>
    {error&&<p className="err" role="alert">{error}</p>}
    <div className="row"><button className="btn" disabled={busy}>{busy?t('Saving…','جارٍ الحفظ…'):t('Save AI settings','حفظ إعدادات الذكاء الاصطناعي')}</button>{saved&&<span className="saved-toast" role="status">{t('Saved','تم الحفظ')}</span>}</div>
  </form>;
}
