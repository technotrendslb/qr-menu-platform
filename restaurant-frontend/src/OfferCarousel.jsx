import {useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {img} from './api';
import './offer-carousel.css';

export default function OfferCarousel({offers=[],cover,children,local,t,lang='en'}) {
 const track=useRef(null),[active,setActive]=useState(0);
 const count=offers.length+1;
 const go=index=>{const el=track.current;if(!el)return;const next=(index+count)%count;el.scrollTo({left:next*el.clientWidth,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
 return <section className="hero-carousel" aria-label={t('Restaurant and offers','\u0627\u0644\u0645\u0637\u0639\u0645 \u0648\u0627\u0644\u0639\u0631\u0648\u0636')} aria-roledescription="carousel">
  <div className="hero-slide-track" ref={track} dir="ltr" onScroll={()=>{const el=track.current;setActive(Math.max(0,Math.min(Math.round(el.scrollLeft/el.clientWidth),count-1)));}}>
   <div className="hero-slide hero-welcome-slide" dir={lang==='ar'?'rtl':'ltr'} aria-roledescription="slide" aria-label={'1 / '+count}>
    {cover&&<img className="hero-slide-image" src={cover} alt="" fetchPriority="high"/>}
    <div className="hero-slide-content">{children}</div>
   </div>
   {offers.map((offer,index)=><article className="hero-slide hero-promotion-slide" key={offer.id} dir={lang==='ar'?'rtl':'ltr'} aria-roledescription="slide" aria-label={(index+2)+' / '+count}>
    {(offer.image||cover)&&<img className="hero-slide-image" src={offer.image?img(offer.image):cover} alt="" loading="lazy"/>}
    <div className="hero-slide-content"><div className="hero-promotion-copy"><span>{t('SPECIAL OFFER','\u0639\u0631\u0636 \u062e\u0627\u0635')}</span><h2>{local('offer',offer,'title')}</h2>{local('offer',offer,'description')&&<p>{local('offer',offer,'description')}</p>}</div></div>
   </article>)}
  </div>
  {count>1&&<div className="hero-carousel-controls"><div className="hero-slide-dots" dir="ltr" aria-label={t('Choose a slide','\u0627\u062e\u062a\u0631 \u0634\u0631\u064a\u062d\u0629')}>
   <button type="button" aria-label={t('Show restaurant cover','\u0639\u0631\u0636 \u063a\u0644\u0627\u0641 \u0627\u0644\u0645\u0637\u0639\u0645')} aria-current={active===0?'true':undefined} onClick={()=>go(0)}><span/></button>
   {offers.map((offer,index)=><button type="button" key={offer.id} aria-label={t('Show offer ','\u0639\u0631\u0636 ')+(index+1)+': '+local('offer',offer,'title')} aria-current={active===index+1?'true':undefined} onClick={()=>go(index+1)}><span/></button>)}
  </div><span className="hero-slide-count" aria-live="polite">{String(active+1).padStart(2,'0')} / {String(count).padStart(2,'0')}</span><div className="hero-slide-arrows" dir="ltr"><button type="button" aria-label={t('Previous slide','\u0627\u0644\u0634\u0631\u064a\u062d\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629')} onClick={()=>go(active-1)}><ChevronLeft/></button><button type="button" aria-label={t('Next slide','\u0627\u0644\u0634\u0631\u064a\u062d\u0629 \u0627\u0644\u062a\u0627\u0644\u064a\u0629')} onClick={()=>go(active+1)}><ChevronRight/></button></div></div>}
 </section>;
}
