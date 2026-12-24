import { q, run } from './database.js';

const defaultFeatures = {"simple":["Clean text menu & category navigation","Prices per piece, cup, kg and more","Item labels and size icons","Shareable menu link & QR code"],"deluxe":["Photo menu & your business branding","Chef selections & special offers","Item labels, size icons & clear prices","Arabic / English menu"],"ordering":["Everything in the Deluxe menu","In-app & WhatsApp ordering","Table QR codes & order dashboard","Customer receipts & order status"]};
export const planCodes = ['simple', 'deluxe', 'ordering'];
export async function getPlans() {
  return (await q('SELECT code,name,description,annual_price,sort_order,features FROM menu_plans ORDER BY sort_order')).map(plan => ({...plan, features:plan.features ? JSON.parse(plan.features) : defaultFeatures[plan.code], annual_price:Number(plan.annual_price), ordering:plan.code==='ordering'}));
}
export async function getPlan(code) {
  return (await getPlans()).find(plan=>plan.code===code);
}
export async function savePlan(code, body) {
  if (!planCodes.includes(code)) throw new Error('Unknown menu plan');
  const name=String(body.name||'').trim(), description=String(body.description||'').trim(), price=Number(body.annual_price);
  if (!name || name.length>80 || description.length>500 || !Number.isFinite(price) || price<0 || price>99999999.99) throw new Error('Enter a plan name, description (500 characters maximum), and a valid annual price');
  const features = body.features ?? (await getPlan(code)).features;
  if (!Array.isArray(features) || features.length !== 4 || features.some(f=>typeof f !== 'string' || !f.trim() || f.trim().length>160)) throw new Error('Enter exactly four features, each between 1 and 160 characters');
  await run('UPDATE menu_plans SET name=?,description=?,annual_price=?,features=? WHERE code=?',[name,description,price,JSON.stringify(features.map(f=>f.trim())),code]);
  return getPlan(code);
}
