import { useCallback, useEffect, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, img, tokenKey } from './api';

import { useWebsite } from './Website';
import RestaurantAdminShell from './RestaurantAdminShell';
import RestaurantIdentitySettings from './RestaurantIdentitySettings';
import ThemeEditor from './ThemeEditor';
import Integrations from './Integrations';
import AISettings from './components/AIWaiter/AISettings';
import ItemLabelsAdmin from './ItemLabelsAdmin';
import DatabaseBackup from './DatabaseBackup';
import {ItemLabels,ItemPrice,IconPicker,MenuIcon} from './MenuIcons';
import './admin-settings.css';
const blank = { name: '', description: '', price: '', unit: 'piece', category_id: '', is_available: 1, sizes: [], labels: [] };

export default function Admin() {
  const { t } = useWebsite();
  const location = useLocation();
  const navigate=useNavigate();
  const [loadError,setLoadError]=useState('');
  const [headerRefresh,setHeaderRefresh]=useState(null);
  const registerHeaderRefresh=useCallback(action=>setHeaderRefresh(()=>action),[]);
  const [auth, setAuth] = useState(!!localStorage.getItem(tokenKey)), [tab, setTab] = useState(() => { const requested = new URLSearchParams(location.search).get('tab') || new URLSearchParams(location.hash.split('?')[1] || '').get('tab'); return ['items','labels','cats','offers','tables','orders','audits','qr','integrations'].includes(requested) ? requested : 'items'; }), [d, setD] = useState(null);
  const load = useCallback(() => api('/admin').then(data=>{setD(data);setLoadError('');}).catch((e) => {
    setLoadError(e.message);
    if (e.message === 'Unauthorized') { localStorage.removeItem(tokenKey); setAuth(false); }
  }), []);
  useEffect(() => { if (auth) load(); }, [auth, load]);
  useEffect(() => {
    const requested=new URLSearchParams(location.search).get('tab');
    if (['items','labels','cats','offers','tables','orders','audits','qr','integrations'].includes(requested)) setTab(requested);
  }, [location.search]);

  if (!auth) return <Login onOk={() => setAuth(true)} />;
  if (!d) return <div className="ra-loading"><p role={loadError?"alert":undefined}>{loadError||t("Loading your workspace…","جارٍ تحميل مساحة العمل…")}</p>{loadError&&<button className="btn" onClick={load}>{t("Try again","حاول مجدداً")}</button>}</div>;
  const out = () => { localStorage.removeItem(tokenKey); setAuth(false); };

  return (
    <RestaurantAdminShell d={d} tab={tab} onLogout={out} headerRefresh={['audits','orders'].includes(tab)?headerRefresh:null} headerRefreshLabel={tab==='orders'?t("Refresh orders","تحديث الطلبات"):t("Refresh audits","تحديث السجل")} onTab={key=>{setTab(key);navigate("/admin?tab="+key,{replace:true});}}>
      {tab === 'labels' && <ItemLabelsAdmin d={d} reload={load} />}
      {tab === 'items' && <Items d={d} reload={load} />}
      {tab === 'cats' && <Cats d={d} reload={load} />}
      {tab === 'offers' && <Offers d={d} reload={load} />}
      {tab === 'tables' && <Tables d={d} reload={load} />}
      {tab === 'orders' && <Orders currency={d.settings.currency || '$'} onHeaderRefresh={registerHeaderRefresh} />}
      {tab === 'audits' && <Audits currency={d.settings.currency || '$'} onHeaderRefresh={registerHeaderRefresh} />}
      {tab === 'integrations' && <Integrations d={d} reload={load} />}
      {tab === 'qr' && <QR d={d} reload={load} />}
    </RestaurantAdminShell>
  );
}

function Login({onOk}) {
 const {t,settings,lang,setLang}=useWebsite();
 const [pw,setPw]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 const go=async e=>{e.preventDefault();setErr('');setBusy(true);try{const r=await api('/login',{method:'POST',body:{password:pw}});localStorage.setItem(tokenKey,r.token);onOk();}catch(e){setErr(e.message);}finally{setBusy(false);}};
 return <div className="ra-login-page" dir={lang==='ar'?'rtl':'ltr'}><form className="ra-login-card" onSubmit={go}><span className="ra-login-mark"><MenuIcon name="plate"/></span><span className="ra-eyebrow">{t("CUSTOMER WORKSPACE","مساحة إدارة العميل")}</span><h1>{t('Welcome back.','أهلاً بعودتك.')}</h1><p>{t('Sign in to manage ','سجّل الدخول لإدارة ')}<b>{settings.name||t("your customer",'مطعمك')}</b>.</p><label>{t('Admin password','كلمة مرور الإدارة')}<input type="password" required autoComplete="current-password" value={pw} onChange={e=>setPw(e.target.value)} placeholder={t('Enter your password','أدخل كلمة المرور')} autoFocus/></label>{err&&<p className="err" role="alert">{err}</p>}<button className="btn" disabled={busy}>{busy?t('Signing in…','جارٍ الدخول…'):t('Log in','دخول')}</button><p className="ra-forgot">{t("Need access? Contact your platform administrator.","تحتاج إلى الدخول؟ تواصل مع مسؤول المنصة.")}</p><div className="ra-login-footer"><Link to="/menu">{t('Back to menu','العودة إلى القائمة')} ↗</Link><button type="button" onClick={()=>setLang(lang==='ar'?'en':'ar')}>{t('العربية','English')}</button></div></form></div>;
}

