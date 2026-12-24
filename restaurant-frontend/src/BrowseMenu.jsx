import OfferCarousel from './OfferCarousel';
import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowDown,ArrowRight,ArrowUp,Check,ChevronDown,Clock,Download,MapPin,Menu,MessageCircle,Phone,Search,Utensils,X} from 'lucide-react';
import {img,tenantBase} from './api';
import {useWebsite} from './Website';
import {ItemLabels,ItemPrice,MenuIcon} from './MenuIcons';
import './browse-menu.css';

const normalize=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().trim();

export default function BrowseMenu({data}) {
 const {settings,menuData,lang,setLang,t}=useWebsite();
 const d=data||menuData;
 const [search,setSearch]=useState(''),[active,setActive]=useState(''),[selected,setSelected]=useState({}),[menuOpen,setMenuOpen]=useState(false);
 const shortcutRef=useRef(null),searchRef=useRef(null);
 const s={...settings,...d?.settings},deluxe=s.menu_plan==='deluxe',cur=s.currency||'$';
 const name=lang==='ar'?s.name_ar||s.name:s.name;
 const text=key=>s[key+'_'+lang]||s[key+'_en']||s[key+'_ar']||'';
 const local=(kind,item,field='name')=>lang==='ar'?s[kind+'_'+item.id+'_'+field+'_ar']||item[field]:item[field];
 const query=normalize(search);
 const cats=(d?.categories||[]).map(c=>({...c,items:c.items.filter(i=>normalize([local('item',i),local('item',i,'description'),local('cat',c),...(i.labels||[]).map(l=>l.name)].join(' ')).includes(query))})).filter(c=>c.items.length);
 const visibleActive=cats.some(c=>String(c.id)===String(active))?active:cats[0]?.id;
 const count=cats.reduce((total,c)=>total+c.items.length,0);
 const featured=(d?.categories||[]).flatMap(c=>c.items).filter(i=>i.labels?.some(l=>l.icon==='chef'||l.icon==='star')).slice(0,3);
 const phone=String(s.contact_phone||s.whatsapp||'').replace(/[^\d+]/g,'');
 const whatsapp=String(s.whatsapp||'').replace(/\D/g,'');
 const address=text('address')||s.address;
 const directions=address?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address):'';
 const goTo=id=>{setMenuOpen(false);document.getElementById(id)?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});};
 useEffect(()=>{
  if(!menuOpen)return;
  const close=e=>{if(e.type==='keydown'){if(e.key==='Escape'){setMenuOpen(false);shortcutRef.current?.querySelector('.browse-menu-button')?.focus();}}else if(!shortcutRef.current?.contains(e.target))setMenuOpen(false);};
  document.addEventListener('keydown',close);document.addEventListener('pointerdown',close);
  return()=>{document.removeEventListener('keydown',close);document.removeEventListener('pointerdown',close);};
 },[menuOpen]);
 useEffect(()=>{
  const observer=new IntersectionObserver(entries=>{const entry=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];if(entry)setActive(entry.target.dataset.category);},{rootMargin:'-145px 0px -50% 0px',threshold:0});
  document.querySelectorAll('[data-category]').forEach(section=>observer.observe(section));
  return()=>observer.disconnect();
 },[d,search,lang]);
 if(!d)return <div className="browse-load-state" role="status">{t('Loading menu...','جار تحميل القائمة...')}</div>;
 const renderPrice=i=>{const size=i.sizes?.find(size=>Number(size.id)===Number(selected[i.id]));return <ItemPrice price={size?.price??i.price} currency={cur} unit={i.unit} from={!!i.sizes?.length&&!size}/>;};
 const contacts=<>{phone&&<a className="browse-contact-button" href={'tel:'+phone}><Phone/>{t('Call','اتصل')}</a>}{directions&&<a className="browse-contact-button" href={directions} target="_blank" rel="noreferrer"><MapPin/>{t('Directions','الاتجاهات')}</a>}{whatsapp&&<a className="browse-contact-button" href={'https://wa.me/'+whatsapp} target="_blank" rel="noreferrer"><MessageCircle/>WhatsApp</a>}</>;
 return <div className={'browse-menu '+(deluxe?'browse-deluxe':'browse-simple')} dir={lang==='ar'?'rtl':'ltr'}>
  <header className="browse-hero hero-slideshow">
   <div className="browse-topbar">
    <div className="browse-shortcut-wrap" ref={shortcutRef}>
     <Link className="browse-home" to="/" aria-label={t('Restaurant home','الرئيسية')} title={t('Restaurant home','الرئيسية')}>{s.logo?<img src={img(s.logo)} alt=""/>:<Utensils/>}</Link>
     <button className="browse-menu-button" type="button" aria-expanded={menuOpen} aria-controls="browse-shortcuts" onClick={()=>setMenuOpen(open=>!open)}>{menuOpen?<X/>:<Menu/>}{t('Menu','القائمة')}<ChevronDown className={menuOpen?'is-open':''}/></button>
     {menuOpen&&<nav className="browse-shortcuts" id="browse-shortcuts" aria-label={t('Menu navigation','التنقل في القائمة')}>
      <span>{name}</span>
      {(d.categories||[]).filter(c=>c.items.length).map(c=><button key={c.id} type="button" onClick={()=>{setSearch('');requestAnimationFrame(()=>goTo('browse-category-'+c.id));}}>{local('cat',c)}<ArrowRight/></button>)}
      <button type="button" onClick={()=>goTo('browse-contact')}>{t('Opening hours & contact','ساعات العمل والتواصل')}<Clock/></button>
      {s.menu_file&&<a href={img(s.menu_file)} target="_blank" rel="noreferrer">{t('PDF menu','قائمة PDF')}<Download/></a>}
     </nav>}
    </div>
    <div className="browse-language" role="group" aria-label={t('Language','اللغة')}><button type="button" aria-label="English" aria-pressed={lang==='en'} onClick={()=>setLang('en')}>EN</button><button type="button" aria-label="العربية" aria-pressed={lang==='ar'} onClick={()=>setLang('ar')}>AR</button></div>
   </div>
   <OfferCarousel offers={d.offers||[]} cover={s.cover?img(s.cover):tenantBase+'/menu-photos/cover.jpg'} local={local} t={t} lang={lang}>
   <div className="browse-hero-copy">
    <span className="browse-kicker"><span/>{t('WELCOME TO OUR TABLE','أهلاً بكم على مائدتنا')}<span/></span>
    <h1>{name||t('Our menu','قائمتنا')}</h1>
    <p>{text('intro')||t('Freshly prepared. Made to be enjoyed.','نحضّر طازجاً لتستمتعوا بكل لقمة.')}</p>
    {address&&<span className="browse-hero-location"><MapPin/>{address}</span>}
    <div className="browse-hero-actions"><button className="browse-primary" type="button" onClick={()=>goTo('browse-categories')}>{t('View menu','عرض القائمة')}<ArrowDown/></button>{contacts}</div>
   </div>
   </OfferCarousel>
  </header>
  {!query&&text('about')&&<section className="browse-story" id="browse-about"><span className="browse-kicker">{t('A LITTLE ABOUT US','قليل عنا')}</span><p>{text('about')}</p></section>}
  {!query&&deluxe&&featured.length>0&&<section className="browse-featured" aria-label={t('Special','العروض الخاصة')}><div className="browse-section-title"><div><span className="browse-kicker">{t('FROM OUR KITCHEN','من مطبخنا')}</span><h2>{t('Special','العروض الخاصة')}</h2></div></div><div className="browse-featured-track">
   {featured.map(i=><article key={'item-'+i.id}>{i.image?<img src={img(i.image)} alt={local('item',i)} loading="lazy"/>:<div className="browse-featured-placeholder" aria-hidden="true"><MenuIcon name="chef"/></div>}<div><ItemLabels labels={i.labels}/><h3>{local('item',i)}</h3>{i.description&&<p>{local('item',i,'description')}</p>}{renderPrice(i)}</div></article>)}
  </div></section>}
  <div className="browse-toolbar" id="browse-categories"><div className="browse-toolbar-inner">
   <nav className="browse-category-tabs" aria-label={t('Menu categories','فئات القائمة')}>{cats.map(c=><button key={c.id} type="button" aria-pressed={String(visibleActive)===String(c.id)} onClick={()=>{setActive(c.id);goTo('browse-category-'+c.id);}}>{local('cat',c)}</button>)}</nav>
   <div className="browse-search"><Search aria-hidden="true"/><input ref={searchRef} type="search" aria-label={t('Search menu','ابحث في القائمة')} placeholder={t('Search dishes, ingredients...','ابحث عن طبق أو مكون...')} value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button type="button" title={t('Clear search','مسح البحث')} aria-label={t('Clear search','مسح البحث')} onClick={()=>{setSearch('');searchRef.current?.focus();}}><X/></button>}</div>
  </div></div>
  <main className="browse-content">
   <div className="browse-menu-summary"><span className="browse-kicker">{t('THE MENU','القائمة')}</span><span aria-live="polite">{query?t(count+' dishes found',count+' أصناف مطابقة'):t(count+' dishes',count+' أصناف')}</span></div>
   {cats.map(c=><section key={c.id} id={'browse-category-'+c.id} data-category={c.id}><div className="browse-section-title"><h2>{local('cat',c)}</h2><span>{String(c.items.length).padStart(2,'0')}</span></div><div className="browse-dishes">{c.items.map(i=><article className="browse-dish" key={i.id}>
    <div className="browse-dish-body"><div className="browse-dish-top"><h3>{local('item',i)}</h3>{renderPrice(i)}</div>{i.description&&<p>{local('item',i,'description')}</p>}<ItemLabels labels={i.labels}/>{!!i.sizes?.length&&<div className="browse-size-options" role="group" aria-label={t('Size for ','حجم ')+local('item',i)}>{i.sizes.map(size=><button type="button" key={size.id} aria-pressed={Number(selected[i.id])===Number(size.id)} onClick={()=>setSelected(current=>({...current,[i.id]:Number(current[i.id])===Number(size.id)?'':size.id}))}><MenuIcon name={size.icon}/><span>{size.name}<small>{cur}{Number(size.price).toFixed(2)}</small></span>{Number(selected[i.id])===Number(size.id)&&<Check/>}</button>)}</div>}</div>
    {deluxe&&i.image&&<img className="browse-dish-photo" src={img(i.image)} alt={local('item',i)} loading="lazy"/>}
   </article>)}</div></section>)}
   {!cats.length&&<div className="browse-empty"><Search/><h2>{t('No dishes found','لم نجد أصنافاً')}</h2><p>{t('Try another dish, ingredient or category.','جرّب طبقاً أو مكوناً أو فئة أخرى.')}</p>{search&&<button type="button" className="browse-primary" onClick={()=>setSearch('')}>{t('Clear search','مسح البحث')}<X/></button>}</div>}
  </main>
  <footer className="browse-footer" id="browse-contact"><div className="browse-footer-inner">
   <div className="browse-footer-brand">{s.logo?<img src={img(s.logo)} alt=""/>:<Utensils/>}<h2>{name}</h2><p>{text('intro')}</p></div>
   <div className="browse-contact-columns">{text('hours')&&<section><h3><Clock/>{t('Opening hours','ساعات العمل')}</h3><p>{text('hours')}</p></section>}{address&&<section><h3><MapPin/>{t('Find us','موقعنا')}</h3><p>{address}</p><a href={directions} target="_blank" rel="noreferrer">{t('Get directions','احصل على الاتجاهات')}<ArrowRight/></a></section>}<section><h3><MessageCircle/>{t('Get in touch','تواصل معنا')}</h3>{phone&&<a href={'tel:'+phone} dir="ltr">{s.contact_phone||s.whatsapp}</a>}{s.contact_email&&<a href={'mailto:'+s.contact_email}>{s.contact_email}</a>}{whatsapp&&<a href={'https://wa.me/'+whatsapp} target="_blank" rel="noreferrer">WhatsApp<ArrowRight/></a>}{s.menu_file&&<a href={img(s.menu_file)} target="_blank" rel="noreferrer">{t('PDF menu','قائمة PDF')}<Download/></a>}</section></div>
   <div className="browse-footer-bottom"><span>{t('Please tell our team about any allergies before ordering.','يرجى إبلاغ فريقنا بأي حساسية قبل الطلب.')}</span><button type="button" onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}>{t('Back to top','العودة للأعلى')}<ArrowUp/></button></div>
  </div></footer>
 </div>;
}
