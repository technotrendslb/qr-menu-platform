import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api,img } from './api';
import { sessionCart, sessionOrders, writeSession } from './orderSession';
import BrowseMenu from './BrowseMenu';
import { applyTheme } from './themes';
const Context = createContext();
const useThemeEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
export function WebsiteProvider({ children, initialMenu = null }) {
  const location = useLocation();
  const [lang, setLang] = useState(localStorage.getItem('language') === 'ar' ? 'ar' : 'en');
  const [navOpen, setNavOpen] = useState(false);
  const [settings, setSettings] = useState(initialMenu?.settings || {});
  const [menuData, setMenuData] = useState(initialMenu);
  const [cartCount, setCartCount] = useState(() => Object.values(sessionCart()).reduce((total, quantity) => total + quantity, 0));
  const [savedOrders, setSavedOrders] = useState(sessionOrders);
  const [orderStatusCheckFailed, setOrderStatusCheckFailed] = useState(false);
  const orderCount = savedOrders.length;
  const [error, setError] = useState('');
  const refresh = () => api('/menu').then(d => { setSettings(d.settings); setMenuData(d); setError(''); }).catch(() => setError('Could not load restaurant information. Please try again.'));
  useEffect(() => { refresh(); window.addEventListener('restaurant-settings', refresh); return () => window.removeEventListener('restaurant-settings', refresh); }, []);
  useEffect(() => { writeSession('restaurant.orders', savedOrders); }, [savedOrders]);
  useEffect(() => {
    const tracked = savedOrders.filter(order => Number.isSafeInteger(Number(order.id)) && Number(order.id) > 0 && typeof order.statusToken === 'string' && /^[a-f\d]{64}$/i.test(order.statusToken));
    if (!tracked.length) { setOrderStatusCheckFailed(false); return undefined; }
    let active = true;
    const refreshStatuses = async () => {
      if (document.visibilityState !== 'visible') return;
      const results = await Promise.all(tracked.map(async order => {
        try {
          const result = await api('/order-status', { method: 'POST', body: { id: Number(order.id), token: order.statusToken } });
          return { id: String(order.id), status: result.status };
        } catch {
          return { id: String(order.id), failed: true };
        }
      }));
      if (!active) return;
      setOrderStatusCheckFailed(results.some(result => result.failed));
      const served = new Set(results.filter(result => result.status === 'served').map(result => result.id));
      if (served.size) setSavedOrders(current => current.filter(order => !served.has(String(order.id))));
    };
    refreshStatuses();
    const timer = window.setInterval(refreshStatuses, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [savedOrders]);
  useEffect(() => {
    const refreshSessionActions = () => {
      setCartCount(Object.values(sessionCart()).reduce((total, quantity) => total + quantity, 0));
    };
    window.addEventListener('restaurant-session-change', refreshSessionActions);
    return () => window.removeEventListener('restaurant-session-change', refreshSessionActions);
  }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('language', lang); }, [lang]);
  useThemeEffect(() => { if (menuData) applyTheme(settings); }, [settings, menuData]);
  const t = (en, ar) => lang === 'ar' ? ar : en;
  const content = (key, en, ar) => settings[key + '_' + lang] || t(en, ar);
  const menuActionHref = (action) => {
    const params = new URLSearchParams(location.pathname === '/menu' ? location.search : '');
    params.delete('checkout');
    params.delete('orders');
    params.set(action, '1');
    return `/menu?${params.toString()}`;
  };
  if (!menuData) return <div className="menu-loading-screen"><div className="menu-loading-mark" aria-hidden="true">✳</div><p role={error ? 'alert' : 'status'}>{error ? t(error,'تعذر تحميل معلومات المطعم. حاول مجدداً.') : t('Opening your menu…','جارٍ فتح قائمتك…')}</p>{error && <button type="button" onClick={refresh}>{t('Try again','حاول مجدداً')}</button>}</div>;
  return <Context.Provider value={{ lang, setLang, t, content, settings, menuData, savedOrders, setSavedOrders, orderStatusCheckFailed }}>{location.pathname!=='/admin'&&!['simple','deluxe'].includes(settings.menu_plan)&&<div className="site-nav" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
    <Link className="site-name" to="/">{settings.logo&&<img className="restaurant-site-logo" src={img(settings.logo)} alt=""/>}{lang === 'ar' ? settings.name_ar || settings.name : settings.name || 'Restaurant'}</Link>
    <button className="site-nav-toggle" type="button" aria-expanded={navOpen} aria-controls="site-nav-links" onClick={() => setNavOpen(!navOpen)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg><span>{t('Menu','القائمة')}</span></button>
    <nav id="site-nav-links" data-open={navOpen} aria-label={t('Main navigation','التنقل الرئيسي')} onClick={() => setNavOpen(false)}><Link to="/">{t('Home','الرئيسية')}</Link><Link to="/menu">{settings.menu_plan&&settings.menu_plan!=='ordering'?t('Menu','القائمة'):t('Menu & order','القائمة والطلب')}</Link>{settings.menu_file&&<a href={img(settings.menu_file)} target="_blank" rel="noreferrer">{t('PDF menu','قائمة PDF')}</a>}{(!settings.menu_plan||settings.menu_plan==='ordering')&&<Link to="/brochure">{t('How it works','كيف يعمل النظام')}</Link>}<Link to="/#about">{t('About','من نحن')}</Link><Link to="/#contact">{t('Contact','تواصل معنا')}</Link><button className="btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{t('العربية','English')}</button></nav>
    {settings.menu_plan==='ordering'&&<div className="site-nav-actions">
      <Link className="site-nav-action" to={menuActionHref('checkout')} aria-label={t(`Checkout${cartCount ? `, ${cartCount} items` : ''}`, `إتمام الطلب${cartCount ? `، ${cartCount} أصناف` : ''}`)} title={t('Checkout','إتمام الطلب')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L21 9H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
        {cartCount > 0 && <span className="site-nav-action-count" aria-hidden="true">{cartCount}</span>}
      </Link>
      <Link className="site-nav-action" to={menuActionHref('orders')} aria-label={t(`My orders${orderCount ? `, ${orderCount}` : ''}`, `طلباتي${orderCount ? `، ${orderCount}` : ''}`)} title={t('My orders','طلباتي')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a2 2 0 0 1 2 2v16l-4-2-4 2-4-2-4 2V5a2 2 0 0 1 2-2Z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>
        {orderCount > 0 && <span className="site-nav-action-count" aria-hidden="true">{orderCount}</span>}
      </Link>
    </div>}
  </div>}{error && <p className="err center" role="alert">{t(error,'تعذر تحميل معلومات المطعم. يرجى تحديث الصفحة.')}</p>}{children}</Context.Provider>;
}
export const useWebsite = () => useContext(Context);

function ContactIcon({ type }) {
  const paths = {
    address: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    phone: <path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-3-5Z" />,
    email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
    whatsapp: <><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.6A8.5 8.5 0 1 1 20.5 11.5Z" /><path d="M8 8.5c.6 2.7 2.8 4.9 5.5 5.5l1-1 2 .8c-.2 1.2-1.2 2-2.5 2-3.8-.5-6.8-3.5-7.3-7.3 0-1.3.8-2.3 2-2.5l.8 2Z" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[type]}</svg>;
}

export default function Home() {
  const { t, content, lang, settings } = useWebsite();
  const location = useLocation();
  useEffect(() => { const id = location.hash.slice(1); if (id) document.getElementById(id)?.scrollIntoView(); }, [location.hash]);
  if (['simple','deluxe'].includes(settings.menu_plan)) return <BrowseMenu/>;
  const contacts = [
    settings.contact_phone && { type: 'phone', label: t('Call us', 'اتصلوا بنا'), value: settings.contact_phone, href: `tel:${settings.contact_phone}` },
    settings.contact_email && { type: 'email', label: t('Email us', 'راسلونا'), value: settings.contact_email, href: `mailto:${settings.contact_email}` },
    settings.whatsapp && { type: 'whatsapp', label: t('WhatsApp', 'واتساب'), value: t('Chat with our team', 'تواصلوا معنا مباشرة'), href: `https://wa.me/${settings.whatsapp.replace(/\D/g, '')}` },
  ].filter(Boolean);

  return (
    <div className="app website">
      <header className="home-hero">
        <span className="eyebrow">{t('WELCOME TO OUR TABLE', 'أهلاً بكم على مائدتنا')}</span>
        <h1>{lang === 'ar' ? settings.name_ar || settings.name || 'Restaurant' : settings.name || 'Restaurant'}</h1>
        <p>{content('intro', 'Freshly prepared favorites, shared at our table or enjoyed at yours.', 'أطباقكم المفضلة طازجة، على مائدتنا أو في منازلكم.')}</p>
        <Link className="btn" to="/menu">{t('Explore the menu', 'اكتشف القائمة')}</Link>
        <div className="home-modes">{t('Dine in · Takeaway · Delivery', 'داخل المطعم · سفري · توصيل')}</div>
      </header>
      <section id="about" className="home-section">
        <span className="eyebrow">{t('OUR STORY', 'قصتنا')}</span>
        <h2>{t('Made with care, served with warmth.', 'نحضّر بحب ونقدّم بكل ترحيب.')}</h2>
        <p>{content('about', 'Welcome to our restaurant. Discover carefully prepared dishes and a welcoming place to enjoy them.', 'أهلاً بكم في مطعمنا. اكتشفوا أطباقاً محضّرة بعناية وأجواءً دافئة للاستمتاع بها.')}</p>
      </section>
      <section className="home-section">
        <h2>{t('What we offer', 'ماذا نقدم')}</h2>
        <p>{content('services', 'Enjoy a meal with us, collect your takeaway, or order delivery to your door.', 'استمتعوا بوجبة لدينا، استلموا طلبكم السفري، أو اطلبوا التوصيل إلى بابكم.')}</p>
        <div className="service-grid">
          {[['table', 'Dine in', 'داخل المطعم', 'Scan your table QR code, then add dishes to order directly at your table.', 'امسح رمز الطاولة، ثم أضف الأطباق لطلبها مباشرة من طاولتك.'], ['pickup', 'Takeaway', 'سفري', 'Your favorites, ready to go.', 'أطباقكم المفضلة جاهزة للاستلام.'], ['delivery', 'Delivery', 'توصيل', 'Good food at your doorstep.', 'طعام شهي حتى بابكم.']].map(([mode, en, ar, desc, da]) => <Link className="service-card" key={mode} to={'/menu?type=' + mode}><h3>{t(en, ar)}</h3><p>{t(desc, da)}</p><span className="service-card-action" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-7 7 7-7 7" /></svg></span></Link>)}
        </div>
      </section>
      <section id="contact" className="home-section contact-section">
        <div className="contact-intro">
          <span className="eyebrow">{t('COME SAY HELLO', 'يسعدنا لقاؤكم')}</span>
          <h2>{t('Contact & visit', 'التواصل والزيارة')}</h2>
          <p>{t('We would love to hear from you or welcome you in.', 'يسعدنا تواصلكم معنا أو زيارتكم.')}</p>
        </div>
        <div className="contact-cards">
          {(settings['hours_'+lang]||settings.hours_en||settings.hours_ar)&&<article className="contact-card"><div><h3>{t('Opening hours','ساعات العمل')}</h3><p>{settings['hours_'+lang]||settings.hours_en||settings.hours_ar}</p></div></article>}
          <article className="contact-card">
            <span className="contact-icon"><ContactIcon type="address" /></span>
            <div><h3>{t('Find us', 'موقعنا')}</h3><p>{content('address', 'Contact us for our location.', 'تواصلوا معنا لمعرفة موقعنا.')}</p></div>
          </article>
          {contacts.map(({ type, label, value, href }) => <a className="contact-card contact-card-link" key={type} href={href} target={type === 'whatsapp' ? '_blank' : undefined} rel={type === 'whatsapp' ? 'noreferrer' : undefined}>
            <span className="contact-icon"><ContactIcon type={type} /></span>
            <span className="contact-card-copy"><h3>{label}</h3><span>{value}</span></span>
            <span className="contact-arrow" aria-hidden="true">↗</span>
          </a>)}
        </div>
      </section>
      <footer className="site-footer">{settings.name} · {t('Prepared with care.', 'نحضّر بكل عناية.')} <Link to="/admin">{t('Admin', 'الإدارة')}</Link></footer>
    </div>
  );
}