function Items({ d, reload }) {
  const { t } = useWebsite();
  const [f, setF] = useState(null), [file, setFile] = useState(null), [err, setErr] = useState(''), [search, setSearch] = useState(''), [importOpen, setImportOpen] = useState(false);
  const cur = d.settings.currency || '$';
  const all = d.categories.flatMap((c) => c.items.map((i) => ({ ...i, cat: c.name })));
  const shown = all.filter((i) => `${i.name} ${i.description || ''} ${i.cat}`.toLowerCase().includes(search.trim().toLowerCase()));
  const save = async (e) => {
    e.preventDefault(); setErr('');
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => !['image', 'id', 'cat', 'sizes', 'labels', 'label_ids'].includes(k) && fd.append(k, v ?? ''));
    fd.append('sizes', JSON.stringify(f.sizes || []));
    fd.append('label_ids', JSON.stringify((f.labels||[]).map(l=>Number(l.id))));
    if (file) fd.append('image', file);
    try { await api('/items' + (f.id ? '/' + f.id : ''), { method: 'POST', form: fd }); setF(null); setFile(null); reload(); }
    catch (x) { setErr(x.message); }
  };
  const del = async (i) => { if (confirm(`Delete "${i.name}"?`)) { await api('/items/' + i.id, { method: 'DELETE' }); reload(); } };
  const upd = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? +e.target.checked : e.target.value });

  return (
    <section>
      <div className="item-toolbar"><label className="item-search"><span className="search-icon">⌕</span><input type="search" placeholder={t("Search items or categories","ابحث عن صنف أو فئة")} value={search} onChange={(e) => setSearch(e.target.value)} /></label><button className="btn import-items-btn" onClick={() => setImportOpen(true)}>{t("Import CSV","استيراد CSV")}</button><button className="btn add-item-btn" disabled={!d.categories.length}
        onClick={() => { setF({ ...blank, category_id: d.categories[0].id }); setFile(null); setErr(''); }}>{t("+ Add item","+ إضافة صنف")}</button></div>
      {!d.categories.length && <p className="muted">{t("Create a category first.","أضف فئة أولاً.")}</p>}
      <div className="grid">
        {shown.map((i) => (
          <article className={'card' + (i.is_available ? '' : ' off')} key={i.id}>
            {i.image && <img src={img(i.image)} alt="" />}
            <div className="body">
              <h3>{i.name}</h3><ItemLabels labels={i.labels}/><p className="muted">{i.cat}{i.is_available ? '' : ' · hidden'}</p>
              <ItemPrice price={i.price} currency={cur} unit={i.unit} from={!!i.sizes?.length}/>{!!i.sizes?.length && <div className="product-size-tags">{i.sizes.map(size=><span key={size.id}><MenuIcon name={size.icon}/>{size.name} · {Number(size.price).toFixed(2)} {cur}</span>)}</div>}
              <div className="row"><button className="link" onClick={() => { setF({...i,sizes:(i.sizes||[]).map(size=>({...size}))}); setFile(null); }}>{t("Edit","تعديل")}</button><button className="link danger" onClick={() => del(i)}>{t("Delete","حذف")}</button></div>
            </div>
          </article>
        ))}
      </div>
      {!!search && !shown.length && <div className="empty-state"><strong>{t("No matching items","لا توجد أصناف مطابقة")}</strong><span>{t("Try another item or category name.","جرّب اسماً آخر للصنف أو الفئة.")}</span></div>}
      {f && (
        <div className="sheet" onClick={() => setF(null)}>
          <form className="panel" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <h2>{f.id ? t("Edit item","تعديل الصنف") : t("New item","صنف جديد")}</h2>
            <select value={f.category_id} onChange={upd('category_id')}>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <input placeholder={t("Name","الاسم")} value={f.name} onChange={upd('name')} required />
            <textarea placeholder={t("Description","الوصف")} value={f.description || ''} onChange={upd('description')} />
            <div className="two">
              <input type="number" step="0.01" min="0" aria-label={t('Base price','السعر الأساسي')} placeholder={f.sizes?.length?t('Uses size prices','يستخدم أسعار الأحجام'):'Base price (' + cur + ')'} value={f.price} onChange={upd('price')} required={!f.sizes?.length} disabled={!!f.sizes?.length} />
              <label>{t("Price unit","وحدة السعر")}<input aria-label="Price unit" list="price-units" maxLength={30} placeholder="piece, kg, cup…" value={f.unit} onChange={upd('unit')} /><datalist id="price-units">{["piece","kg","g","cup","glass","bottle","plate","portion"].map(unit=><option key={unit} value={unit}/>)}</datalist></label>
            </div>
            <fieldset className="icon-picker"><legend>{t("Item labels","علامات الصنف")}</legend><div className="label-options">{(d.labels||[]).map(label=><label key={label.id}><input type="checkbox" checked={(f.labels||[]).some(l=>Number(l.id)===Number(label.id))} onChange={e=>setF({...f,labels:e.target.checked?[...(f.labels||[]),label]:(f.labels||[]).filter(l=>Number(l.id)!==Number(label.id))})}/><MenuIcon name={label.icon}/>{label.name}</label>)}</div><small>{t("Manage this list in Item labels & icons.","يمكن إدارة هذه القائمة في علامات الأصناف والأيقونات.")}</small></fieldset><fieldset className="product-size-editor"><legend>{t('Sizes & prices','الأحجام والأسعار')}</legend><p className="muted">{t('Add one row for each size. Guests choose a size before adding this product to their order. Leave empty for a single price.','أضف صفاً لكل حجم. يختار الزبون الحجم قبل إضافة الصنف إلى الطلب. اتركه فارغاً لسعر واحد.')}</p>{(f.sizes||[]).map((size,index)=><div className="size-editor-block" key={size.id||'new-'+index}><IconPicker value={size.icon||"circle"} label={t("Size icon","أيقونة الحجم")} onChange={icon=>setF({...f,sizes:f.sizes.map((row,n)=>n===index?{...row,icon}:row)})}/><div className="product-size-row"><label>{t('Size name','اسم الحجم')}<input required maxLength={80} placeholder={t('Small, Medium, Large…','صغير، وسط، كبير…')} value={size.name} onChange={e=>setF({...f,sizes:f.sizes.map((row,n)=>n===index?{...row,name:e.target.value}:row)})} /></label><label>{t('Price','السعر')} ({cur})<input required type="number" min="0" max="99999999.99" step="0.01" value={size.price} onChange={e=>setF({...f,sizes:f.sizes.map((row,n)=>n===index?{...row,price:e.target.value}:row)})} /></label><button className="size-remove" type="button" aria-label={t('Remove size '+(index+1),'حذف الحجم '+(index+1))} onClick={()=>setF({...f,sizes:f.sizes.filter((_,n)=>n!==index)})}>×</button></div></div>)}<button className="btn secondary-btn" type="button" disabled={(f.sizes||[]).length>=30} onClick={()=>setF({...f,sizes:[...(f.sizes||[]),{name:'',price:'',icon:'circle'}]})}>{t('+ Add size row','+ إضافة حجم')}</button></fieldset>
            <label className="file">Photo <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0])} /></label>
            {(file || f.image) && <img className="prev" src={file ? URL.createObjectURL(file) : img(f.image)} alt="" />}
            <label className="chk"><input type="checkbox" checked={!!+f.is_available} onChange={upd('is_available')} /> Available on the public menu</label>
            {err && <p className="err">{err}</p>}
            <button className="btn">{t("Save item","حفظ الصنف")}</button>
          </form>
        </div>
      )}
      {importOpen && <ItemImport d={d} onClose={() => setImportOpen(false)} onDone={reload} />}
    </section>
  );
}

