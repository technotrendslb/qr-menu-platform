import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';
import { createServer } from 'vite';
let language='en';
globalThis.localStorage={getItem:key=>key==='language'?language:null};
globalThis.location={origin:'http://localhost:5173',pathname:'/'};
const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true},appType:'custom'});
try {
 const {Tables}=await server.ssrLoadModule('/src/Admin.jsx');
 const {WebsiteProvider}=await server.ssrLoadModule('/src/Website.jsx');
 const initialMenu={settings:{name:'Test restaurant',menu_plan:'ordering'},categories:[],offers:[]};
 const render=tables=>renderToStaticMarkup(React.createElement(StaticRouter,{location:'/admin'},React.createElement(WebsiteProvider,{initialMenu},React.createElement(Tables,{d:{tables},reload:()=>{}}))));
 const loading=renderToStaticMarkup(React.createElement(StaticRouter,{location:'/menu'},React.createElement(WebsiteProvider,null,React.createElement('div',null,'Unconfigured menu'))));
 assert.ok(loading.includes('Opening your menu'));
 assert.ok(!loading.includes('Unconfigured menu'));
 assert.ok(!loading.includes('site-nav'));
 for (language of ['en','ar']) {
  const html=render([{id:7,name:'Patio',is_active:1},{id:8,name:'Hidden table',is_active:0}]);
  assert.ok(html.includes('Patio'));
  assert.ok(!html.includes('Hidden table'));
  assert.ok(html.includes(language==='ar'?'تنزيل رمز الطاولة':'Download table QR'));
  assert.ok(html.includes(language==='ar'?'تعطيل الطاولة':'Deactivate table'));
  assert.ok(render([]).includes(language==='ar'?'لا توجد طاولات':'No tables yet'));
 }
 console.log('PASS: populated, inactive and empty Tables views render in English and Arabic');
} finally {await server.close();}
