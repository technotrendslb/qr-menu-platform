import { useCallback, useEffect, useRef, useState } from 'react';
import './AIWaiter.css';
import { api, tenantBase } from '../../api';

const T = {
  en: {
    title: 'AI Waiter', sub: 'Virtual waiter', online: 'Online',
    placeholder: 'Ask about the menu or order…', send: 'Send',
    menu: 'View menu', offers: "Today's offers", track: 'Track order',
    review: 'Review your order', confirm: 'Confirm order', total: 'Total', items: 'items',
    whatsapp: 'Send order on WhatsApp', error: 'Connection problem. Please try again.',
    open: 'Open AI waiter', close: 'Close', typing: 'Typing',
  },
  ar: {
    title: 'النادل الذكي', sub: 'نادل افتراضي', online: 'متصل',
    placeholder: 'اسأل عن المنيو أو اطلب…', send: 'إرسال',
    menu: 'عرض المنيو', offers: 'عروض اليوم', track: 'تتبع الطلب',
    review: 'راجع طلبك', confirm: 'تأكيد الطلب', total: 'المجموع', items: 'عناصر',
    whatsapp: 'أرسل الطلب عبر واتساب', error: 'مشكلة في الاتصال. حاول مرة أخرى.',
    open: 'افتح النادل الذكي', close: 'إغلاق', typing: 'يكتب',
  },
};

function getSessionId(slug) {
  const key = `aiw_${slug}`;
  try {
    let v = localStorage.getItem(key);
    if (!/^[a-f0-9]{32}$/.test(v || '')) {
      v = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, v);
    }
    return v;
  } catch {
    return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
}

const money = (n, cur) => `${cur}${Number(n).toFixed(2)}`;

const Cloche = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 18h18" /><path d="M5 18a7 7 0 0 1 14 0" /><path d="M12 8V6" /><circle cx="12" cy="5" r="1" />
  </svg>
);

/**
 * <AIWaiter slug="beirut-cafe" table="5" lang="ar" />
 * Theme with CSS variables on any parent: --aiw-accent, --aiw-accent-ink, --aiw-surface, --aiw-ink, --aiw-font
 */