function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); if (row.some((v) => v.trim())) rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  row.push(cell); if (row.some((v) => v.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('CSV needs a header row and at least one item.');
  const headers = rows[0].map((h) => h.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[_-]+/g, ' '));
  const column = (...names) => headers.findIndex((h) => names.includes(h));
  const nameCol = column('name', 'item', 'item name', 'product', 'product name');
  const priceCol = column('price', 'unit price');
  if (nameCol < 0 || priceCol < 0) throw new Error('CSV must include Name and Price columns. Download the template for the full format.');
  const col = { name: nameCol, price: priceCol, category: column('category', 'category name'), description: column('description', 'details'), unit: column('unit'), available: column('is available', 'available'), photo: column('photo', 'image', 'photo filename', 'image filename') };
  return rows.slice(1).map((cells, i) => Object.fromEntries(Object.entries(col).map(([k, n]) => [k, n < 0 ? '' : (cells[n] || '').trim()]).concat([['_row', i + 2]]))).filter((r) => r.name || r.price || r.category);
}

function ItemImport({ d, onClose, onDone }) {
  const { t } = useWebsite();
  const [csv, setCsv] = useState(null), [photos, setPhotos] = useState([]), [rows, setRows] = useState([]), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [report, setReport] = useState(null);
  const photoMap = new Map(photos.map((p) => [p.name.toLowerCase(), p]));
  const loadCsv = async (file) => {
    setCsv(file || null); setRows([]); setReport(null); setErr('');
    if (!file) return;
    try { setRows(parseCsv(await file.text())); } catch (e) { setErr(e.message); }
  };
  const template = () => {
    const blob = new Blob(['name,category,description,price,unit,is_available,photo\n"Classic Burger","Burgers","Beef, lettuce and tomato",12.50,piece,1,classic-burger.jpg\n'], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'menu-items-template.csv'; a.click(); URL.revokeObjectURL(a.href);
  };
  const runImport = async () => {
    setErr(''); setReport(null);
    if (!rows.length) { setErr('Choose a valid CSV file first.'); return; }
    if (!d.categories.length) { setErr('Create at least one category before importing items.'); return; }
    setBusy(true); const results = [];
    try {
      const prepared = rows.map((r) => {
        const categoryName = r.category.trim().toLowerCase();
        const category = categoryName ? d.categories.find((c) => c.name.trim().toLowerCase() === categoryName || String(c.id) === categoryName) : d.categories[0];
        const picName = r.photo.split(/[\\/]/).pop().trim().toLowerCase();
        return { source: r, category, photo: picName ? photoMap.get(picName) : null, missingPhoto: !!picName && !photoMap.has(picName) };
      });
      for (let offset = 0; offset < prepared.length; offset += 15) {
        const batch = prepared.slice(offset, offset + 15), accepted = [], batchResults = [];
        batch.forEach((entry) => {
          if (!entry.source.name) batchResults.push({ row: entry.source._row, ok: false, error: 'Name is required' });
          else if (!entry.category) batchResults.push({ row: entry.source._row, ok: false, error: `Category not found: ${entry.source.category || '(blank)'}` });
          else if (entry.missingPhoto) batchResults.push({ row: entry.source._row, ok: false, error: `Photo file not selected: ${entry.source.photo}` });
          else if (!Number.isFinite(Number(entry.source.price)) || Number(entry.source.price) < 0) batchResults.push({ row: entry.source._row, ok: false, error: 'Price must be zero or greater' });
          else accepted.push(entry);
        });
        if (accepted.length) {
          const fd = new FormData();
          fd.append('items', JSON.stringify(accepted.map(({ source: r, category }) => ({ _row: r._row, name: r.name, category_id: category.id, description: r.description, price: r.price, unit: r.unit || 'piece', is_available: /^(0|false|no|hidden)$/i.test(r.available) ? 0 : 1 }))));
          accepted.forEach((entry, i) => { if (entry.photo) fd.append('photo_' + i, entry.photo); });
          try { const result = await api('/items/import', { method: 'POST', form: fd }); batchResults.push(...result.results); }
          catch (e) { accepted.forEach((entry) => batchResults.push({ row: entry.source._row, ok: false, error: e.message })); }
        }
        results.push(...batchResults);
      }
      const imported = results.filter((r) => r.ok).length;
      setReport({ imported, failed: results.length - imported, results });
      if (imported) onDone();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return <div className="sheet" onClick={onClose}><section className="panel import-panel" onClick={(e) => e.stopPropagation()}>
    <header className="order-panel-heading"><div><span className="eyebrow">BULK MENU SETUP</span><h2>Import items</h2></div><button className="link" onClick={onClose}>{t("Close","إغلاق")}</button></header>
    <p className="muted import-intro">Import a CSV exported from another menu or POS system. Match the category by name and add an optional photo filename to each row.</p>
    <button type="button" className="link template-link" onClick={template}>{t("Download CSV template","تنزيل قالب CSV")}</button>
    <label className="import-file">Items CSV<input type="file" accept=".csv,text/csv" onChange={(e) => loadCsv(e.target.files?.[0])} /></label>
    <label className="import-file">Item photos (select multiple)<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setPhotos(Array.from(e.target.files || []))} /><small>Each CSV Photo value must match a selected image filename.</small></label>
    {rows.length > 0 && <><div className="import-preview-title"><b>{rows.length} rows found</b><span>Preview</span></div><div className="import-preview"><table><thead><tr><th>Row</th><th>Name</th><th>Category</th><th>Price</th><th>Photo</th></tr></thead><tbody>{rows.slice(0, 6).map((r) => <tr key={r._row}><td>{r._row}</td><td>{r.name}</td><td>{r.category || d.categories[0]?.name}</td><td>{r.price}</td><td>{r.photo || '—'}</td></tr>)}</tbody></table>{rows.length > 6 && <p className="muted">And {rows.length - 6} more…</p>}</div></>}
    {err && <p className="err">{err}</p>}
    {report && <div className={'import-report' + (report.failed ? ' has-errors' : '')}><b>{report.imported} imported · {report.failed} failed</b>{report.failed > 0 && <ul>{report.results.filter((r) => !r.ok).slice(0, 12).map((r, i) => <li key={i}>Row {r.row}: {r.error}</li>)}</ul>}</div>}
    <button className="btn import-submit" disabled={busy || !rows.length} onClick={runImport}>{busy ? 'Importing…' : 'Import items to menu'}</button>
  </section></div>;
}

function Cats({ d, reload }) {
  const { t, settings } = useWebsite();
  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');
  const add = async (e) => {
    e.preventDefault(); setErr('');
    if (!name.trim()) return;
    try {
      const result = await api('/categories', { method: 'POST', body: { name: name.trim(), sort_order: d.categories.length } });
      await api('/settings', { method: 'POST', body: { ['cat_' + result.id + '_name_ar']: nameAr.trim() } });
      setName(''); setNameAr(''); reload(); window.dispatchEvent(new Event('restaurant-settings'));
    } catch (error) { setErr(error.message); }
  };
  const startEdit = (c) => setEdit({ id: c.id, name: c.name, name_ar: settings['cat_' + c.id + '_name_ar'] || '', sort_order: c.sort_order });
  const saveEdit = async (e) => {
    e.preventDefault(); setErr('');
    try {
      await api('/categories/' + edit.id, { method: 'POST', body: { name: edit.name.trim(), sort_order: edit.sort_order } });
      await api('/settings', { method: 'POST', body: { ['cat_' + edit.id + '_name_ar']: edit.name_ar.trim() } });
      setEdit(null); reload(); window.dispatchEvent(new Event('restaurant-settings'));
    } catch (error) { setErr(error.message); }
  };
  const del = async (c) => { if (confirm(`Delete "${c.name}" and its ${c.items.length} items?`)) { await api('/categories/' + c.id, { method: 'DELETE' }); reload(); } };
  return (
    <section>
      <form className="category-admin-form" onSubmit={add}>
        <div className="category-name-fields">
          <label>{t('Category name (English)','اسم الفئة بالإنجليزية')}<input placeholder={t('e.g. Drinks','مثلاً: المشروبات')} value={name} onChange={(e) => setName(e.target.value)} required /></label>
          <label>{t('Category name (Arabic)','اسم الفئة بالعربية')}<input dir="rtl" placeholder="مثلاً: المشروبات" value={nameAr} onChange={(e) => setNameAr(e.target.value)} /></label>
        </div>
        <button className="btn">{t("Add category","إضافة فئة")}</button>
      </form>
      {err && <p className="err">{err}</p>}
      {d.categories.map((c) => (
        edit?.id === c.id ? (
          <form className="category-edit-row" key={c.id} onSubmit={saveEdit}>
            <label>{t('English','الإنجليزية')}<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required /></label>
            <label>{t('Arabic','العربية')}<input dir="rtl" value={edit.name_ar} onChange={(e) => setEdit({ ...edit, name_ar: e.target.value })} /></label>
            <div><button className="btn" type="submit">{t('Save','حفظ')}</button><button className="link" type="button" onClick={() => setEdit(null)}>{t('Cancel','إلغاء')}</button></div>
          </form>
        ) : (
          <div className="line" key={c.id}><span><b>{c.name}</b> <small className="muted">{c.items.length} items</small></span>
            <span><button className="link" onClick={() => startEdit(c)}>{t("Edit","تعديل")}</button><button className="link danger" onClick={() => del(c)}>{t("Delete","حذف")}</button></span></div>
        )
      ))}
    </section>
  );
}

const blankOffer = { title: '', description: '', image: '', starts_at: '', ends_at: '', is_active: 1, sort_order: 0 };
function Offers({ d, reload }) {
  const { t } = useWebsite();
  const [f, setF] = useState(null), [file, setFile] = useState(null), [err, setErr] = useState('');
  const offers = d.offers || [];
  const save = async (e) => {
    e.preventDefault(); setErr('');
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => !['image', 'id', 'created_at'].includes(k) && fd.append(k, v ?? ''));
    if (file) fd.append('image', file);
    try { await api('/offers' + (f.id ? '/' + f.id : ''), { method: 'POST', form: fd }); setF(null); setFile(null); reload(); }
    catch (x) { setErr(x.message); }
  };
  const del = async (o) => { if (confirm(`Delete offer "${o.title}"?`)) { try { await api('/offers/' + o.id, { method: 'DELETE' }); reload(); } catch (x) { setErr(x.message); } } };
  const toggle = async (o) => {
    const fd = new FormData();
    Object.entries({ ...o, is_active: o.is_active ? 0 : 1 }).forEach(([k, v]) => !['image', 'id', 'created_at'].includes(k) && fd.append(k, v ?? ''));
    try { await api('/offers/' + o.id, { method: 'POST', form: fd }); reload(); } catch (x) { setErr(x.message); }
  };
  const dateValue = (v) => v ? String(v).replace(' ', 'T').slice(0, 16) : '';
  const displayDate = (v) => v ? new Date(String(v).replace(' ', 'T')).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return <section className="offers-admin">
    <div className="admin-section-heading"><div><span className="eyebrow">{t("PROMOTIONS","العروض الترويجية")}</span><h2>{t("Offer management","إدارة العروض")}</h2><p className="muted">{t("Create time-limited specials for the top of your menu.","أنشئ عروضاً محددة الوقت لعرضها أعلى القائمة.")}</p></div><button className="btn" onClick={() => { setF({ ...blankOffer, sort_order: offers.length }); setFile(null); setErr(''); }}>{t("+ New offer","+ عرض جديد")}</button></div>
    {err && <p className="err form-error">{err}</p>}
    {!offers.length && <div className="empty-state"><strong>{t("No offers yet","لا توجد عروض")}</strong><span>{t("Your published offers will appear in the public menu carousel.","ستظهر العروض المنشورة في أعلى القائمة.")}</span></div>}
    <div className="offers-admin-grid">{offers.map((o) => <article className={'offer-admin-card' + (!o.is_active ? ' disabled' : '')} key={o.id}>
      {o.image ? <img src={img(o.image)} alt="" /> : <div className="offer-image-placeholder">SPECIAL<br/>FOR YOU</div>}
      <div className="offer-admin-body"><div className="offer-admin-top"><span className={'status-pill' + (!o.is_active ? ' inactive' : '')}>{o.is_active ? 'Published' : 'Hidden'}</span><span className="muted offer-date-summary">{o.starts_at || o.ends_at ? `${o.starts_at ? displayDate(o.starts_at) : 'Any date'} → ${o.ends_at ? displayDate(o.ends_at) : 'No end'}` : 'No date limits'}</span></div><h3>{o.title}</h3><p className="muted">{o.description || 'No description added.'}</p><div className="offer-admin-actions"><button className="link" onClick={() => { setF({ ...o, starts_at: dateValue(o.starts_at), ends_at: dateValue(o.ends_at) }); setFile(null); setErr(''); }}>{t("Edit","تعديل")}</button><button className="link" onClick={() => toggle(o)}>{o.is_active ? 'Hide' : 'Publish'}</button><button className="link danger" onClick={() => del(o)}>{t("Delete","حذف")}</button></div></div>
    </article>)}</div>
    {f && <div className="sheet" onClick={() => setF(null)}><form className="panel" onClick={(e) => e.stopPropagation()} onSubmit={save}>
      <h2>{f.id ? t("Edit offer","تعديل العرض") : t("New offer","عرض جديد")}</h2>
      <input placeholder={t("Offer title (e.g. Weekend Special)","عنوان العرض")} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required />
      <textarea placeholder={t("Describe the offer","وصف العرض")} value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <label className="file">Offer image <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0] || null)} /></label>
      {(file || f.image) && <img className="prev" src={file ? URL.createObjectURL(file) : img(f.image)} alt="Offer preview" />}
      <div className="two offer-dates"><label className="date-field">Starts <input type="datetime-local" value={f.starts_at || ''} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></label><label className="date-field">Ends <input type="datetime-local" value={f.ends_at || ''} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></label></div>
      <label className="chk"><input type="checkbox" checked={!!+f.is_active} onChange={(e) => setF({ ...f, is_active: +e.target.checked })} /> Publish this offer</label>
      {err && <p className="err">{err}</p>}<button className="btn">{t("Save offer","حفظ العرض")}</button>
    </form></div>}
  </section>;
}

