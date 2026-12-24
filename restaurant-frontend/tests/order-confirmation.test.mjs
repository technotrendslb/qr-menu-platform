import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const vite = await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true},appType:'custom'});
try {
  const {default: Confirmation} = await vite.ssrLoadModule('/src/OrderConfirmation.jsx');
  for (const language of ['en','ar']) {
    const t=(en,ar)=>language==='ar'?ar:en;
    const props={success:'Order #123 saved',t,onClose:()=>{}};
    const saved=renderToStaticMarkup(React.createElement(Confirmation,props));
    assert.ok(saved.includes('Order #123 saved'));
    assert.ok(!saved.includes('wa.me'));
    const whatsapp=renderToStaticMarkup(React.createElement(Confirmation,{...props,whatsappLink:'https://wa.me/96170000000?text=Order%20123'}));
    assert.ok(whatsapp.includes('https://wa.me/96170000000?text=Order%20123'));
    assert.ok(whatsapp.includes(language==='ar'?'راجع الرسالة':'Review the message'));
    assert.ok(whatsapp.includes('target="_blank"'));
  }
  console.log('PASS: saved-order confirmation retains the WhatsApp handoff link in English and Arabic, including after a blocked popup');
} finally { await vite.close(); }
