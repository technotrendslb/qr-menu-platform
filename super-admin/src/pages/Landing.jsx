import {useLandingLanguage} from '../landing-i18n';
import PublicPlans from './PublicPlans';
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, BRAND as DEFAULT_BRAND, WHATSAPP, PRICE } from "../api";

const wa = (phone, text) => `https://wa.me/${String(phone || "").replace(/\D/g, "") || WHATSAPP}?text=${encodeURIComponent(text)}`;
const steps = [
  ["01", "Send us your menu", "A PDF, a photo, or a spreadsheet. Share what you have and we’ll take it from there."],
  ["02", "We bring it online", "We set up your digital menu and give you a QR code and a link to share."],
  ["03", "Let the orders come in", "Customers scan your QR code, explore your menu and order in the application or through WhatsApp."],
];
const faq = [
  ["How fast can I go live?", "Usually within 24–48 hours after we receive your menu."],
  ["Do my customers need an app?", "No. They scan the QR code and your menu opens in their browser."],
  ["How do table orders work?", "Create a table in your restaurant admin and download its QR code. Guests scan it to open your menu with their table attached. Orders appear in the application; guests can also send their saved order through WhatsApp."],
  ["Can I change my prices later?", "Yes. Update your items and prices without printing a new QR code."],
  ["How does renewal work?", `Choose a Simple, Deluxe or Ordering annual subscription. We’ll message you a week before renewal. If it expires, your items stay saved until you renew.`],
];
const features = [
  ["AR / EN", "Languages and currencies guests choose", "Offer English or Arabic item names and display prices in your chosen currency."],
  ["+", "Sizes and extras, priced clearly", "Let guests choose a size or add-on and see the updated total before they order."],
  ["CSV", "Bring your menu from Excel", "Import and export an Excel-friendly CSV instead of retyping your catalog."],
  ["WA", "WhatsApp, with the details ready", "Save the order, then open a prepared WhatsApp message with items, total and table. Guests tap Send to notify you."],
  ["APP", "Orders straight to your dashboard", "Receive orders inside the application and move them from new to preparing, ready and served."],
  ["QR", "A QR code for every dining table", "Create tables, download their QR codes, and receive dine-in orders linked to the right table."],
];
function Arrow() { return <span aria-hidden="true">↗</span>; }