export function Tables({ d, reload }) {
  const { t } = useWebsite();
  const [name, setName] = useState(''), [err, setErr] = useState('');
  const tables = (d.tables || []).filter((t) => t.is_active);
  const save = async (e) => { e.preventDefault(); setErr(''); try { await api('/tables', { method: 'POST', body: { name } }); setName(''); reload(); } catch (x) { setErr(x.message); } };
  const remove = async (t) => { if (confirm(`Deactivate Table ${t.id} · ${t.name}? Existing orders will keep their table details.`)) { try { await api('/tables/' + t.id, { method: 'DELETE' }); reload(); } catch (x) { setErr(x.message); } } };
  const download = (id, name) => { const el = document.getElementById('table-qr-' + id); if (!el) return; const a = document.createElement('a'); a.href = el.toDataURL('image/png'); a.download = `table-${id}-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`; a.click(); };
  return <section className="table-management">
    
    <form className="inline table-add" onSubmit={save}><input placeholder={t("Table name (e.g. Patio 1)","اسم الطاولة (مثلاً: الشرفة 1)")} value={name} onChange={(e) => setName(e.target.value)} required /><button className="btn">{t("+ Add table","+ إضافة طاولة")}</button></form>
    {err && <p className="err form-error">{err}</p>}
    {!tables.length && <div className="empty-state"><strong>{t("No tables yet","لا توجد طاولات")}</strong><span>{t("Add a table to create its menu QR code.","أضف طاولة لإنشاء رمز الطلب الخاص بها.")}</span></div>}
    <div className="table-grid">{tables.map((table) => {
      const url = `${location.origin}${location.pathname}#/menu?table=${table.id}`;
      return <article className="table-card" key={table.id}><div className="table-number">{t('Table','طاولة')} <b>{table.id}</b></div><div className="table-qr"><QRCodeCanvas id={'table-qr-' + table.id} value={url} size={176} marginSize={2} /></div><h3>{table.name}</h3><p className="muted">{t('Scan to order from Table','امسح الرمز للطلب من الطاولة')} {table.id}</p><button className="btn" onClick={() => download(table.id, table.name)}>{t("Download table QR","تنزيل رمز الطاولة")}</button><button className="link danger" onClick={() => remove(table)}>{t("Deactivate table","تعطيل الطاولة")}</button></article>;
    })}</div>
  </section>;
}

