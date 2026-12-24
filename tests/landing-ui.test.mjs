import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server.js';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
let language=null;
globalThis.localStorage={getItem:()=>language};
globalThis.window={location:{origin:'http://localhost:3000'}};
const vite=await createServer({root:fileURLToPath(new URL('../super-admin',import.meta.url)),server:{middlewareMode:true},appType:'custom'});
try{
 const {default:Landing}=await vite.ssrLoadModule('/src/pages/Landing.jsx');
 const {default:Plans}=await vite.ssrLoadModule('/src/pages/PublicPlans.jsx');
 const {translateLanding}=await vite.ssrLoadModule('/src/landing-i18n.js');
 const render=()=>renderToStaticMarkup(React.createElement(StaticRouter,{location:'/'},React.createElement(Landing)));
 const arabic=render();
 assert.ok(arabic.includes('dir="rtl"'));
 assert.ok(arabic.includes('متاجر التجزئة'));
 assert.ok(arabic.includes('لغات وعملات تناسب عملاءك'));
 language='en';
 const english=render();
 assert.ok(english.includes('dir="ltr"'));
 assert.ok(english.includes('Retail Stores'));
 assert.ok(!english.includes('Shops &amp; more'));
 const plans=['simple','deluxe','ordering'].map(code=>({code,name:{simple:'Simple',deluxe:'Deluxe',ordering:'Ordering'}[code],description:'',annual_price:60,ordering:code==='ordering'}));
 for(const lang of ['en','ar']){
  const html=renderToStaticMarkup(React.createElement(Plans,{plans,lang,t:value=>translateLanding(value,lang),whatsapp:'96170000000'}));
  const deluxe=html.match(/<article class="public-plan-card plan-deluxe">([\s\S]*?)<\/article>/)[1];
  assert.ok(!deluxe.includes('mini-order-button'));
  assert.ok(deluxe.includes(lang==='ar'?'العروض الخاصة':'Special'));
  assert.equal((html.match(/class="mini-order-button"/g)||[]).length,1);
 }
 console.log('PASS: Arabic homepage default, English retail-store copy, translated features and browse-only Deluxe pricing');
}finally{await vite.close();}