export default function Landing() {
  const {lang,setLang,t}=useLandingLanguage();
  const [business,setBusiness]=useState({name:DEFAULT_BRAND,logo_url:''});
  const BRAND=business.name;
  useEffect(()=>{api('platform-branding').then(setBusiness).catch(()=>{});},[]);
  const [plans,setPlans]=useState([]),[plansError,setPlansError]=useState('');
  useEffect(()=>{api('plans').then(setPlans).catch(()=>setPlansError(t("Pricing is unavailable. Contact us for current plans.")));},[]);
  const [form, setForm] = useState({ name: "", phone: "", message: "" });
  const [contactSettings, setContactSettings] = useState({ administration_email: "", mobile_phone: "", whatsapp_number: WHATSAPP });
  const [contactSettingsError, setContactSettingsError] = useState("");
  const [status, setStatus] = useState(null);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    api("contact-settings").then(setContactSettings).catch(error => setContactSettingsError(error.message));
  }, []);
  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    setStatus(null);
    if (event.nativeEvent.submitter?.value !== "whatsapp") {
      setSending(true);
      try {
        await api("lead", "POST", form);
        setStatus({ ok: t("Thanks! Your contact request has been sent. We’ll be in touch soon.") });
        setForm({ name: "", phone: "", message: "" });
      } catch (error) {
        setStatus({ error: error.message });
      } finally { setSending(false); }
      return;
    }
    const text = `Hi ${BRAND}, I’d like to know more about your QR menu service.\n\nName: ${form.name.trim()}\nPhone / WhatsApp: ${form.phone.trim()}\nBusiness and message: ${form.message.trim() || "I’d like to book a free demo."}`;
    window.location.assign(wa(contactSettings.whatsapp_number, text));
  };
  return (
    <div className="landing" dir={lang==='ar'?'rtl':'ltr'}>
      <header className="landing-header"><nav className="wrap landing-nav" aria-label={t("Main navigation")}>
        <Link to="/" className="landing-logo">{business.logo_url?<img className="landing-business-logo" src={business.logo_url} alt=""/>:<span className="brand-mark" aria-hidden="true">✳</span>}{BRAND}<span className="brand-dot">.</span></Link>
        <div className="landing-links"><button type="button" className="landing-language" aria-label={lang==='ar'?'Switch to English':'التبديل إلى العربية'} onClick={()=>setLang(lang==='ar'?'en':'ar')}>{lang==='ar'?'English':'العربية'}</button><a href="#how">{t("How it works")}</a><a href="#features">{t("Features")}</a><a href="#pricing">{t("Pricing")}</a><a className="landing-button small" href="#contact">{t("Let’s talk")} <Arrow /></a></div>
      </nav></header>
      <main>
        <section className="wrap landing-hero">
          <div className="hero-copy"><span className="eyebrow"><span className="status-dot" />{t("YOUR MENU. YOUR WAY.")}</span>
            <h1>{t("A little scan.")}<br />{t("A whole new")}<br /><em>{t("way to order.")}</em></h1>
            <p>{t("Beautiful digital menus. Effortless ordering. Exceptional customer experiences. Designed for every café, restaurant, and retail store.")}</p>
            <div className="business-types" aria-label={t("Made for your business")}><span>{t("Restaurants")}</span><span>{t("Cafés")}</span><span>{t("Retail Stores")}</span></div>
            <div className="hero-actions"><a className="landing-button" href="#contact">{t("Get started")} <Arrow /></a><a className="text-link" href="/r/menu-qr/#/menu">{t("Explore the live menu")} <Arrow /></a></div>
            <div className="hero-note"><span aria-hidden="true">✓</span>{t("No app downloads")} <span className="note-divider" />{t("Three menu experiences")}</div>
          </div>
          <div className="experience-preview" aria-label={t("Preview of a digital menu and ordering")}>
            <div className="preview-caption"><span className="status-dot" />{t("SIMPLE. DELUXE. ORDERING.")}<span>01 / 03</span></div>
            <div className="preview-phone"><div className="phone-top"><span>{t("THE DINING EXPERIENCE")}</span><span>•••</span></div><div className="phone-cover"><span>{t("Freshly made. Simply ordered.")}</span><h2>{t("Good food.")}<br /><em>{t("Great company.")}</em></h2><span className="preview-table">{t("Dine in · Table 08")}</span></div><div className="phone-menu"><div><b>{t("The house favorites")}</b><span>{t("Made for your appetite")}</span></div>{[["01", t("Garden bowl"), t("Fresh greens, avocado, citrus"), "$12"], ["02", t("House burger"), t("Grilled beef, our signature sauce"), "$16"]].map(([n,name,desc,price]) => <div className="preview-dish" key={n}><span className="dish-number">{n}</span><div><b>{t(name)}</b><small>{t(desc)}</small></div><strong>{price}</strong></div>)}<div className="preview-checkout"><span>{t("2 items · $28.00")}</span><b>{t("Place order ↗")}</b></div><div className="preview-wa">{t("Or send your order via WhatsApp ↗")}</div></div></div>
            <div className="preview-qr"><QRCodeSVG value={new URL('/r/menu-qr/#/menu',window.location.origin).href} size={82} marginSize={1} /><div><b>{t("Meet your new menu.")}</b><span>{t("Scan to explore the live menu")}</span><a href="/r/menu-qr/#/menu">{t("Open menu ↗")}</a></div></div>
          </div>
        </section>
        <div className="benefit-strip"><div className="wrap"><span>{t("Whatever you serve. Whatever you sell.")}</span><span>{t("Arabic & English")}</span><span>{t("Instant price updates")}</span><span>{t("WhatsApp + in-app orders")}</span></div></div>
        <section className="wrap landing-section" id="how"><div className="section-heading"><div><span className="eyebrow">{t("LESS WORK. MORE ORDERS.")}</span><h2>{t("Online in three simple steps.")}</h2></div><p>{t("You bring the menu.")}<br />{t("We handle the setup.")}</p></div>
          <div className="steps-grid">{steps.map(([number, title, description]) => <article className="step-card" key={number}><span className="step-number">{number}</span><h3>{t(title)}</h3><p>{t(description)}</p></article>)}</div>
        </section>
        <section className="wrap landing-section feature-section" id="features">
          <div className="section-heading"><div><span className="eyebrow">{t("EVERYTHING INCLUDED")}</span><h2>{t("More than a menu link.")}</h2></div><p>{t("Useful tools for your team.")}<br />{t("A smoother experience for guests.")}</p></div>
          <div className="features-grid">{features.map(([icon, title, description]) => (
            <article className="feature-card" key={title}><span className="feature-icon" aria-hidden="true">{icon}</span><h3>{t(title)}</h3><p>{t(description)}</p></article>
          ))}</div>
        </section>
        <PublicPlans plans={plans} error={plansError} whatsapp={contactSettings.whatsapp_number} lang={lang} t={t}/>
        <section className="wrap landing-section faq-layout"><div><span className="eyebrow">{t("GOOD QUESTIONS")}</span><h2>{t("A few things")}<br />{t("you might wonder.")}</h2></div><div className="faq-list">{faq.map(([question, answer]) => <details key={question}><summary>{t(question)}<span aria-hidden="true">+</span></summary><p>{t(answer)}</p></details>)}</div></section>
        <section className="contact-section" id="contact"><div className="wrap contact-layout"><div><span className="eyebrow">{t("LET’S GET YOU STARTED")}</span><h2>{t("Your menu.")}<br />{t("Ready for")}<br /><em>{t("what’s next.")}</em></h2><p>{t("Tell us a little about your business. We’ll help you get it online.")}</p><a className="text-link" href={wa(contactSettings.whatsapp_number, `Hi ${BRAND}, I’d like to learn more.`)}>{t("Or chat with us directly")} <Arrow /></a><div className="contact-channel-links">{contactSettings.administration_email && <a href={`mailto:${contactSettings.administration_email}`}>{t("Email administration ·")} {contactSettings.administration_email}</a>}{contactSettings.mobile_phone && <a href={`tel:${contactSettings.mobile_phone.replace(/[^\d+]/g, "")}`}>{t("Call mobile ·")} {contactSettings.mobile_phone}</a>}</div>{contactSettingsError && <p className="contact-settings-error" role="alert">{t("Contact details could not be loaded. You can still send a contact request using the form.")}</p>}</div>
          <form className="contact-form" onSubmit={submit}><h3>{t("Let’s talk about your business.")}</h3><label htmlFor="contact-name">{t("Your name")}<input id="contact-name" autoComplete="name" required pattern=".*\S.*" placeholder={t("Alex Haddad")} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label><label htmlFor="contact-phone">{t("Phone / WhatsApp")}<input id="contact-phone" type="tel" autoComplete="tel" required pattern=".*\S.*" placeholder="+961 70 123 456" value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label><label htmlFor="contact-message">{t("Business and message")} <span className="optional">{t("(optional)")}</span><textarea id="contact-message" rows="3" placeholder={t("Your restaurant, café or retail store and how we can help…")} value={form.message} onChange={event => setForm({ ...form, message: event.target.value })} /></label><div className="contact-actions"><button className="landing-button" type="submit" name="channel" value="contact" disabled={sending}>{sending ? t("Sending...") : t("Send contact request")} <Arrow /></button><button className="landing-button whatsapp-option" type="submit" name="channel" value="whatsapp" disabled={sending}>{t("Send to WhatsApp")} <Arrow /></button></div><p className="form-note">{t("Send a request here, or open WhatsApp with your details and tap Send.")}</p>{status && <div role={status.error ? "alert" : "status"} className={status.error ? "msg err" : "msg"}>{status.error || status.ok}</div>}</form>
        </div></section>
      </main>
      <footer className="landing-footer"><div className="wrap"><Link className="landing-logo" to="/">{BRAND}.</Link><span>© {new Date().getFullYear()} {BRAND}{t(". Made for better service.")}</span><div><a href={wa(contactSettings.whatsapp_number, `Hello ${BRAND}`)}>{t("WhatsApp")} <Arrow /></a><Link to="/admin">{t("Admin")}</Link></div></div></footer>
    </div>
  );
}