export default function AIWaiter({
  slug, table = '', orderType = 'pickup', lang = 'en', logo = null, onOrderConfirmed,
}) {
  const t = T[lang] || T.en;
  const restaurantSlug = slug || tenantBase.split('/').pop() || 'restaurant';
  const [cfg, setCfg] = useState(null);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState(null);
  const [confirmCart, setConfirmCart] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const sid = useRef(getSessionId(restaurantSlug));
  const idRef = useRef(0);
  const endRef = useRef(null);
  const nid = () => ++idRef.current;

  const call = useCallback(async (body) => {
    return api('/ai/chat', {
      method: 'POST',
      body: { table, order_type: orderType, session_id: sid.current, ...body },
    });
  }, [table, orderType]);

  useEffect(() => {
    let alive = true;
    call({ action: 'init' })
      .then((d) => {
        if (!alive || !d.enabled) return;
        setCfg(d);
        setCart(d.cart);
        if (d.cart?.status === 'pending') setConfirmCart(d.cart);
        setMsgs([{ id: nid(), role: 'assistant', text: d.welcome, local: true }]);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [call]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy, confirmCart, open]);

  const addLocal = (role, text, extra = {}) =>
    setMsgs((m) => [...m, { id: nid(), role, text, local: true, ...extra }]);

  async function send(text) {
    const clean = text.trim();
    if (!clean || busy) return;
    const next = [...msgs, { id: nid(), role: 'user', text: clean }];
    setMsgs(next);
    setInput('');
    setBusy(true);
    setConfirmCart(null);
    try {
      const d = await call({
        action: 'chat',
        messages: next.filter((m) => !m.local).map(({ role, text: tx }) => ({ role, text: tx })),
      });
      setMsgs((m) => [...m, { id: nid(), role: 'assistant', text: d.reply || t.error }]);
      if (d.cart) setCart(d.cart);
      setConfirmCart(d.ui?.type === 'confirm' ? d.ui.cart : null);
    } catch {
      addLocal('assistant', t.error);
    } finally {
      setBusy(false);
    }
  }

  async function quick(type) {
    if (busy) return;
    setBusy(true);
    addLocal('user', t[type]);
    try {
      const d = await call({ action: 'quick', type });
      addLocal('assistant', d.reply || t.error);
    } catch {
      addLocal('assistant', t.error);
    } finally {
      setBusy(false);
    }
  }

  async function confirmOrder() {
    if (busy) return;
    if ((orderType !== 'table' && (!customerName.trim() || !customerPhone.trim())) || (orderType === 'delivery' && !address.trim())) {
      addLocal('assistant', lang === 'ar'
        ? orderType === 'delivery' ? 'يرجى إدخال الاسم ورقم الهاتف وعنوان التوصيل.' : 'يرجى إدخال الاسم ورقم الهاتف.'
        : orderType === 'delivery' ? 'Please enter your name, phone number and delivery address.' : 'Please enter your name and phone number.');
      return;
    }
    setBusy(true);
    try {
      const d = await call({ action: 'confirm', customer_name: customerName, customer_phone: customerPhone, address });
      addLocal('assistant', d.reply || t.error, { link: d.whatsapp_url });
      if (d.ok) {
        setConfirmCart(null);
        setCart(d.cart);
        onOrderConfirmed?.(d);
      }
    } catch {
      addLocal('assistant', t.error);
    } finally {
      setBusy(false);
    }
  }

  if (!cfg) return null;
  const cur = cart?.currency || '$';

  return (
    <div className="aiw" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {!open && (
        <button className="aiw-fab" onClick={() => setOpen(true)} aria-label={t.open}>
          <Cloche />
          {cart?.count > 0 && <span className="aiw-fab-badge">{cart.count}</span>}
        </button>
      )}

      {open && (
        <section className="aiw-panel" role="dialog" aria-label={t.title}
                 onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          <header className="aiw-head">
            {logo ? <img className="aiw-logo" src={logo} alt="" /> : <span className="aiw-logo aiw-logo-ph"><Cloche /></span>}
            <div className="aiw-head-text">
              <strong>{cfg.name} · {t.title}</strong>
              <small><span className="aiw-dot" />{t.sub} — {t.online}</small>
            </div>
            <button className="aiw-x" onClick={() => setOpen(false)} aria-label={t.close}>×</button>
          </header>

          <div className="aiw-log" role="log" aria-live="polite">
            {msgs.map((m) => (
              <div key={m.id} className={`aiw-msg aiw-${m.role}`}>
                <p dir="auto">{m.text}</p>
                {m.link && <a className="aiw-wa" href={m.link} target="_blank" rel="noreferrer">{t.whatsapp}</a>}
              </div>
            ))}

            {confirmCart && (
              <div className="aiw-confirm">
                <strong>{t.review}</strong>
                <ul>
                  {confirmCart.lines.map((l) => (
                    <li key={`${l.id}:${l.size_id || 0}`}>
                      <span dir="auto">{l.qty} × {l.name}{l.notes ? ` (${l.notes})` : ''}</span>
                      <span>{money(l.line_total, cur)}</span>
                    </li>
                  ))}
                </ul>
                <div className="aiw-total"><span>{t.total}</span><span>{money(confirmCart.total, cur)}</span></div>
                <label className="aiw-order-field">{lang === 'ar' ? 'الاسم' : 'Name'}<input value={customerName} maxLength={120} onChange={(e) => setCustomerName(e.target.value)} /></label>
                <label className="aiw-order-field">{lang === 'ar' ? 'رقم الهاتف' : 'Phone number'}<input type="tel" value={customerPhone} maxLength={40} onChange={(e) => setCustomerPhone(e.target.value)} /></label>
                {orderType === 'delivery' && <label className="aiw-order-field">{lang === 'ar' ? 'عنوان التوصيل' : 'Delivery address'}<input value={address} maxLength={255} onChange={(e) => setAddress(e.target.value)} /></label>}
                <button className="aiw-btn" onClick={confirmOrder} disabled={busy}>{t.confirm}</button>
              </div>
            )}

            {busy && <div className="aiw-msg aiw-assistant aiw-typing" aria-label={t.typing}><i /><i /><i /></div>}
            <div ref={endRef} />
          </div>

          <div className="aiw-chips">
            {['menu', 'offers', 'track'].map((k) => (
              <button key={k} onClick={() => quick(k)} disabled={busy}>{t[k]}</button>
            ))}
          </div>

          {cart?.count > 0 && !confirmCart && (
            <div className="aiw-cartbar">{cart.count} {t.items} · {money(cart.total, cur)}</div>
          )}

          <form className="aiw-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.placeholder}
                   maxLength={500} dir="auto" aria-label={t.placeholder} />
            <button type="submit" disabled={busy || !input.trim()}>{t.send}</button>
          </form>
        </section>
      )}
    </div>
  );
}