const orderStates = ['new', 'accepted', 'preparing', 'ready', 'served', 'delivered', 'cancelled'];
const stateLabel = { new: 'New', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready for waiter', served: 'Served', delivered: 'Delivered', cancelled: 'Cancelled' };
function Orders({ currency, onHeaderRefresh }) {
  const { t } = useWebsite();
  const [orders, setOrders] = useState([]), [err, setErr] = useState(''), [loading, setLoading] = useState(true), [filter, setFilter] = useState('active');
  const load = useCallback(() => api('/orders').then((r) => { setOrders(r.orders || []); setErr(''); }).catch((e) => setErr(e.message)).finally(() => setLoading(false)), []);
  useEffect(() => { load(); const timer = setInterval(load, 15000); return () => clearInterval(timer); }, [load]);
  useEffect(() => { onHeaderRefresh(load); return () => onHeaderRefresh(null); }, [load, onHeaderRefresh]);
  const change = async (id, status) => { try { await api('/orders/' + id, { method: 'POST', body: { status } }); load(); } catch (e) { setErr(e.message); } };
  const shown = orders.filter((o) => (filter === 'active' ? !['delivered', 'served', 'cancelled'].includes(o.status) : o.status === filter));
  return <section className="orders-management">
    <div className="order-toolbar"><div className="order-filters">{[['active','Active'],['new','New'],['ready','Ready for waiter'],['delivered','Delivered'],['served','Served']].map(([k,v]) => <button className={filter === k ? 'on' : ''} key={k} onClick={() => setFilter(k)}>{t(v, ({active:'النشطة',new:'الجديدة',ready:'الجاهزة',delivered:'تم التسليم',served:'تم التقديم',all:'كل الطلبات'})[k])}</button>)}</div>
    </div>
    {err && <p className="err form-error">{err}</p>}{loading && <p className="muted">Loading orders…</p>}
    {!loading && !shown.length && <div className="empty-state"><strong>No {filter === 'active' ? 'active ' : ''}orders</strong><span>Orders placed from the menu will show here.</span></div>}
    <div className="order-list">{shown.map((o) => <article className="order-card" key={o.id}>
      <header className="order-card-head"><div><span className="eyebrow">ORDER #{o.id}</span><h3>{o.table_name ? `Table ${o.table_id} · ${o.table_name}` : o.order_type === 'table' ? <span className="unassigned-table" title="No table assigned" aria-label="No table assigned"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16M6 9l1 10m11-10-1 10M4 19h16M8 5h8"/><path className="table-slash" d="M4 4l16 16"/></svg></span> : o.order_type === 'delivery' ? t('Delivery','توصيل') : t('Takeaway','سفري')}</h3></div><div className="order-status-actions"><span className={'order-status status-' + o.status}>{t(stateLabel[o.status] || o.status, ({new:'جديد',accepted:'مقبول',preparing:'قيد التحضير',ready:'جاهز',served:'تم التقديم',delivered:'تم التسليم',cancelled:'ملغي'})[o.status] || o.status)}</span>{o.status === 'ready' && <button className="order-status-action" type="button" aria-label={o.order_type === 'table' ? t('Mark served','تم التقديم') : t('Mark delivered','تم التسليم')} title={o.order_type === 'table' ? t('Mark served','تم التقديم') : t('Mark delivered','تم التسليم')} onClick={() => change(o.id, o.order_type === 'table' ? 'served' : 'delivered')}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></svg></button>}</div></header>
      <div className="order-meta"><b>{o.customer_name}</b>{o.customer_phone && <a href={`tel:${o.customer_phone}`}>{o.customer_phone}</a>}<time>{new Date(String(o.created_at).replace(' ', 'T')).toLocaleString()}</time></div>
      {o.address && <p className="muted"><b>{t("Address:","العنوان:")}</b> {o.address}</p>}{o.note && <p className="muted order-note-details"><b>{t("Note:","ملاحظة:")}</b> {o.note}</p>}
      <div className="order-lines">{o.items.map((i, n) => <div className="order-line" key={n}><span>{i.quantity} × {i.name}</span><b>{i.line_total.toFixed(2)} {currency}</b></div>)}</div>
      <footer className="order-card-foot"><strong>Total {o.total.toFixed(2)} {currency}</strong><StatusSelect value={o.status} onChange={(status) => change(o.id, status)} /></footer>
    </article>)}</div>
  </section>;
}

function Audits({ currency, onHeaderRefresh }) {
  const { t } = useWebsite();
  const [audits,setAudits]=useState([]),[search,setSearch]=useState(''),[loading,setLoading]=useState(true),[err,setErr]=useState('');
  const load=useCallback(()=>api('/audits').then(r=>{setAudits(r.audits||[]);setErr('');}).catch(e=>setErr(e.message)).finally(()=>setLoading(false)),[]);
  useEffect(()=>{load();const timer=setInterval(load,15000);return()=>clearInterval(timer);},[load]);
  useEffect(()=>{onHeaderRefresh(load);return()=>onHeaderRefresh(null);},[load,onHeaderRefresh]);
  const shown=audits.filter(a=>[a.order_id,a.customer_name,a.customer_phone,a.order_type,a.status,a.action,a.table_id,a.snapshot?.items?.map(i=>i.name).join(' ')].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="audits-management">
    <div className="audit-toolbar"><label className="audit-search">{t("Search audits","البحث في السجل")}<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("Order, customer, phone or item","رقم الطلب أو العميل أو الهاتف أو الصنف")} /></label></div>
    {err&&<p className="err form-error">{err}</p>}{loading&&<p className="muted">{t("Loading audits…","جارٍ تحميل السجل…")}</p>}
    {!loading&&!shown.length&&<div className="empty-state"><strong>{t("No audit records","لا توجد سجلات تدقيق")}</strong><span>{t("New orders and status changes will appear here.","ستظهر الطلبات الجديدة وتغييرات الحالة هنا.")}</span></div>}
    <div className="audit-list">{shown.map(a=><article className="audit-card" key={a.id}>
      <header><div><span className="eyebrow">{t("ORDER","طلب")} #{a.order_id}</span><h3>{a.customer_name||t("Guest","ضيف")}</h3></div><span className={'order-status status-'+a.status}>{t(a.status,a.status)}</span></header>
      <div className="audit-meta">
        <span>{t("Phone","الهاتف")}<b>{a.customer_phone?<a href={`tel:${a.customer_phone}`}>{a.customer_phone}</a>:t("Not provided","غير متوفر")}</b></span>
        <span>{t("Type","النوع")}<b>{t(a.order_type,({table:'داخل المطعم',pickup:'سفري',delivery:'توصيل'})[a.order_type]||a.order_type)}</b></span>
        <span>{t("Action","الإجراء")}<b>{t(a.action,({created:'تم الإنشاء',items_added:'أضيفت أصناف',status_changed:'تغيرت الحالة'})[a.action]||a.action)}</b></span>
        <span>{t("Time","الوقت")}<b>{new Date(String(a.created_at).replace(' ','T')).toLocaleString()}</b></span>
      </div>
      <div className="audit-items">{(a.snapshot?.items||[]).map((i,n)=><div key={n}><span>{i.quantity} × {i.name}</span><b>{Number(i.line_total).toFixed(2)} {currency}</b></div>)}</div>
      <footer><strong>{t("Audit total","مجموع السجل")} {Number(a.total).toFixed(2)} {currency}</strong>{a.table_id&&<span>{t("Table","طاولة")} #{a.table_id}</span>}</footer>
    </article>)}</div>
  </section>;
}

function StatusSelect({ value, onChange }) {
  const { t } = useWebsite();
  const [open, setOpen] = useState(false);
  return <div className="status-select-wrap"><span className="status-select-label">{t("Status","الحالة")}</span><div className="status-select">
    <button className="status-select-trigger" type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}><span>{t(stateLabel[value] || value, ({new:'جديد',accepted:'مقبول',preparing:'قيد التحضير',ready:'جاهز',served:'تم التقديم',delivered:'تم التسليم',cancelled:'ملغي'})[value] || value)}</span><span className="status-select-caret">⌄</span></button>
    {open && <><button type="button" className="status-select-dismiss" aria-label="Close status menu" onClick={() => setOpen(false)} /><div className="status-select-options" role="listbox" aria-label="Order status">{orderStates.map((s) => <button type="button" role="option" aria-selected={value === s} className={value === s ? 'selected' : ''} key={s} onClick={() => { onChange(s); setOpen(false); }}>{t(stateLabel[s], ({new:'جديد',accepted:'مقبول',preparing:'قيد التحضير',ready:'جاهز',served:'تم التقديم',delivered:'تم التسليم',cancelled:'ملغي'})[s])}{value === s && <span aria-hidden="true">✓</span>}</button>)}</div></>}
  </div></div>;
}

function QR({ d, reload }) {
  const { t } = useWebsite();
  const [s, setS] = useState(d.settings), [ok, setOk] = useState(false), [settingsError, setSettingsError] = useState('');
  useEffect(() => { if (!ok) return undefined; const timer = setTimeout(() => setOk(false), 2500); return () => clearTimeout(timer); }, [ok]);
  const base = location.origin + location.pathname + '#/menu';
  const save = async (e) => { e.preventDefault(); setSettingsError(''); try { await api('/settings', { method: 'POST', body: s }); setOk(true); reload(); window.dispatchEvent(new Event('restaurant-settings')); } catch (error) { setSettingsError(error.message); } };
  const dl = (id, name) => { const a = document.createElement('a'); a.href = document.getElementById(id).toDataURL('image/png'); a.download = name + '.png'; a.click(); };
  const Code = ({ id, url, label }) => (
    <div className="qr"><QRCodeCanvas id={id} value={url} size={220} marginSize={2} /><b>{label}</b>
      <button className="link" onClick={() => dl(id, label)}>{t("Download PNG","تنزيل الصورة")}</button></div>
  );
  return (
    <section className="qr-settings-page">
      <form className="panel flat" onSubmit={save}>
        <h2>Settings / الإعدادات</h2>
        <RestaurantIdentitySettings settings={s} onChange={setS} onAssetSaved={(key,value)=>{setS(current=>({...current,[key]:value}));reload();window.dispatchEvent(new Event('restaurant-settings'));}}/>
        <ThemeEditor settings={s} onChange={setS} />
        <h3>Website content / محتوى الموقع</h3>
        <div className="website-settings-grid">{['intro_en','intro_ar','about_en','about_ar','services_en','services_ar','address_en','address_ar','hours_en','hours_ar','contact_phone','contact_email'].map(key => {
          const label = ({intro_en:'English introduction',intro_ar:'المقدمة',about_en:'About us (English)',about_ar:'من نحن',services_en:'What we offer (English)',services_ar:'ماذا نقدم',address_en:'Address (English)',address_ar:'العنوان',hours_en:'Opening hours (English)',hours_ar:'ساعات العمل بالعربية',contact_phone:'Contact phone / الهاتف',contact_email:'Email / البريد الإلكتروني'})[key];
          const isTextarea = !['name','name_ar','contact_phone','contact_email'].includes(key);
          return <label className="website-setting" key={key}>{label}{isTextarea
            ? <textarea dir={key.endsWith('_ar') ? 'rtl' : 'ltr'} maxLength={255} value={s[key] || ''} onChange={e => setS({...s,[key]:e.target.value})} />
            : <input type={key === 'contact_email' ? 'email' : key === 'contact_phone' ? 'tel' : 'text'} dir={key === 'contact_phone' ? 'ltr' : key.endsWith('_ar') ? 'rtl' : undefined} maxLength={255} value={s[key] || ''} onChange={e => setS({...s,[key]:e.target.value})} />}</label>;
        })}</div>

        <div className="website-settings-grid"><label className="website-setting">{t('WhatsApp number with country code','رقم واتساب مع رمز الدولة')}<input type="tel" value={s.whatsapp || ''} onChange={(e) => setS({ ...s, whatsapp: e.target.value })} /></label>
        <label className="website-setting">{t('Currency symbol','رمز العملة')}<input value={s.currency || ''} onChange={(e) => setS({ ...s, currency: e.target.value })} /></label></div>
        <label className="chk settings-toggle"><input type="checkbox" checked={String(s.require_table_qr ?? '1') !== '0'} onChange={(e) => setS({ ...s, require_table_qr: e.target.checked ? '1' : '0' })} />{t('Require a table QR scan for dine-in orders','اشتراط مسح رمز الطاولة لطلبات تناول الطعام في المطعم')}</label>
        <p className="muted settings-help">{t('When unchecked, customers can place dine-in orders without scanning a table QR. Save settings to apply this change.','عند إلغاء التحديد، يمكن للزبائن طلب الطعام داخل المطعم دون مسح رمز الطاولة. احفظ الإعدادات لتطبيق التغيير.')}</p>
        {settingsError && <p className="err" role="alert">{settingsError}</p>}<button className="btn">{t("Save settings","حفظ الإعدادات")}</button>{ok && <p className="saved-toast" role="status">Saved.</p>}
      </form>
      <DatabaseBackup />
      <AISettings />
      <div className="qr-settings-heading"><div><h2>{t("QR codes","رموز الاستجابة السريعة")}</h2><p className="muted">Customers scan a code to open the public menu. Set the production URL before printing.</p></div><Link className="btn" to="/admin?tab=audits">{t("View order audits","عرض سجل الطلبات")}</Link></div>
      <div className="qrs">
        <Code id="q-all" url={base} label="Full menu" />
        {d.categories.map((c) => <Code key={c.id} id={'q' + c.id} url={base + '?cat=' + c.id} label={c.name} />)}
      </div>
    </section>
  );
}
