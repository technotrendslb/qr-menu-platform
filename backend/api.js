import { init, q, run, transaction, closeDatabase, connectionOptions, masterName } from "./database.js";
import { provision, removeTenant } from "./tenants.js";
export { closeDatabase };
import { Readable } from 'node:stream';
import { createDatabaseBackup } from './database-backup.js';
import crypto from "node:crypto";
import { emailApi, customerEvent } from './email-service.js';
import { MailError } from './gmail.js';
import { emailRestaurantLogin, resetCustomerPassword } from './restaurant-login-email.js';
import { getContactSettings, saveContactSettings } from './contact-settings.js';
import { getPlans, getPlan, savePlan } from './plans.js';
import {getPlatformBranding,savePlatformBranding} from './platform-branding.js';
import {expenseBills} from './expense-bills.js';

const SECRET = process.env.JWT_SECRET || "";
const validSecret = Boolean(SECRET && SECRET !== "dev-secret-change-me");

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const validUrl = (value) => {
  try {
    const url = new URL(String(value || "").trim());
    const localHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
    const secure = url.protocol === "https:" || (url.protocol === "http:" && localHost);
    return secure && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};
const slugBase = (value) => {
  const name = String(value || "");
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100)
    .replace(/-+$/g, "");
  return slug || `restaurant-${crypto.createHash("sha256").update(name.normalize("NFKC").trim().toLowerCase()).digest("hex").slice(0, 10)}`;
};
const validIsoDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3]);
};
const validRestaurantName = (value) =>
  value.length > 0 && value.length <= 255 && !/[\u0000-\u001f\u007f]/.test(value) && /[\p{L}\p{N}]/u.test(value);
const validContactFields = (body) => {
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").trim();
  const email = String(body.email || "").trim();
  if (name.length > 120 || phone.length > 40 || email.length > 254) return "Contact details exceed the allowed length";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid contact email";
  return null;
};

const sign = () => {
  if (!validSecret) throw new Error("JWT_SECRET is not configured");
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 7 * 864e5 })).toString("base64url");
  return `${payload}.${crypto.createHmac("sha256", SECRET).update(payload).digest("base64url")}`;
};
const verify = (token = "") => {
  if (!validSecret) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url")).exp > Date.now(); }
  catch { return false; }
};
const same = (a, b) =>
  crypto.timingSafeEqual(crypto.createHash("sha256").update(a).digest(), crypto.createHash("sha256").update(b).digest());

