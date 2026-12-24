import OfferCarousel from './OfferCarousel';
import BrowseMenu from './BrowseMenu';
import {ItemLabels,ItemPrice,MenuIcon} from './MenuIcons';
import OrderConfirmation from './OrderConfirmation';
import { cartLines, validCart, cartKey } from './productSizes';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, img, tenantBase } from './api';
import { sessionCart, writeSession } from './orderSession';
import { useWebsite } from './Website';
import AIWaiter from './components/AIWaiter/AIWaiter';

export default function Menu() {
  const { t, content, lang, settings, menuData: d, savedOrders, setSavedOrders, orderStatusCheckFailed } = useWebsite();
  const localized = (kind, item, field = 'name') => lang === 'ar' ? settings[`${kind}_${item.id}_${field}_ar`] || item[field] : item[field];
  const [sp, setSp] = useSearchParams();
  const [historyOpen, setHistoryOpen] = useState(false), [selectedOrder, setSelectedOrder] = useState(null);
  const [orderNoteDraft, setOrderNoteDraft] = useState(''), [orderNoteError, setOrderNoteError] = useState(''), [orderNoteSent, setOrderNoteSent] = useState(false), [sendingOrderNote, setSendingOrderNote] = useState(false);
  const [orderType, setOrderType] = useState(() => {
    const type = sp.get('table') ? 'table' : sp.get('type');
    return ['table', 'pickup', 'delivery'].includes(type) ? type : '';
  });
  const [guestTakeaway, setGuestTakeaway] = useState(true);
  const [whatsappLink, setWhatsappLink] = useState('');
  const [search, setSearch] = useState('');
  const [address, setAddress] = useState('');
  const [cart, setCart] = useState(sessionCart), [open, setOpen] = useState(false);
  const [sizeItem,setSizeItem] = useState(null), [selectedSize,setSelectedSize] = useState('');
  useEffect(()=>{if(d)setCart(current=>validCart(d.categories.flatMap(c=>c.items),current));},[d]);
  const [categoryFilterOpen, setCategoryFilterOpen] = useState(false);
  const [f, setF] = useState({ name: '', phone: '', email: '', note: '' }), [err, setErr] = useState(''), [success, setSuccess] = useState(''), [sending, setSending] = useState(false), [scanOpen, setScanOpen] = useState(false), [scanError, setScanError] = useState('');
  useEffect(() => { writeSession('restaurant.cart', cart); }, [cart]);
  useEffect(() => {
    if (selectedOrder && !savedOrders.some(order => String(order.id) === String(selectedOrder.id))) {
      setSelectedOrder(null);
      setOrderNoteDraft('');
      setOrderNoteError('');
      setOrderNoteSent(false);
    }
  }, [savedOrders, selectedOrder]);
  const [activeCat, setActiveCat] = useState(() => sp.get('cat') || null), [tableInfo, setTableInfo] = useState(null);
  const videoRef = useRef(null), streamRef = useRef(null);
  const qrTableId = Number(sp.get('table')) || null;
  useEffect(() => {
    if (qrTableId) api('/tables/' + qrTableId).then(setTableInfo).catch(() => setTableInfo(null));
  }, [qrTableId]);
  useEffect(() => {
    if (!scanOpen) return undefined;
    let stopped = false, timer;
    const stopCamera = () => { streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; };
    const run = async () => {
      if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
        setScanError('Camera scanning is not supported by this browser. Open this menu by scanning the QR code with your phone camera.');
        return;
      }
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
        streamRef.current = stream;
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const scan = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length) {
              const raw = codes[0].rawValue;
              let id = null;
              try { const url = new URL(raw); const hashQuery = url.hash.includes('?') ? new URLSearchParams(url.hash.split('?')[1]) : null; id = Number(hashQuery?.get('table') || url.searchParams.get('table')) || null; } catch { /* Not a URL QR. */ }
              if (id) {
                const next = new URLSearchParams(window.location.hash.split('?')[1] || '');
                next.set('table', String(id)); setSp(next); setScanOpen(false); stopCamera(); return;
              }
              setScanError('That QR code does not contain a table. Please scan the QR code attached to your table.');
            }
          } catch { /* Continue scanning while the camera is focused. */ }
          timer = window.setTimeout(scan, 350);
        };
        scan();
      } catch (e) {
        setScanError(e.name === 'NotAllowedError' ? 'Camera access is blocked. Allow camera access in your browser settings, then try again.' : 'Could not start the camera. Check browser camera permissions and try again.');
      }
    };
    run();
    return () => { stopped = true; window.clearTimeout(timer); stopCamera(); };
  }, [scanOpen, setSp]);
  useEffect(() => {
    const checkout = sp.get('checkout') === '1';
    const orders = sp.get('orders') === '1';
    if (!checkout && !orders) return;
    if (checkout) { setOpen(true); setHistoryOpen(false); }
    else { setOpen(false); setSelectedOrder(null); setHistoryOpen(true); }
    const next = new URLSearchParams(sp);
    next.delete('checkout');
    next.delete('orders');
    setSp(next, { replace: true });
  }, [sp, setSp]);
  if (!d) return <p className="center">{t('Loading menu…','جارٍ تحميل القائمة…')}</p>;

  if (['simple','deluxe'].includes(d.settings.menu_plan)) return <BrowseMenu data={d}/>;

  const cur = d.settings.currency || '$', only = sp.get('cat');
  const requireTableQr = orderType === 'table' && String(d.settings.require_table_qr ?? '1') !== '0';
  const tableId = qrTableId || Number(f.table_id) || null;
  const tableName = tableInfo ? String(tableInfo.name || '').trim() : '';
  const tableLabel = tableInfo
    ? `${t('Table','طاولة')} ${tableInfo.id}${tableName && ![`Table ${tableInfo.id}`, `طاولة ${tableInfo.id}`].includes(tableName) ? ` · ${tableName}` : ''}`
    : tableId ? `${t('Table','طاولة')} ${tableId}` : null;
  const cats = d.categories.filter(c => !only || c.id == only).map(c => ({...c, items: c.items.filter(i => `${localized('item', i)} ${localized('item', i, 'description') || ''} ${localized('cat', c)}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))})).filter(c => c.items.length);
  const lines = cartLines(d.categories.flatMap(c=>c.items),cart);
  const lineName = item => localized('item',item)+(item.size_name ? ' ('+item.size_name+')' : '');
  const total = lines.reduce((sum,item)=>sum+item.price*item.quantity,0);
  const count = lines.reduce((sum,item)=>sum+item.quantity,0);
  const itemCount = id => lines.filter(line=>line.id===id).reduce((sum,line)=>sum+line.quantity,0);
  const offers = d.offers || [];
  const set = (id, n) => setCart((c) => { const x = { ...c }; n > 0 ? (x[id] = Math.min(99,n)) : delete x[id]; return x; });

  const addItem = item => { if(item.sizes?.length){setSizeItem(item);setSelectedSize('');}else set(item.id,(cart[item.id]||0)+1); };
  const isGuest = orderType === 'table' || (orderType === 'pickup' && guestTakeaway);
  const canOrder = !!orderType && count > 0 && (isGuest || (f.name.trim() && f.phone.trim())) && (!requireTableQr || !!tableId) && (orderType !== 'delivery' || !!address.trim());
  const placeOrder = async (whatsapp = false) => {
    if (!canOrder || sending) return;
    setErr(''); setSuccess(''); setWhatsappLink(''); setSending(true);
    let waWindow = null;
    try {
      if (whatsapp && d.settings.whatsapp) {
        waWindow = window.open('about:blank', '_blank');
        if (waWindow) waWindow.opener = null;
      }
    } catch { /* The saved-order confirmation also provides a direct WhatsApp link. */ }
    try {
      if(f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) throw new Error(t('Enter a valid receipt email address.','أدخل بريدًا إلكترونيًا صالحًا للإيصال.'));
      const result = await api('/orders', { method: 'POST', body: {
        customer_name: isGuest ? '' : f.name, customer_phone: isGuest ? '' : f.phone, guest: isGuest, order_type: orderType, address: orderType === 'delivery' ? address : null,
        table_id: orderType === 'table' ? tableId : null, note: f.note, customer_email: f.email.trim(),
        items: lines.map(i=>({id:i.id,quantity:i.quantity,...(i.size_id?{size_id:i.size_id}:{})})),
      } });
      const addedItems = lines.map(i => ({ name: lineName(i), size_name:i.size_name, price:i.price, quantity:i.quantity }));
      const currentOrder = {id:result.id,total:result.total,currency:cur,type:orderType,createdAt:new Date().toISOString(),name:isGuest ? t('Guest','ضيف') : f.name,phone:isGuest ? '' : f.phone,address:orderType === 'delivery' ? address : '',table:orderType === 'table' ? tableLabel : '',note:f.note,items:addedItems,statusToken:result.status_token};
      setSavedOrders(previous => {
        const existingIndex = previous.findIndex(order => String(order.id) === String(result.id));
        if (existingIndex < 0) return [currentOrder, ...previous];
        return previous.map((order, index) => index === existingIndex ? {
          ...order, total: result.total, items: [...order.items, ...addedItems], note: [order.note, f.note].filter(Boolean).join('\n'), statusToken: result.status_token,
        } : order);
      });
      const message = [`${t('Order type', 'نوع الطلب')}: ${{table: t('Dine in','داخل المطعم'), pickup: t('Takeaway','سفري'), delivery: t('Delivery','توصيل')}[orderType]}`, ...(orderType === 'delivery' ? [`${t('Delivery address','عنوان التوصيل')}: ${address}`] : []), `*Order #${result.id}${orderType === 'table' && tableLabel ? ` · ${tableLabel}` : ''}*`, `Name: ${isGuest ? t('Guest','ضيف') : f.name}`, ...(!isGuest ? [`Phone: ${f.phone}`] : []),
        ...lines.map(i=>`${i.quantity} × ${lineName(i)} = ${(i.price*i.quantity).toFixed(2)} ${cur}`), `*Total: ${Number(result.total).toFixed(2)} ${cur}*`,
        ...(f.note ? [`Note: ${f.note}`] : [])];
      if (whatsapp) {
        const link = `https://wa.me/${String(d.settings.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(message.join('\n'))}`;
        setWhatsappLink(link);
        try { if (waWindow) waWindow.location.href = link; } catch { /* Keep the direct handoff link available. */ }
      }
      setCart({}); setF((v) => ({ ...v, note: '' })); setSuccess(result.merged
        ? t(`Items were added to the open table order #${result.id}.`, `تمت إضافة الأصناف إلى طلب الطاولة المفتوح رقم ${result.id}.`)
        : t(`Order #${result.id} has been sent to the restaurant.`, `تم إرسال الطلب رقم ${result.id} إلى المطعم.`));
    } catch (e) { if (waWindow) waWindow.close(); setErr(e.message); }
    finally { setSending(false); }
  };
  const sendOrderNote = async (event) => {
    event.preventDefault();
    const note = orderNoteDraft.trim();
    if (!selectedOrder || !selectedOrder.statusToken || !note || sendingOrderNote) return;
    setOrderNoteError(''); setOrderNoteSent(false); setSendingOrderNote(true);
    try {
      await api('/order-note', { method: 'POST', body: { id: Number(selectedOrder.id), token: selectedOrder.statusToken, note } });
      setSavedOrders(current => current.map(order => String(order.id) === String(selectedOrder.id)
        ? { ...order, note: [order.note, note].filter(Boolean).join('\n') }
        : order));
      setSelectedOrder(current => current && String(current.id) === String(selectedOrder.id)
        ? { ...current, note: [current.note, note].filter(Boolean).join('\n') }
        : current);
      setOrderNoteDraft(''); setOrderNoteSent(true);
    } catch (e) { setOrderNoteError(e.message); }
    finally { setSendingOrderNote(false); }
  };

  const menuHeader = (<header className="hero menu-intro hero-slideshow"><OfferCarousel offers={offers} cover={settings.cover?img(settings.cover):tenantBase+'/menu-photos/cover.jpg'} local={localized} t={t} lang={lang}><div className="ordering-intro-copy"><span className="eyebrow">{t("A FEW OF YOUR NEXT FAVORITES","اكتشف مفضلاتك الجديدة")}</span><h1>{lang === 'ar' ? d.settings.name_ar || d.settings.name : d.settings.name || 'Menu'}</h1><p>{content('intro', "Good food, made with care. Choose your favorites and order in a few taps.","طعام شهي محضّر بعناية. اختر أطباقك المفضلة واطلب بسهولة.")}</p><div className="hero-meta"><span>✦ {t('Made with care','محضّر بعناية')}</span><span>✦ {t('Order your way','اطلب على ذوقك')}</span>{tableId && <span className="table-tag">{tableLabel}</span>}</div></div></OfferCarousel></header>);

  return (
    <div className="app menu-page ordering-menu">
      {menuHeader}

      {tableId && <div className="table-order-banner" role="status"><span className="table-order-banner-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 9h18M5 9l1.5 10m12-10L17 19M4 19h16M8 5h8" /></svg></span><span><b>{t(`Ordering from ${tableLabel}`, `طلبك من ${tableLabel}`)}</b><small>{t('Add dishes below to send them to this table’s order.','أضف الأطباق أدناه لإرسالها إلى طلب هذه الطاولة.')}</small></span></div>}
      <div className="menu-browse-heading"><div><span className="eyebrow">{t('FIND YOUR FAVORITE','اختر طبقك المفضل')}</span><h2>{t('Our menu','قائمتنا')}</h2></div><label className="menu-search"><span aria-hidden="true">⌕</span><input type="search" aria-label={t('Search dishes','البحث عن الأطباق')} placeholder={t('Search dishes or categories…','ابحث عن طبق أو فئة…')} value={search} onChange={e => setSearch(e.target.value)} /></label></div>
      <div className="category-browser">
        <nav className="chips" aria-label={t('Menu categories','فئات القائمة')}>{cats.map((c) => <button key={c.id} className={String(activeCat || cats[0]?.id) === String(c.id) ? 'on' : ''} aria-pressed={String(activeCat || cats[0]?.id) === String(c.id)} onClick={() => { setActiveCat(String(c.id)); document.getElementById('c' + c.id)?.scrollIntoView({ behavior: 'smooth' }); }}><span>{localized('cat', c)}</span> <small>{c.items.length}</small></button>)}</nav>
        <button className="category-filter-trigger" type="button" aria-label={t('Filter categories','تصفية الفئات')} aria-haspopup="dialog" aria-expanded={categoryFilterOpen} onClick={() => setCategoryFilterOpen(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4" /></svg>
          <span>{t('Filter','تصفية')}</span>
        </button>
      </div>
      {count > 0 && <div className="session-actions"><button className="link danger" onClick={() => { setCart({}); setErr(''); setSuccess(''); }}>{t('Clear cart','إفراغ السلة')}</button></div>}
      {orderStatusCheckFailed && <p className="err order-status-warning" role="status">{t('Could not refresh your order status. It will retry automatically.','تعذر تحديث حالة طلبك. سنحاول مجدداً تلقائياً.')}</p>}
      <main>
        {!cats.length && <p className="center muted">{search ? t('No dishes match your search.','لا توجد أطباق تطابق بحثك.') : t('The menu is empty for now.','القائمة فارغة حالياً.')}</p>}
        {cats.map((c) => <section key={c.id} id={'c' + c.id}><div className="dish-section-heading"><h2>{localized('cat', c)}</h2><span>{lang === 'ar' ? c.items.length === 1 ? 'طبق' : c.items.length === 2 ? 'طبقين' : `${c.items.length} ${c.items.length <= 10 ? 'أطباق' : 'طبق'}` : `${c.items.length} ${c.items.length === 1 ? 'dish' : 'dishes'}`}</span></div><div className="grid">
          {c.items.map((i) => <article className={"card dish-card" + (itemCount(i.id) ? " in-cart" : "")} key={i.id}><div className="dish-media">{i.image ? <img src={img(i.image)} alt={localized('item', i)} loading="lazy" /> : <div className="dish-placeholder" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none"><circle cx="34" cy="32" r="18"/><circle cx="34" cy="32" r="12"/><path d="M7 12v15m5-15v15m-2.5 0v25M57 12v40M57 12c-7 8-7 18 0 18"/></svg></div>}<button className={"btn dish-add"+(itemCount(i.id)?' selected':'')} aria-label={itemCount(i.id)?t(`${itemCount(i.id)} ${i.name} in order`,`${itemCount(i.id)} ${localized('item', i)} في الطلب`):t(`Add ${i.name} to order`,`أضف ${localized('item', i)} إلى الطلب`)} aria-pressed={itemCount(i.id)>0} onClick={() => addItem(i)}><span aria-hidden="true">{itemCount(i.id)?itemCount(i.id):'+'}</span></button></div><div className="body"><span className="dish-category">{localized('cat', c)}</span><h3>{localized('item', i)}</h3>{i.description && <p className="muted">{localized('item', i, 'description')}</p>}<div className="row"><ItemLabels labels={i.labels}/><ItemPrice price={i.price} currency={cur} unit={i.unit} from={!!i.sizes?.length}/>{i.sizes?.length ? <button className="size-choose-link" onClick={()=>addItem(i)}>{itemCount(i.id)?t(`${itemCount(i.id)} in order · Add size`,`${itemCount(i.id)} في الطلب · أضف حجماً`):t("Choose size","اختر الحجم")} <MenuIcon name="medium"/></button> : cart[i.id] ? <div className="qty"><button onClick={() => set(i.id, cart[i.id] - 1)}>−</button><span>{cart[i.id]}</span><button onClick={() => set(i.id, cart[i.id] + 1)}>+</button></div> : null}</div></div></article>)}
        </div></section>)}
      </main>
      {count > 0 && <button className="cartbar" onClick={() => { setOpen(true); setErr(''); setSuccess(''); }}><span className="cart-count">{count}</span><span className="cart-label">{t('View your order','عرض طلبك')}<small>{t('Ready when you are','جاهزون لاستقبال طلبك')}</small></span><strong>{total.toFixed(2)} <small>{cur}</small></strong></button>}
      {sizeItem && <div className="sheet" onClick={()=>setSizeItem(null)}><section className="panel size-choice-panel" role="dialog" aria-modal="true" aria-labelledby="size-choice-title" onClick={e=>e.stopPropagation()}><div className="order-panel-heading"><div><span className="eyebrow">{t('MAKE IT YOURS','حسب رغبتك')}</span><h2 id="size-choice-title">{localized('item',sizeItem)}</h2></div><button className="link" onClick={()=>setSizeItem(null)}>{t('Close','إغلاق')}</button></div><fieldset className="size-choice-list"><legend>{t('Choose your size','اختر الحجم')}</legend>{sizeItem.sizes.map(size=><label key={size.id} className={String(size.id)===selectedSize?'selected':''}><input type="radio" name="product-size" value={size.id} checked={String(size.id)===selectedSize} onChange={e=>setSelectedSize(e.target.value)} /><MenuIcon name={size.icon}/><b>{size.name}</b><ItemPrice price={size.price} currency={cur} unit={sizeItem.unit}/></label>)}</fieldset><button className="btn" disabled={!selectedSize} onClick={()=>{const key=cartKey(sizeItem.id,selectedSize);set(key,(cart[key]||0)+1);setSizeItem(null);}}>{t('Add to order','أضف إلى الطلب')}</button></section></div>}
      {open && <div className="sheet" onClick={() => setOpen(false)}><div className="panel order-panel" onClick={(e) => e.stopPropagation()}>
        {count > 0 && <>
          <div className="order-panel-heading"><div><span className="eyebrow">{t("YOUR SELECTION","اختياراتك")}</span><h2>{t("Your order","طلبك")}</h2>{tableLabel && <span className="table-tag">{tableLabel}</span>}</div><button className="link danger" onClick={() => { setCart({}); setErr(''); setSuccess(''); }}>{t("Clear cart","إفراغ السلة")}</button></div>
          {lines.map(i=><div className="line" key={i.cartKey}><span>{lineName(i)}<small className="muted"> {(i.price*i.quantity).toFixed(2)} {cur}</small></span><div className="qty"><button aria-label={t("Decrease quantity","تقليل الكمية")} onClick={()=>set(i.cartKey,i.quantity-1)}>−</button><span>{i.quantity}</span><button aria-label={t("Increase quantity","زيادة الكمية")} onClick={()=>set(i.cartKey,i.quantity+1)}>+</button></div></div>)}
          <div className="cart-total"><span>{t("Total","المجموع")}</span><b>{total.toFixed(2)} {cur}</b></div>
        </>}
        {success ? <OrderConfirmation success={success} whatsappLink={whatsappLink} t={t} onClose={() => { setOpen(false); setSuccess(''); }} /> : count > 0 ? <>
          <fieldset className="checkout-types"><legend>{t('How would you like your order?','كيف ترغب باستلام طلبك؟')}</legend><div>{[['table','Dine in','داخل المطعم'],['pickup','Takeaway','سفري'],['delivery','Delivery','توصيل']].map(([value,en,ar]) => <label key={value} className={orderType === value ? 'selected' : ''}><input type="radio" name="order-type" value={value} checked={orderType === value} onChange={() => { setOrderType(value); setErr(''); }} /><span>{t(en,ar)}</span></label>)}</div></fieldset>
          {!orderType && <p className="muted" role="status">{t('Choose an order type to continue.','اختر نوع الطلب للمتابعة.')}</p>}
          {orderType === 'table' && (tableId
            ? <p className="table-order-guest-note" role="status">{t('No account needed. New items are added to this table’s open order until staff finishes it.', 'لا حاجة إلى حساب. ستُضاف الأصناف الجديدة إلى طلب الطاولة المفتوح حتى ينهيه الموظفون.')}</p>
            : requireTableQr && <button className="scan-table-prompt" type="button" onClick={() => { setScanError(''); setScanOpen(true); }}><span className="scan-table-icon" aria-hidden="true">▦</span><span className="scan-table-copy"><b>{t('Order from your table','اطلب من طاولتك')}</b><span>{requireTableQr
              ? t('Scan the table QR to attach your order to the correct table.','امسح رمز الطاولة لربط طلبك بالطاولة الصحيحة.')
              : t('Scan the QR to link this order to your table, or continue without it.','امسح الرمز لربط الطلب بطاولتك، أو تابع من دونه.')}</span></span><span className="scan-table-action">{t('Scan','مسح')}</span></button>)}
          {orderType === 'pickup' && <label className="chk takeaway-guest"><input type="checkbox" checked={guestTakeaway} onChange={e => setGuestTakeaway(e.target.checked)} />{t('Order as a guest (no name or phone required)','الطلب كضيف (الاسم والهاتف غير مطلوبين)')}</label>}
          {orderType === 'delivery' && <label>{t('Delivery address: area, street, building, floor','عنوان التوصيل: المنطقة، الشارع، المبنى، الطابق')}<textarea autoComplete="street-address" maxLength={255} value={address} onChange={e => setAddress(e.target.value)} required /></label>}
          {orderType && !isGuest && <div className="contact-fields"><label>{t("Your name","الاسم")}<input placeholder={t('Name','الاسم')} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label><label>{t("Contact number","رقم الهاتف")}<input type="tel" placeholder={t('Phone number','رقم الهاتف')} autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required /></label></div>}
          <label>{t('Email receipt (optional)','إيصال بالبريد الإلكتروني (اختياري)')}<input type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" value={f.email} onChange={e=>setF({...f,email:e.target.value})} /><small className="muted">{t('Receive an order confirmation from this restaurant.','احصل على تأكيد الطلب من هذا المطعم.')}</small></label>
          <label>{t("Extra information","معلومات إضافية")}<textarea placeholder={t('Notes for the restaurant','ملاحظات للمطعم')} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          {err && <p className="err">{err}</p>}
          <button className="btn wa" disabled={sending || !canOrder} onClick={() => placeOrder(false)}>{sending ? t('Sending order…','جارٍ إرسال الطلب…') : !orderType ? t('Choose order type','اختر نوع الطلب') : requireTableQr && !tableId ? t('Scan table QR to order','امسح رمز الطاولة للطلب') : t('Place order','إرسال الطلب')} · {total.toFixed(2)} {cur}</button>
          {!!d.settings.whatsapp && <button className="btn whatsapp-secondary" disabled={sending || !canOrder} onClick={() => placeOrder(true)}>{t("Place order & notify on WhatsApp","إرسال الطلب والإشعار عبر واتساب")}</button>}
        </> : <div className="empty-cart"><div className="empty-cart-icon">＋</div><h2>{t("Your cart is empty","سلتك فارغة")}</h2><p>{t("Add a dish from the menu to start an order.","أضف طبقاً من القائمة لبدء الطلب.")}</p><button className="btn" onClick={() => setOpen(false)}>{t("Back to menu","العودة للقائمة")}</button></div>}
      </div></div>}
      {historyOpen && <div className="sheet" onClick={() => setHistoryOpen(false)}>
        <section className="panel order-panel session-history" role="dialog" aria-modal="true" aria-labelledby="session-orders-title" onClick={e => e.stopPropagation()}>
          <div className="order-panel-heading"><h2 id="session-orders-title">{selectedOrder ? t('Order details','تفاصيل الطلب') : t('My orders','طلباتي')}</h2><button className="link" onClick={() => setHistoryOpen(false)}>{t('Close','إغلاق')}</button></div>
          {selectedOrder ? <>
            <button className="link" onClick={() => { setSelectedOrder(null); setOrderNoteDraft(''); setOrderNoteError(''); setOrderNoteSent(false); }}>{t('All my orders','جميع طلباتي')}</button>
            <h3>{t('Order','الطلب')} #{selectedOrder.id}</h3>
            <p className="muted">{t('Submitted to the restaurant','تم إرساله إلى المطعم')} · {new Date(selectedOrder.createdAt).toLocaleString(lang === 'ar' ? 'ar' : 'en')}</p>
            <p>{({table:t('Dine in','داخل المطعم'),pickup:t('Takeaway','سفري'),delivery:t('Delivery','توصيل')})[selectedOrder.type]} · {selectedOrder.name}</p>
            {selectedOrder.table && <p>{selectedOrder.table}</p>}
            {selectedOrder.phone && <p dir="ltr">{selectedOrder.phone}</p>}
            {selectedOrder.address && <p>{t('Address','العنوان')}: {selectedOrder.address}</p>}
            {selectedOrder.items.map((item,index) => <div className="line" key={index}><span>{item.quantity} × {item.name}</span><b>{(item.price * item.quantity).toFixed(2)} {selectedOrder.currency}</b></div>)}
            {selectedOrder.statusToken ? <form className="order-note-form" onSubmit={sendOrderNote}>
              <label>{t('Send a note to the restaurant','أرسل ملاحظة إلى المطعم')}<textarea rows={3} maxLength={1000} value={orderNoteDraft} onChange={event => { setOrderNoteDraft(event.target.value); setOrderNoteError(''); setOrderNoteSent(false); }} /></label>
              {orderNoteError && <p className="err" role="alert">{orderNoteError}</p>}
              {orderNoteSent && <p className="order-note-sent" role="status">{t('Your note was sent with this order.','تم إرسال ملاحظتك مع هذا الطلب.')}</p>}
              <button className="btn" type="submit" disabled={sendingOrderNote || !orderNoteDraft.trim()}>{sendingOrderNote ? t('Sending note…','جارٍ إرسال الملاحظة…') : t('Send note','إرسال الملاحظة')}</button>
            </form> : <p className="muted" role="status">{t('A note cannot be sent from this saved order.','لا يمكن إرسال ملاحظة من هذا الطلب المحفوظ.')}</p>}
            <div className="cart-total"><span>{t('Total','المجموع')}</span><b>{selectedOrder.total.toFixed(2)} {selectedOrder.currency}</b></div>
          </> : <>
            <p className="muted">{t('Orders from this browser session.','طلبات جلسة التصفح الحالية.')}</p>
            <div className="session-order-list">{savedOrders.map(order => <button key={order.id} onClick={() => { setSelectedOrder(order); setOrderNoteDraft(''); setOrderNoteError(''); setOrderNoteSent(false); }}>
              <span><b>{t('Order','الطلب')} #{order.id}</b><small>{({table:t('Dine in','داخل المطعم'),pickup:t('Takeaway','سفري'),delivery:t('Delivery','توصيل')})[order.type]} · {new Date(order.createdAt).toLocaleTimeString(lang === 'ar' ? 'ar' : 'en',{hour:'2-digit',minute:'2-digit'})}</small></span>
              <strong>{order.total.toFixed(2)} {order.currency}</strong>
            </button>)}</div>
          </>}
        </section>
      </div>}
      {scanOpen && <div className="sheet scan-sheet" onClick={() => setScanOpen(false)}><section className="panel scan-panel" onClick={(e) => e.stopPropagation()}><div className="order-panel-heading"><div><span className="eyebrow">{t("TABLE ORDERING","الطلب من الطاولة")}</span><h2>{t("Scan table QR","مسح رمز الطاولة")}</h2></div><button className="link" onClick={() => setScanOpen(false)}>{t("Close","إغلاق")}</button></div><div className="camera-frame"><video ref={videoRef} playsInline muted />{!scanError && <span className="camera-target" />}</div>{scanError && <p className="err scan-error">{scanError}</p>}<p className="muted scan-help">{t("Point your camera at the QR code attached to your table.","وجّه الكاميرا إلى رمز الاستجابة السريعة الموجود على طاولتك.")}</p></section></div>}
      {categoryFilterOpen && <div className="sheet category-filter-sheet" onClick={() => setCategoryFilterOpen(false)}><section className="panel category-filter-panel" role="dialog" aria-modal="true" aria-labelledby="category-filter-title" onClick={(e) => e.stopPropagation()}>
        <div className="category-filter-heading"><div><span className="eyebrow">{t('BROWSE','تصفّح')}</span><h2 id="category-filter-title">{t('All categories','جميع الفئات')}</h2></div><button className="category-filter-close" type="button" aria-label={t('Close','إغلاق')} onClick={() => setCategoryFilterOpen(false)}>×</button></div>
        <div className="category-filter-list">
          {d.categories.filter((c) => c.items.length).map((c) => <button key={c.id} type="button" className={String(activeCat || d.categories[0]?.id) === String(c.id) ? 'on' : ''} onClick={() => { setActiveCat(String(c.id)); setCategoryFilterOpen(false); window.setTimeout(() => document.getElementById('c' + c.id)?.scrollIntoView({ behavior: 'smooth' }), 50); }}><span>{localized('cat', c)}</span><small>{c.items.length}</small></button>)}
        </div>
      </section></div>}
      <AIWaiter
        table={qrTableId || ''}
        orderType={qrTableId ? 'table' : orderType || 'pickup'}
        lang={lang}
        onOrderConfirmed={order=>setSavedOrders(current=>{
          const entry={id:order.order_id,total:order.total,currency:order.currency,type:order.type,createdAt:new Date().toISOString(),name:order.name,phone:order.phone,address:order.address||'',table:order.type==='table'?tableLabel||`Table ${qrTableId}`:'',note:'',items:order.items,statusToken:order.status_token};
          return current.some(saved=>String(saved.id)===String(entry.id))?current:[entry,...current];
        })}
      />
    </div>
  );
}
