const scopedKey = key => {
  const tenant = typeof window === 'undefined' ? '' : window.location.pathname.match(/^\/r\/[a-z0-9-]+/)?.[0];
  return tenant ? key + ':' + tenant : key;
};
﻿export function readSession(key, fallback) {
  try { const value=JSON.parse(sessionStorage.getItem(scopedKey(key))); return value ?? fallback; } catch { return fallback; }
}
export function writeSession(key,value) { try { sessionStorage.setItem(scopedKey(key),JSON.stringify(value)); window.dispatchEvent(new Event('restaurant-session-change')); } catch { /* Keep the menu usable when browser storage is disabled. */ } }
export function sessionCart() {
 const saved=readSession('restaurant.cart',{});
 if(!saved || typeof saved!=='object' || Array.isArray(saved))return {};
 return Object.fromEntries(Object.entries(saved).filter(([id,qty])=>/^\d+(?::\d+)?$/.test(id) && Number.isInteger(qty) && qty>0 && qty<=99));
}
export function sessionOrders() {
 const saved=readSession('restaurant.orders',[]);
 return Array.isArray(saved)?saved.filter(o=>o && Number.isFinite(o.total) && Array.isArray(o.items) && o.items.every(i=>i && typeof i.name==='string' && Number.isFinite(i.price) && Number.isInteger(i.quantity))):[];
}