export default async (req) => {
  try {
    await init();
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
    const method = req.method;
    const body = method === "POST" || method === "PUT" ? await req.json().catch(() => ({})) : {};

    if (path[0] === "login" && method === "POST") {
      if (!validSecret) return json({ error: "Admin authentication is not configured. Set a random JWT_SECRET in the server environment." }, 503);
      const password = process.env.ADMIN_PASSWORD;
      if (!password || !same(String(body.password || ""), password)) return json({ error: "Wrong password" }, 401);
      return json({ token: sign() });
    }

    if (path[0] === 'password-reset') return json({error:'Customer passwords are reset by Super Admin from the customer directory.'},404);

    if (path[0] === 'contact-settings' && path.length === 1 && method === 'GET') return json(await getContactSettings());
    if (path[0] === 'plans' && path.length === 1 && method === 'GET') return json(await getPlans());
    if(path[0]==='platform-branding'&&path.length===1&&method==='GET')return json(await getPlatformBranding());

    if (path[0] === "lead" && method === "POST") {
      const name = String(body.name || "").trim();
      const phone = String(body.phone || "").trim();
      const message = String(body.message || "").trim();
      if (!name || !phone || name.length > 120 || phone.length > 40 || message.length > 2000)
        return json({ error: "Enter a name and phone number; message must be 2000 characters or fewer" }, 400);
      await run("INSERT INTO leads(name,phone,message) VALUES(?,?,?)", [name, phone, message]);
      return json({ ok: true });
    }

    if (!verify((req.headers.get("authorization") || "").slice(7))) return json({ error: "Unauthorized" }, 401);
    if (path[0] === 'backup' && path.length === 2 && path[1] === 'master' && method === 'GET') {
      try {
        const { filename, stream } = await createDatabaseBackup(connectionOptions, masterName, 'qr-menu-platform-master');
        return new Response(Readable.toWeb(stream), {
          headers: {
            'Content-Type': 'application/sql; charset=utf-8',
            'Content-Disposition': `attachment; filename="${filename}"`,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      } catch (error) {
        console.error('Master database backup failed:', error.message);
        return json({ error: 'The master database backup could not be created. Check the server logs.' }, 500);
      }
    }
    if(path[0]==='platform-branding'&&path.length===1&&method==='PUT'){
      try{return json(await savePlatformBranding(body));}catch(error){if(error.message.startsWith('Enter a')||error.message.startsWith('Upload a'))return json({error:error.message},400);throw error;}
    }
    if (path[0] === 'plans' && path.length === 2 && method === 'PUT') {
      try { return json(await savePlan(path[1],body)); }
      catch(error) { if(error.message.startsWith('Enter a plan') || error.message.startsWith('Enter exactly four features') || error.message==='Unknown menu plan') return json({error:error.message},400); throw error; }
    }
    if (path[0] === 'contact-settings' && path.length === 1 && method === 'PUT') {
      try { return json(await saveContactSettings(body)); }
      catch (error) {
        if (error.message === 'Enter valid mobile and WhatsApp numbers') return json({ error: error.message }, 400);
        throw error;
      }
    }
    if(path[0]==='email'){
      const result=await emailApi(path,method,body);
      if(result.cookie){const response=json({url:result.url});response.headers.set('set-cookie',result.cookie);return response;}
      return json(result);
    }
    if(path[0]==='dashboard'&&method==='GET'){
      const [finance]=await q("SELECT (SELECT COALESCE(SUM(amount),0) FROM payments) revenue,(SELECT COALESCE(SUM(amount),0) FROM expenses) expenses,(SELECT COALESCE(SUM(amount),0) FROM payments WHERE YEAR(paid_at)=YEAR(CURRENT_DATE) AND MONTH(paid_at)=MONTH(CURRENT_DATE)) month_revenue,(SELECT COUNT(*) FROM leads) leads");
      const recent=await q('SELECT id,name,phone,message,created_at FROM leads ORDER BY id DESC LIMIT 5');
      return json({finance,recent});
    }
    const id = Number(path[1]);
    if(path[0]==='customers' && path.length===3 && path[2]==='reset-password' && method==='POST' && Number.isSafeInteger(id) && id>0)return json(await resetCustomerPassword(id,body));
    if(path[0]==='customers' && path.length===3 && path[2]==='email-login' && method==='POST' && Number.isSafeInteger(id) && id>0)return json(await emailRestaurantLogin(id,body));
    if (path[0] === 'customers' && path.length === 3 && path[2] === 'archive' && method === 'POST' && Number.isSafeInteger(id) && id > 0) {
      const [customer] = await q('SELECT id FROM customers WHERE id=?', [id]);
      if (!customer) return json({ error: 'Customer not found' }, 404);
      const [registry] = await q('SELECT status FROM database_registry WHERE customer_id=?', [id]);
      if (!registry) return json({ error: 'Only provisioned customers can be archived' }, 409);
      if (registry.status === 'deleting') return json({ error: 'Customer deletion is already pending' }, 409);
      if (registry.status === 'archived') return json({ ok: true, archived: true });
      if (registry.status !== 'active') return json({ error: 'Customer access cannot be archived right now' }, 409);
      const changed = await run("UPDATE database_registry SET status='archived' WHERE customer_id=? AND status='active'", [id]);
      if (!changed.affectedRows) return json({ error: 'Customer access changed before it could be archived' }, 409);
      return json({ ok: true, archived: true });
    }
    if (path[0] === 'customers' && path.length === 3 && path[2] === 'restore' && method === 'POST') {
      await transaction(async c=>{const [changed]=await c.execute("UPDATE database_registry SET status='active' WHERE customer_id=? AND status='archived'",[id]);if(changed.affectedRows)await customerEvent(id,'activation','restore:'+id+':'+crypto.randomUUID(),{},c);});
      return json({ok:true});
    }
    if (path[0] === 'customers' && path[2] === 'provision' && method === 'POST') {
      const [customer] = await q('SELECT * FROM customers WHERE id=?', [id]);
      if (!customer) return json({error:'Customer not found'},404);
      if ((await q('SELECT customer_id FROM database_registry WHERE customer_id=?',[id])).length) return json({error:'Restaurant already provisioned'},409);
      await provision(customer, body.tenant_password);
      const origin = process.env.PUBLIC_ORIGIN || url.origin;
      await run('UPDATE customers SET menu_url=?,admin_url=? WHERE id=?',[origin+'/r/'+customer.slug+'/',origin+'/r/'+customer.slug+'/#/admin',id]);
      return json({ok:true});
    }

    if (path[0] === "customers") {
      if (method === "GET" && !path[1]) {
        return json(await q(
          "SELECT c.id,c.restaurant,c.name,c.phone,c.email,c.slug,c.menu_url,c.admin_url,c.price,c.menu_plan,c.expires_at,c.created_at,r.status AS tenant_status FROM customers c LEFT JOIN database_registry r ON r.customer_id=c.id ORDER BY c.expires_at"
        ));
      }

      if (method === "POST" && !path[1]) {
        const restaurant = String(body.restaurant || "").trim();
        if (typeof body.tenant_password !== "string" || body.tenant_password.length < 10 || body.tenant_password.length > 200) return json({error:"Restaurant admin password must contain 10 to 200 characters"},400);
        if (!validRestaurantName(restaurant))
          return json({ error: "Enter a restaurant name containing letters or numbers (255 characters maximum)" }, 400);
        const contactError = validContactFields(body);
        if (contactError) return json({ error: contactError }, 400);
        const menu_url = body.menu_url ? validUrl(body.menu_url) : null;
        const admin_url = body.admin_url ? validUrl(body.admin_url) : null;
        if (body.menu_url && !menu_url) return json({ error: "Enter a valid HTTPS URL (HTTP is allowed only for localhost)" }, 400);
        if (body.admin_url && !admin_url) return json({ error: "Enter a valid HTTPS admin URL (HTTP is allowed only for localhost)" }, 400);

        const base = slugBase(restaurant);
        let slug = base;
        let suffix = 2;
        while ((await q("SELECT id FROM customers WHERE slug=?", [slug])).length) {
          slug = `${base.slice(0, 96)}-${suffix++}`;
        }
        const expiresAt = body.expires_at || (await q("SELECT DATE_ADD(CURRENT_DATE, INTERVAL 1 YEAR) d"))[0].d;
        if (!validIsoDate(expiresAt)) return json({ error: "Enter the expiry date as DD/MM/YYYY" }, 400);
        const plan = await getPlan(body.menu_plan ?? 'ordering');
        if (!plan) return json({error:'Choose a valid menu plan'},400);
        const price = Number(body.price ?? plan.annual_price);
        if (!Number.isFinite(price) || price < 0) return json({ error: "Enter a valid non-negative annual price" }, 400);

        const paymentMethod = String(body.method || 'cash').trim();
        if (paymentMethod.length > 40) return json({error:'Payment method must contain at most 40 characters'},400);
        const origin = process.env.PUBLIC_ORIGIN || url.origin;
        const customerId = await transaction(async connection => {
          const [result] = await connection.execute(
            'INSERT INTO customers(restaurant,name,phone,email,slug,menu_url,admin_url,price,expires_at,menu_plan) VALUES(?,?,?,?,?,?,?,?,?,?)',
            [restaurant,String(body.name || '').trim(),String(body.phone || '').trim(),String(body.email || '').trim(),slug,origin+'/r/'+slug+'/',origin+'/r/'+slug+'/#/admin',price,expiresAt,plan.code]);
          if (body.paid) await connection.execute('INSERT INTO payments(customer_id,amount,method,note,period_end) VALUES(?,?,?,?,?)',[result.insertId,price,paymentMethod,'First year',expiresAt]);
          return Number(result.insertId);
        });
        try {
          await provision({ id: customerId, slug, restaurant, onboarding: true, phone: String(body.phone || '') }, body.tenant_password);
        } catch (error) {
          await transaction(async connection => {
            await connection.execute('DELETE FROM payments WHERE customer_id=?',[customerId]);
            await connection.execute('DELETE FROM customers WHERE id=?',[customerId]);
          });
          throw error;
        }
        return json({ ok: true, ...(await q('SELECT id,slug,restaurant,menu_url,admin_url FROM customers WHERE id=?',[customerId]))[0] });
      }

      if (path.length === 3 && path[2] === "renew" && method === "POST" && Number.isSafeInteger(id) && id > 0) {
        const [customer] = await q("SELECT price FROM customers WHERE id=?", [id]);
        if (!customer) return json({ error: "Customer not found" }, 404);
        const amount = Number(body.amount ?? customer.price);
        const paymentMethod = String(body.method || "cash").trim();
        const note = String(body.note || "Yearly renewal").trim();
        if (!Number.isFinite(amount) || amount < 0) return json({ error: "Enter a valid non-negative payment amount" }, 400);
        if (!paymentMethod || paymentMethod.length > 40) return json({ error: "Enter a payment method (40 characters maximum)" }, 400);
        if (note.length > 200) return json({ error: "Payment notes must be 200 characters or fewer" }, 400);
        const renewed = await transaction(async connection => {
          await connection.execute("UPDATE customers SET expires_at=DATE_ADD(GREATEST(expires_at,CURRENT_DATE), INTERVAL 1 YEAR) WHERE id=?", [id]);
          const [[renewed]] = await connection.execute('SELECT expires_at FROM customers WHERE id=?',[id]);
          await connection.execute('INSERT INTO payments(customer_id,amount,method,note,period_end) VALUES(?,?,?,?,?)',[id,amount,paymentMethod,note,renewed.expires_at]);
          await customerEvent(id,'renewal','renewal:'+id+':'+renewed.expires_at,{},connection);
          return renewed;
        });
        return json({ ok: true, expires_at: renewed.expires_at });
      }

      if (path.length === 2 && method === "PUT" && Number.isSafeInteger(id) && id > 0) {
        const [customer] = await q("SELECT id,menu_plan FROM customers WHERE id=?", [id]);
        if (!customer) return json({ error: "Customer not found" }, 404);
        const restaurant = String(body.restaurant || "").trim();
        if (!validRestaurantName(restaurant))
          return json({ error: "Enter a restaurant name containing letters or numbers (255 characters maximum)" }, 400);
        const contactError = validContactFields(body);
        if (contactError) return json({ error: contactError }, 400);
        if (!validIsoDate(body.expires_at)) return json({ error: "Enter the expiry date as DD/MM/YYYY" }, 400);
        const menu_url = body.menu_url ? validUrl(body.menu_url) : null;
        const admin_url = body.admin_url ? validUrl(body.admin_url) : null;
        if (body.menu_url && !menu_url) return json({ error: "Enter a valid HTTPS URL (HTTP is allowed only for localhost)" }, 400);
        if (body.admin_url && !admin_url) return json({ error: "Enter a valid HTTPS admin URL (HTTP is allowed only for localhost)" }, 400);
        const price = Number(body.price);
        if (!Number.isFinite(price) || price < 0) return json({ error: "Enter a valid non-negative annual price" }, 400);
        const plan = await getPlan(body.menu_plan ?? customer.menu_plan);
        if (!plan) return json({error:'Choose a valid menu plan'},400);
        await run(
          "UPDATE customers SET restaurant=?,name=?,phone=?,email=?,menu_url=?,admin_url=?,price=?,expires_at=?,menu_plan=? WHERE id=?",
          [restaurant, String(body.name || "").trim(), String(body.phone || "").trim(), String(body.email || "").trim(),
            menu_url, admin_url, price, body.expires_at, plan.code, id]
        );
        return json({ ok: true });
      }

      if (path.length === 2 && method === "DELETE" && Number.isSafeInteger(id) && id > 0) {
        const [customer] = await q("SELECT id,slug FROM customers WHERE id=?", [id]);
        if (!customer) return json({ error: "Customer not found" }, 404);
        const [registry] = await q('SELECT customer_id,db_name,db_user FROM database_registry WHERE customer_id=?', [id]);
        if (registry) await run("UPDATE database_registry SET status='deleting' WHERE customer_id=?", [id]);
        await removeTenant(customer, registry);
        await transaction(async connection => {
          await connection.execute('DELETE FROM payments WHERE customer_id=?', [id]);
          await connection.execute('DELETE FROM customers WHERE id=?', [id]);
        });
        return json({ ok: true, deleted: true });
      }
      return json({ error: "Not found" }, 404);
    }

    if (path[0] === "payments" && method === "GET" && !path[1]) {
      return json(await q(
        `SELECT p.id,p.customer_id,p.amount,p.method,p.note,p.period_end,p.paid_at,c.restaurant
         FROM payments p LEFT JOIN customers c ON c.id=p.customer_id
         ORDER BY p.paid_at DESC,p.id DESC`
      ));
    }

    if (path[0] === 'expense-bills') return json(await expenseBills(path,method,body));
    if (path[0] === "expenses") {
      if (method === "GET" && !path[1]) return json(await q("SELECT * FROM expenses ORDER BY spent_at DESC,id DESC"));
      if (method === "POST" && !path[1]) {
        const title = String(body.title || "").trim();
        const category = String(body.category || "Other").trim();
        const amount = Number(body.amount);
        const spentAt = body.spent_at || new Date().toISOString().slice(0, 10);
        if (!title || title.length > 150) return json({ error: "Enter an expense title (150 characters maximum)" }, 400);
        if (!category || category.length > 60) return json({ error: "Enter an expense category (60 characters maximum)" }, 400);
        if (!Number.isFinite(amount) || amount < 0) return json({ error: "Enter a valid non-negative expense amount" }, 400);
        if (!validIsoDate(spentAt)) return json({ error: "Enter the expense date as DD/MM/YYYY" }, 400);
        await run("INSERT INTO expenses(title,category,amount,spent_at) VALUES(?,?,?,?)", [title, category, amount, spentAt]);
        return json({ ok: true });
      }
      if (path.length === 2 && method === "DELETE" && Number.isSafeInteger(id) && id > 0) {
        await run("DELETE FROM expenses WHERE id=?", [id]);
        return json({ ok: true });
      }
      return json({ error: "Not found" }, 404);
    }

    if (path[0] === "leads") {
      if (method === "GET") return json(await q("SELECT * FROM leads ORDER BY id DESC"));
      if (method === "DELETE" && Number.isSafeInteger(id) && id > 0) {
        await run("DELETE FROM leads WHERE id=?", [id]);
        return json({ ok: true });
      }
    }

    return json({ error: "Not found" }, 404);
  } catch (error) {
    if(error instanceof MailError)return json({error:error.message},400);
    console.error('Manager API:', error.code || error.message);
    return json({ error: error.code === 'ER_DUP_ENTRY' ? 'That record already exists' : 'Could not complete the request. Check server configuration and logs.' }, 500);
  }
};
