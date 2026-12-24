import Customers from './Customers';
import ExpenseBills, {ExpensePaymentNotice} from './ExpenseBills';
import Pricing from './Pricing';
import {Bell} from 'lucide-react';
import {billingToday} from '../expenseDue';
import {customersDue,renewalState,filterSubscriptions,subscriptionPaid} from '../customerRenewals';
import '../customer-renewals.css';
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, BRAND, TOKEN_KEY } from "../api";
import UsersManagement from "./Users";
import { canAccess } from "../permissions";
import EmailSettings, { EmailAlert } from './EmailSettings';
import DatabaseBackups from './DatabaseBackups';
import DashboardInsights from './DashboardInsights';
import { filterPayments, filterExpenses } from "../tableFilters";

const CATS = ["Hosting", "Domain", "Software", "Marketing", "Other"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const today = () => new Date().toISOString().slice(0, 10);
const money = (value) => "$" + Number(value || 0).toFixed(2);
const formatDate = (value) => {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
};
const daysLeft = (value) => Math.ceil((new Date(`${value}T00:00:00`) - new Date(`${today()}T00:00:00`)) / 86400000);

function DateField({ value, onChange, required = false, min, max }) {
  const withinRange = iso => (!min || iso >= min) && (!max || iso <= max);
  const [text, setText] = useState(formatDate(value));
  const fieldRef = useRef(null), inputRef = useRef(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  useEffect(()=>{if(!pickerOpen)return;const close=e=>{if(e.type==='keydown'){if(e.key==='Escape'){setPickerOpen(false);inputRef.current?.focus();}}else if(!fieldRef.current?.contains(e.target))setPickerOpen(false);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);};},[pickerOpen]);
  const [pickerMonth, setPickerMonth] = useState(() => {
    const date = value ? new Date(`${value}T00:00:00`) : new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  useEffect(() => setText(formatDate(value)), [value]);

  const setDate = (iso) => {
    if (!withinRange(iso)) return;
    onChange({ target: { value: iso } });
    setText(formatDate(iso));
    inputRef.current?.setCustomValidity('');
  };
  const editText = (next) => {
    setText(next);
    if (!next.trim()) { onChange({ target: { value: '' } }); return; }
    const match = next.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match) return;
    const [, day, month, year] = match;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day) && withinRange(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`))
      onChange({ target: { value: `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` } });
  };

  const year = pickerMonth.getFullYear();
  const month = pickerMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const offset = (firstDay + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const selected = value ? new Date(`${value}T00:00:00`) : null;

  return (
    <div className="date-field" ref={fieldRef}>
      <div className="date-input-wrap">
        <input
          ref={inputRef}
          required={required}
          inputMode="numeric"
          placeholder="DD/MM/YYYY"
          value={text === "—" ? "" : text}
          onChange={(event) => {event.target.setCustomValidity('');editText(event.target.value);}}
          onBlur={(event) => {
            const input = event.currentTarget;
            const parts = input.value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
            const iso = parts ? parts[3]+'-'+parts[2]+'-'+parts[1] : '';
            const parsed = iso ? new Date(iso+'T00:00:00') : null;
            const valid = !input.value || (parsed && parsed.getFullYear()===Number(parts[3]) && parsed.getMonth()+1===Number(parts[2]) && parsed.getDate()===Number(parts[1]) && withinRange(iso));
            input.setCustomValidity(valid ? "" : "Enter date as DD/MM/YYYY");

          }}
        />
        <button className="date-picker-toggle" type="button" aria-label="Choose date" aria-expanded={pickerOpen} onClick={() => {if(!pickerOpen&&value){const date=new Date(value+'T00:00:00');setPickerMonth(new Date(date.getFullYear(),date.getMonth(),1));}setPickerOpen(!pickerOpen);}}>▦</button>
      </div>
      {pickerOpen && (
        <div className="date-popover">
          <div className="date-popover-head">
            <button type="button" aria-label="Previous month" onClick={() => setPickerMonth(new Date(year, month - 1, 1))}>‹</button>
            <strong>{MONTHS[month]} {year}</strong>
            <button type="button" aria-label="Next month" onClick={() => setPickerMonth(new Date(year, month + 1, 1))}>›</button>
          </div>
          <div className="date-grid">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => <span className="date-weekday" key={day}>{day}</span>)}
            {Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const day = i + 1;
              const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const isSelected = selected && selected.getFullYear() === year && selected.getMonth() === month && selected.getDate() === day;
              return <button disabled={!withinRange(iso)} className={isSelected ? "selected" : ""} type="button" key={day} onClick={() => { setDate(iso); setPickerOpen(false); }}>{day}</button>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Login({ onOk }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await api("login", "POST", { email, password });
      localStorage.setItem(TOKEN_KEY, result.token);
      onOk(result.user);
    } catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <span className="admin-brand-mark">✳</span>
        <h1>{BRAND}</h1>
        <p>Sign in to manage your platform workspace.</p>
        <input type="email" placeholder="Email address (leave blank for Super Admin)" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} />
        <input type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} autoFocus required />
        {error && <div className="msg err" role="alert">{error}</div>}
        <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}

function TableTools({ search, onSearch, placeholder, count, total, onReset, children }) {
  return <div className="table-tools"><div className="table-filter-fields"><label className="table-search">Search<input type="search" value={search} onChange={e=>onSearch(e.target.value)} placeholder={placeholder} /></label>{children}<button className="btn sm ghost filter-reset" type="button" onClick={onReset}>Reset filters</button></div><div className="table-result-count" role="status">Showing <b>{count}</b> of {total} records</div></div>;
}
function DateFilters({ from, to, setFrom, setTo }) {
  return <><label>From date<DateField value={from} max={to || undefined} onChange={e=>setFrom(e.target.value)} /></label><label>To date<DateField value={to} min={from || undefined} onChange={e=>setTo(e.target.value)} /></label></>;
}

function LoginEmailDialog({ customer, onClose, onSent }) {
  const [password,setPassword]=useState(''),[reset,setReset]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const submit=async event=>{event.preventDefault();setBusy(true);setError('');try{const result=await api('customers/'+customer.id+'/email-login','POST',{password,reset_password:reset});setPassword('');onSent(result.message);}catch(issue){setError(issue.message);}finally{setBusy(false);}};
  return <div className="admin-dialog-overlay" onClick={()=>{if(!busy)onClose();}} onKeyDown={e=>{if(e.key==='Escape'&&!busy)onClose();}}><form className="panel login-email-dialog" role="dialog" aria-modal="true" aria-labelledby="login-email-title" onClick={e=>e.stopPropagation()} onSubmit={submit}><div className="dashboard-heading"><div><span className="section-kicker">CUSTOMER ACCESS</span><h2 id="login-email-title">Email login details</h2></div><button type="button" className="text-button" disabled={busy} onClick={onClose}>Close</button></div><p>Send <b>{customer.restaurant}</b> its menu URL, admin login URL and password.</p><div className="form2"><label>Saved customer email<input type="email" readOnly value={customer.email||''} /></label><label>Menu URL<input readOnly value={customer.menu_url||''} /></label><label>Admin login URL<input readOnly value={customer.admin_url||''} /></label></div><label className="check-label"><input type="checkbox" checked={reset} disabled={busy} onChange={e=>{setReset(e.target.checked);setPassword('');setError('');}} /> Set a new customer password before sending</label><p className="field-note">{reset?"This replaces the customer password and signs out existing admin sessions. The new password will be included in the email.":'Enter the existing password to verify and email it. Saved password hashes cannot be displayed or recovered.'}</p><label>{reset?'New password':"Current customer password"}<input type="password" minLength={10} maxLength={200} autoComplete={reset?'new-password':'off'} required autoFocus value={password} onChange={e=>setPassword(e.target.value)} /></label>{error&&<div className="msg err" role="alert">{error}</div>}<div className="row"><button className="btn" disabled={busy}>{busy?'Queuing email…':reset?'Set password & email login':'Email login details'}</button><button className="btn ghost" type="button" disabled={busy} onClick={onClose}>Cancel</button></div><p className="field-note">Email is sent to the saved address through the Gmail queue. Passwords are encrypted while queued and never appear in email logs.</p></form></div>;
}

function Payments({ reload, onError, initialCustomerId }) {
  const [day,setDay]=useState(billingToday);
  useEffect(()=>{const timer=setInterval(()=>setDay(billingToday()),60000);return()=>clearInterval(timer);},[]);
  const [customers, setCustomers] = useState([]);
  const due=customersDue(customers,day);
  const [subscriptionSearch,setSubscriptionSearch]=useState(''),[subscriptionStatus,setSubscriptionStatus]=useState('');
  const [expiryFrom,setExpiryFrom]=useState(''),[expiryTo,setExpiryTo]=useState('');
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState(''), [methodFilter, setMethodFilter] = useState('');
  const [from, setFrom] = useState(''), [to, setTo] = useState('');
  const shown = filterPayments(rows, { search, method: methodFilter, from, to });
  const subscriptionRows=filterSubscriptions(customers,rows,{search:subscriptionSearch,status:subscriptionStatus,from:expiryFrom,to:expiryTo});
  const methods = [...new Set(rows.map(r=>r.method).filter(Boolean))].sort();
  const [customerId, setCustomerId] = useState("");
  const lastRequestedCustomer=useRef(undefined);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("Yearly renewal");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setRows(await api("payments")); }
    catch (issue) { onError(issue.message); }
  }, [onError]);
  const loadCustomers = useCallback(async () => {
    try { setCustomers(await api("payment-customers")); }
    catch (issue) { onError(issue.message); }
  }, [onError]);
  useEffect(() => { load(); loadCustomers(); }, [load, loadCustomers]);
  useEffect(() => {
    const requestChanged=lastRequestedCustomer.current!==initialCustomerId;
    const preferred = requestChanged ? due.find((customer) => String(customer.id) === String(initialCustomerId)) : null;
    const defaultCustomer = preferred || due.find(customer=>String(customer.id)===customerId) || due[0];
    if (defaultCustomer && (String(defaultCustomer.id)!==customerId || requestChanged)) {
      setCustomerId(String(defaultCustomer.id));
      setAmount(String(defaultCustomer.price));
    }
    if (!defaultCustomer) { setCustomerId(''); setAmount(''); }
    lastRequestedCustomer.current=initialCustomerId;
  }, [customers, initialCustomerId, customerId, day]);

  const selected = customers.find((customer) => String(customer.id) === customerId);
  const choosePayment=customer=>{
    if (!renewalState(customer,day).due) return;
    setCustomerId(String(customer.id));setAmount(String(customer.price));setError('');setSaved(false);
    document.getElementById('customer-payment-form')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    document.getElementById('customer-payment-amount')?.focus({preventScroll:true});
  };
  const record = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setSaved(false);
    if (!selected || !renewalState(selected,day).due) return setError("Payments can be recorded from 7 days before expiry.");
    setBusy(true);
    try {
      await api(`customers/${selected.id}/renew`, "POST", { amount: Number(amount), method, note });
      setSaved(true);
      await Promise.all([load(), loadCustomers(), reload()]);
    } catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <section className="customer-renewal-list"><div className="customer-renewal-heading"><div><span className="section-kicker">CUSTOMER SUBSCRIPTIONS</span><h2>Payments to collect</h2><p>Customers are highlighted 7 days before expiry and while overdue.</p></div><span className={'renewal-count '+(due.length?'due':'')}>{due.length} due</span></div><TableTools search={subscriptionSearch} onSearch={setSubscriptionSearch} placeholder="Customer name" count={subscriptionRows.length} total={customers.filter(c=>c.tenant_status==='active').length} onReset={()=>{setSubscriptionSearch('');setSubscriptionStatus('');setExpiryFrom('');setExpiryTo('');}}><label>Payment status<select value={subscriptionStatus} onChange={e=>setSubscriptionStatus(e.target.value)}><option value="">All statuses</option><option value="paid">Paid</option><option value="unpaid">Not paid</option></select></label><label>Expiry from<DateField value={expiryFrom} max={expiryTo||undefined} onChange={e=>setExpiryFrom(e.target.value)}/></label><label>Expiry to<DateField value={expiryTo} min={expiryFrom||undefined} onChange={e=>setExpiryTo(e.target.value)}/></label></TableTools><div className="table-wrap"><table className="tbl" aria-label="Customer subscription payments"><thead><tr><th>Customer</th><th>Subscription expires</th><th>Annual amount</th><th>Payment status</th><th>Action</th></tr></thead><tbody>{subscriptionRows.map(customer=>{const state=renewalState(customer,day);return <tr key={customer.id} className={'customer-renewal-row '+state.tone}><td data-label="Customer"><b>{customer.restaurant}</b></td><td data-label="Subscription expires">{formatDate(customer.expires_at)}</td><td data-label="Annual amount">{money(customer.price)}</td><td data-label="Payment status"><span className={'renewal-status '+(subscriptionPaid(customer,rows)?'scheduled':'overdue')}>{subscriptionPaid(customer,rows)?'Paid':'Not paid'}</span><small className="sub">{state.label}</small></td><td data-label="Action"><>{state.due&&<button type="button" className="btn sm" onClick={()=>choosePayment(customer)} aria-label={'Record payment for '+customer.restaurant}>Record payment</button>}</></td></tr>;})}</tbody></table>{!subscriptionRows.length&&<p className="empty-state">No subscriptions match these filters.</p>}</div></section>
      {due.length>0&&<form className="panel payment-form" id="customer-payment-form" onSubmit={record}>
        <h3>Record payment and renew</h3>
        <p className="field-note">Recording a payment extends the selected customer’s service by one year.</p>
        <div className="form2">
          <label>Customer<select required value={customerId} onChange={(event) => {
            const customer = customers.find((item) => String(item.id) === event.target.value);
            setCustomerId(event.target.value);
            setAmount(customer ? String(customer.price) : "");
          }}><option value="">Select customer</option>{due.map((customer) => <option value={customer.id} key={customer.id}>{customer.restaurant}</option>)}</select></label>
          <label>Amount ($)<input id="customer-payment-amount" required min="0" step="0.01" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
          <label>Payment method<input required maxLength="40" value={method} onChange={(event) => setMethod(event.target.value)} placeholder="Cash, bank transfer…" /></label>
          <label>Note<input maxLength="200" value={note} onChange={(event) => setNote(event.target.value)} /></label>
        </div>
        {error && <div className="msg err" role="alert">{error}</div>}
        {saved && <div className="msg" role="status">Payment recorded and service renewed.</div>}
        <button className="btn" disabled={busy || !selected || !renewalState(selected,day).due}>{busy ? "Saving…" : "Record payment"}</button>
      </form>}
      {saved&&!due.length&&<div className="msg" role="status">Payment recorded and service renewed.</div>}
      <h3>Payment history</h3>
      <TableTools search={search} onSearch={setSearch} placeholder="Customer, method or note" count={shown.length} total={rows.length} onReset={()=>{setSearch('');setMethodFilter('');setFrom('');setTo('');}}><label>Payment method<select value={methodFilter} onChange={e=>setMethodFilter(e.target.value)}><option value="">All methods</option>{methods.map(m=><option key={m}>{m}</option>)}</select></label><DateFilters from={from} to={to} setFrom={setFrom} setTo={setTo} /></TableTools>
      <div className="table-wrap"><table className="tbl" aria-label="Payment history">
        <thead><tr><th>Date</th><th>Customer</th><th>Method</th><th>Note</th><th>Valid until</th><th className="num">Amount</th></tr></thead>
        <tbody>{shown.map((payment) => <tr key={payment.id}><td data-label="Date">{formatDate(payment.paid_at)}</td><td data-label="Customer">{payment.restaurant || "Deleted customer"}</td><td data-label="Method">{payment.method}</td><td data-label="Note">{payment.note || "—"}</td><td data-label="Valid until">{formatDate(payment.period_end)}</td><td data-label="Amount" className="num">{money(payment.amount)}</td></tr>)}</tbody>
      </table>{!shown.length && <p className="empty-state">{rows.length ? "No payments match your search and filters." : "No payments recorded yet."}</p>}</div>
    </>
  );
}

function Expenses({ onError }) {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState(''), [categoryFilter, setCategoryFilter] = useState('');
  const [from, setFrom] = useState(''), [to, setTo] = useState('');
  const shown = filterExpenses(rows, { search, category: categoryFilter, from, to });
  const [form, setForm] = useState({ title: "", category: "Hosting", amount: "", spent_at: today() });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setRows(await api("expenses")); }
    catch (issue) { onError(issue.message); }
  }, [onError]);
  useEffect(() => { load(); }, [load]);

  const add = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("expenses", "POST", form);
      setForm({ ...form, title: "", amount: "" });
      await load();
    } catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  };
  const remove = async (id) => {
    if (!confirm("Delete this expense?")) return;
    try { await api(`expenses/${id}`, "DELETE"); await load(); }
    catch (issue) { onError(issue.message); }
  };

  return (
    <>
      <ExpenseBills DateInput={DateField} onRecorded={load}/>
      <form className="panel" onSubmit={add}><h3>Add expense</h3>
        <div className="form2">
          <label>What for<input required maxLength="150" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Hosting, domain…" /></label>
          <label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{CATS.map((category) => <option key={category}>{category}</option>)}</select></label>
          <label>Amount ($)<input required min="0" step="0.01" type="number" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
          <label>Date<DateField required value={form.spent_at} onChange={(event) => setForm({ ...form, spent_at: event.target.value })} /></label>
        </div>
        {error && <div className="msg err" role="alert">{error}</div>}
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save expense"}</button>
      </form>
      <h3>Expense history</h3>
      <TableTools search={search} onSearch={setSearch} placeholder="Expense title or category" count={shown.length} total={rows.length} onReset={()=>{setSearch('');setCategoryFilter('');setFrom('');setTo('');}}><label>Category<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="">All categories</option>{CATS.map(c=><option key={c}>{c}</option>)}</select></label><DateFilters from={from} to={to} setFrom={setFrom} setTo={setTo} /></TableTools>
      <div className="table-wrap"><table className="tbl" aria-label="Expense history">
        <thead><tr><th>Date</th><th>What for</th><th>Category</th><th className="num">Amount</th><th>Actions</th></tr></thead>
        <tbody>{shown.map((row) => <tr key={row.id}><td data-label="Date">{formatDate(row.spent_at)}</td><td data-label="What for">{row.title}</td><td data-label="Category">{row.category}</td><td data-label="Amount" className="num">{money(row.amount)}</td><td data-label="Actions"><button className="btn sm red" onClick={() => remove(row.id)}>Delete</button></td></tr>)}</tbody>
      </table>{!shown.length && <p className="empty-state">{rows.length ? "No expenses match your search and filters." : "No expenses recorded yet."}</p>}</div>
    </>
  );
}

const restaurantTool = (customer, tab) => {
  const url = new URL(customer.admin_url || customer.menu_url, window.location.origin);
  url.hash = '/admin?tab=' + tab;
  return url.href;
};
function Overview({ customers, onManage, onPayment, canManageCustomers, canManagePayments }) {
  const active = customers.filter(c => c.tenant_status === 'active' && daysLeft(c.expires_at) >= 0);
  const renewals = customers.filter(c => c.tenant_status !== 'archived' && c.expires_at && daysLeft(c.expires_at) <= 30).sort((a,b) => a.expires_at.localeCompare(b.expires_at));
  return <>
    <div className="overview-stats">{[["Customers",customers.length,"Across your platform"],["Active subscriptions",active.length,"Ready to welcome guests"],["Renewals to review",renewals.length,"Expired or due within 30 days"],["Active annual value",money(active.reduce((n,c)=>n+Number(c.price || 0),0)),"Based on active subscription prices"]].map(([label,value,note],i)=><article className={'overview-stat stat-'+i} key={label}><span>{label}</span><b>{value}</b><small>{note}</small></article>)}</div>
    <DashboardInsights />
    <div className="workspace-grid"><section className="workspace-welcome"><span className="section-kicker">FROM THE FIRST SCAN TO THE LAST BITE</span><h2>Great service starts<br />with a simple scan.</h2><p>Give every customer a digital menu, two ways to order, and a QR code for every table.</p>{canManageCustomers&&<button className="btn sun" onClick={onManage}>Manage customers ↗</button>}<div className="workspace-channels"><span>01 · In-app orders</span><span>02 · WhatsApp</span><span>03 · Table QR codes</span></div></section><section className="panel renewals-panel"><div className="dashboard-heading"><h3>Needs your attention</h3><span className="pill warn">{renewals.length} renewals</span></div>{renewals.slice(0,4).map(c=><div className="renewal-item" key={c.id}><div><b>{c.restaurant}</b><small>{daysLeft(c.expires_at)<0 ? 'Expired' : 'Due'} · {formatDate(c.expires_at)}</small></div>{canManagePayments&&<button className="btn sm ghost" onClick={()=>onPayment(c.id)}>Renew</button>}</div>)}{!renewals.length && <div className="dashboard-empty"><span>✓</span><b>All caught up.</b><p>No subscriptions need renewal in the next 30 days.</p></div>}</section></div>
    <div className="dashboard-heading"><div><span className="section-kicker">YOUR CONNECTED CUSTOMERS</span><h3>Ready for the next order.</h3></div>{canManageCustomers&&<button className="text-button" onClick={onManage}>View all customers ↗</button>}</div>
    <div className="restaurant-launch-grid">{customers.filter(c=>c.tenant_status==='active').map(c=><article className="panel restaurant-launch" key={c.id}><div className="restaurant-avatar" aria-hidden="true">{c.restaurant.slice(0,1).toUpperCase()}</div><h3>{c.restaurant}</h3><span className={'pill'+(daysLeft(c.expires_at)<0 ? ' bad':'')}>{daysLeft(c.expires_at)<0 ? 'Subscription expired':"Connected customer"}</span><p>Menu, ordering and table tools.</p><div className="restaurant-tool-links">{c.menu_url&&<a href={c.menu_url} target="_blank" rel="noreferrer">Open menu ↗</a>}{canManageCustomers&&<><a href={restaurantTool(c,'orders')} target="_blank" rel="noreferrer">Manage orders ↗</a><a href={restaurantTool(c,'tables')} target="_blank" rel="noreferrer">Tables & QR codes ↗</a><a href={restaurantTool(c,'qr')} target="_blank" rel="noreferrer">WhatsApp settings ↗</a></>}</div></article>)}</div>{!customers.some(c=>c.tenant_status==='active') && <div className="empty-state">{canManageCustomers?<>Add a customer to set up its menu, orders and table QR codes.<br /><button className="btn" onClick={onManage}>Manage customers</button></>:"There are no connected customers yet."}</div>}
  </>;
}

function Reports({ customers, canViewRequests }) {
  const [dashboard,setDashboard]=useState(null),[error,setError]=useState('');
  useEffect(()=>{api('dashboard').then(setDashboard).catch(issue=>setError(issue.message));},[]);
  const active=customers.filter(c=>c.tenant_status==='active').length;
  const expiring=customers.filter(c=>c.tenant_status==='active'&&daysLeft(c.expires_at)<=30).length;
  if(error)return <div className="msg err" role="alert">{error}</div>;
  if(!dashboard)return <p className="field-note">Loading reports…</p>;
  const f=dashboard.finance;
  return <div className="reports-view">
    <div className="overview-stats">
      {[['Total collected',money(f.revenue),'All recorded customer payments'],['Operating expenses',money(f.expenses),'All recorded operating costs'],['Net collected',money(f.revenue-f.expenses),'Collected minus expenses'],['Collected this month',money(f.month_revenue),'Payments recorded this month']].map(([label,value,note])=>
        <article className="overview-stat" key={label}><span>{label}</span><b>{value}</b><small>{note}</small></article>)}
    </div>
    <div className="report-grid">
      <section className="panel"><span className="section-kicker">CUSTOMER REPORT</span><h3>Subscription health</h3><div className="report-lines"><div><span>All customers</span><b>{customers.length}</b></div><div><span>Active subscriptions</span><b>{active}</b></div><div><span>Expiring within 30 days</span><b>{expiring}</b></div><div><span>Contact requests</span><b>{f.leads}</b></div></div></section>
      <section className="panel"><span className="section-kicker">RECENT ACTIVITY</span><h3>Latest contact requests</h3>{dashboard.recent.map(lead=><article className="dashboard-lead" key={lead.id}><div><b>{lead.name}</b><small>{lead.phone} · {formatDate(String(lead.created_at).slice(0,10))}</small></div><p>{lead.message||"Requested a conversation about their business."}</p></article>)}{!dashboard.recent.length&&<p className="empty-state">{canViewRequests?"No contact requests yet.":"The Contact requests permission is needed to view request details."}</p>}</section>
    </div>
  </div>;
}

function ContactRequests() {
  const [requests,setRequests]=useState([]),[search,setSearch]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const reload=useCallback(async()=>{try{setRequests(await api('leads'));setError('');}catch(issue){setError(issue.message);}},[]);
  useEffect(()=>{reload();},[reload]);
  const remove=async request=>{if(!confirm(`Delete the contact request from ${request.name}?`))return;setBusy(true);try{await api(`leads/${request.id}`,'DELETE');await reload();}catch(issue){setError(issue.message);}finally{setBusy(false);}};
  const shown=requests.filter(request=>[request.name,request.phone,request.message].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <>
    {error&&<div className="msg err" role="alert">{error}</div>}
    <div className="table-tools"><div className="table-filter-fields"><label className="table-search">Search requests<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, phone or message" /></label><button className="btn sm ghost filter-reset" type="button" onClick={()=>setSearch('')}>Reset filters</button></div><div className="table-result-count">Showing <b>{shown.length}</b> of {requests.length} requests</div></div>
    <div className="table-wrap"><table className="tbl" aria-label="Contact requests"><thead><tr><th>Name</th><th>Phone</th><th>Message</th><th>Received</th><th>Actions</th></tr></thead><tbody>{shown.map(request=><tr key={request.id}><td data-label="Name"><b>{request.name}</b></td><td data-label="Phone"><a href={`tel:${String(request.phone).replace(/[^\d+]/g,'')}`}>{request.phone}</a></td><td data-label="Message">{request.message||'—'}</td><td data-label="Received">{formatDate(String(request.created_at).slice(0,10))}</td><td data-label="Actions"><div className="row"><a className="btn sm ghost" href={`https://wa.me/${String(request.phone).replace(/\D/g,'')}`} target="_blank" rel="noreferrer">WhatsApp</a><button className="btn sm red" disabled={busy} onClick={()=>remove(request)}>Delete</button></div></td></tr>)}</tbody></table>{!shown.length&&<p className="empty-state">{requests.length?'No contact requests match your search.':'No contact requests have been submitted.'}</p>}</div>
  </>;
}

export default function Admin() {
  const navigate = useNavigate();
  const { section } = useParams();
  const [authed, setAuthed] = useState(!!localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(!!localStorage.getItem(TOKEN_KEY));
  const [menuOpen,setMenuOpen]=useState(false);
  const [business,setBusiness]=useState({name:BRAND,logo_url:''});
  const loadBusiness=useCallback(()=>api('platform-branding').then(setBusiness).catch(()=>{}),[]);
  useEffect(()=>{loadBusiness();window.addEventListener('business-identity-saved',loadBusiness);return()=>window.removeEventListener('business-identity-saved',loadBusiness);},[loadBusiness]);
  useEffect(() => {
    if (!authed) { setUser(null); setSessionLoading(false); return; }
    let active = true;
    setSessionLoading(true);
    api("session").then(result => { if (active) setUser(result.user); }).catch(issue => {
      if (!active) return;
      if (issue.status === 401) { localStorage.removeItem(TOKEN_KEY); setAuthed(false); }
      else setError(issue.message);
    }).finally(() => { if (active) setSessionLoading(false); });
    return () => { active = false; };
  }, [authed]);
  const [tab, setTab] = useState(() => {
    if (["overview", "customers", "pricing", "payments", "expenses", "reports", "requests", "settings", "users"].includes(section)) return section;
    return new URLSearchParams(location.search).has("email") ? "settings" : "overview";
  });
  const [customers, setCustomers] = useState([]);
  const [overviewCustomers, setOverviewCustomers] = useState([]);
  const [reportCustomers, setReportCustomers] = useState([]);
  const [settingsCustomers, setSettingsCustomers] = useState([]);
  const [paymentCustomers, setPaymentCustomers] = useState([]);
  const [billingDay,setBillingDay]=useState(billingToday);
  const [paymentCustomerId, setPaymentCustomerId] = useState("");
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    if (!user || !canAccess(user, "customers")) { setCustomers([]); return; }
    try { setCustomers(await api("customers")); setError(""); }
    catch (issue) {
      if (issue.status === 401) { localStorage.removeItem(TOKEN_KEY); setAuthed(false); }
      else if (issue.status !== 403) setError(issue.message);
    }
  }, [user]);
  const reloadOverviewCustomers = useCallback(async () => {
    if (!user || !canAccess(user, "dashboard")) { setOverviewCustomers([]); return; }
    try { setOverviewCustomers(await api("dashboard-customers")); }
    catch (issue) { if (issue.status === 401) { localStorage.removeItem(TOKEN_KEY); setAuthed(false); } else if (issue.status !== 403) setError(issue.message); }
  }, [user]);
  const reloadReportCustomers = useCallback(async () => {
    if (!user || !canAccess(user, "reports")) { setReportCustomers([]); return; }
    try { setReportCustomers(await api("report-customers")); }
    catch (issue) { if (issue.status === 401) { localStorage.removeItem(TOKEN_KEY); setAuthed(false); } else if (issue.status !== 403) setError(issue.message); }
  }, [user]);
  const reloadSettingsCustomers = useCallback(async () => {
    if (!user || !canAccess(user, "settings")) { setSettingsCustomers([]); return; }
    try { setSettingsCustomers(await api("settings-customers")); }
    catch (issue) { if (issue.status === 401) { localStorage.removeItem(TOKEN_KEY); setAuthed(false); } else if (issue.status !== 403) setError(issue.message); }
  }, [user]);
  const reloadPaymentCustomers = useCallback(async () => {
    if (!user || !canAccess(user, "payments")) { setPaymentCustomers([]); return; }
    try { setPaymentCustomers(await api("payment-customers")); }
    catch (issue) { if (issue.status === 401) { localStorage.removeItem(TOKEN_KEY); setAuthed(false); } else if (issue.status !== 403) setError(issue.message); }
  }, [user]);
  useEffect(() => { if (authed && user) { reload(); reloadOverviewCustomers(); reloadReportCustomers(); reloadSettingsCustomers(); reloadPaymentCustomers(); } }, [authed, user, reload, reloadOverviewCustomers, reloadReportCustomers, reloadSettingsCustomers, reloadPaymentCustomers]);
  useEffect(()=>{if(!authed||!user)return;const timer=setInterval(()=>{setBillingDay(billingToday());reload();reloadOverviewCustomers();reloadReportCustomers();reloadSettingsCustomers();reloadPaymentCustomers();},60000);return()=>clearInterval(timer);},[authed,user,reload,reloadOverviewCustomers,reloadReportCustomers,reloadSettingsCustomers,reloadPaymentCustomers]);
  const handleError = useCallback((message) => setError(message), []);
  useEffect(() => {
    if (["overview", "customers", "pricing", "payments", "expenses", "reports", "requests", "settings", "users"].includes(section)) {
      setTab(section);
    }
  }, [section]);
  const selectTab = (nextTab) => {
    setTab(nextTab);
    setMenuOpen(false);
    setError("");
    navigate(nextTab === "overview" ? "/admin" : `/admin/${nextTab}`, { replace: false });
  };
  const openPayment = (customerId) => {
    if (!canAccess(user, "payments")) return;
    setPaymentCustomerId(String(customerId));
    selectTab("payments");
  };
  const allTabs = [["overview", "Dashboard"], ["customers", "Customers"], ["pricing", "Pricing"], ["payments", "Payments"], ["expenses", "Expenses"], ["reports", "Reports"], ["requests", "Contact requests"], ["settings", "Settings"], ["users", "Users"]];
  const isAdmin = user?.role === "superadmin" || user?.role === "admin";
  const tabs = allTabs.filter(([key]) => key === "users" ? isAdmin : canAccess(user, key === "overview" ? "dashboard" : key));
  const titles = { pricing:"Menu pricing", settings: "Settings", overview: "Dashboard", customers: "Customers", payments: "Payments", expenses: "Expenses", reports: "Reports", requests: "Contact requests", users: "Users" };
  const descriptions = {
    pricing:"Manage the Simple, Deluxe and Ordering plans shown on your website.",
    settings: "Configure email delivery, customer branding and public contact details.",
    overview: "Your customers, finances, subscriptions and service tools in one place.",
    customers: "Manage customers, business details, subscriptions and access.",
    payments: "Record customer payments and review payment history.",
    expenses: "Track the operating costs for your service.",
    reports: "Review financial performance, subscriptions and recent platform activity.",
    requests: "View and manage enquiries submitted from the public website.",
    users: "Manage team accounts, roles and access to platform sections.",
  };
  useEffect(() => {
    if (!user) return;
    const requested = section || (new URLSearchParams(location.search).has("email") ? "settings" : "overview");
    if (tabs.some(([key]) => key === requested) || !tabs.length) return;
    const next = tabs[0][0];
    setTab(next);
    navigate(next === "overview" ? "/admin" : `/admin/${next}`, { replace: true });
  }, [user, section, navigate]);
  if (!authed) return <Login onOk={loggedInUser => { setUser(loggedInUser); setSessionLoading(true); setAuthed(true); }} />;
  if (sessionLoading || !user) return <div className="login-screen"><div className="login-card"><span className="admin-brand-mark" aria-hidden="true">✳</span><p>Loading your workspace…</p></div></div>;
  const dueCustomers=canAccess(user,"payments")?customersDue(paymentCustomers,billingDay):[];
  const signOut = () => { localStorage.removeItem(TOKEN_KEY); setUser(null); setAuthed(false); };

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-header-identity"><a className="admin-brand" href="/" aria-label={business.name}>{business.logo_url?<img className="admin-business-logo" src={business.logo_url} alt=""/>:<span className="admin-brand-mark" aria-hidden="true">✳</span>}</a><div className="admin-page-heading"><h1>{titles[tab]}</h1><p>{descriptions[tab]}</p></div></div>
        <div className="row">{dueCustomers.length>0&&<button type="button" className="header-payment-notification" aria-label={`${dueCustomers.length} customer payments due. Review payments.`} title={dueCustomers.map(customer=>customer.restaurant).join(', ')} onClick={()=>openPayment(dueCustomers[0].id)}><Bell size={18}/><span aria-live="polite">{dueCustomers.length} {dueCustomers.length===1?'payment due':'payments due'}</span><span className="header-payment-count">{dueCustomers.length}</span></button>}<span className="admin-user-identity">{user.name} · {user.role === "staff" ? "Staff" : user.role === "admin" ? "Admin" : "Super Admin"}</span><a className="btn sm ghost" href="/" target="_blank" rel="noreferrer">View website ↗</a><button className="btn sm ghost" onClick={signOut}>Sign out</button></div>
      </header>
      <main className="admin">
        <button className="admin-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="admin-navigation" onClick={()=>setMenuOpen(open=>!open)}><span aria-hidden="true">{menuOpen?'×':'☰'}</span>{menuOpen?'Close menu':'Open menu'}</button>
        <nav id="admin-navigation" className={`tabs${menuOpen?' open':''}`} role="tablist" aria-label="SaaS sections">{tabs.map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "on" : ""} onClick={() => selectTab(key)}>{label}</button>)}</nav>
        {canAccess(user,"settings")&&<EmailAlert onSettings={()=>selectTab("settings")} />}
        <section className="admin-content">
          {canAccess(user,"expenses")&&<ExpensePaymentNotice/>}
          {error && <div className="msg err" role="alert">{error}</div>}
          {tab === "pricing" && <Pricing/>}
          {tab === "settings" && <><EmailSettings customers={settingsCustomers} /><DatabaseBackups /></>}
          {tab === "overview" && <Overview customers={overviewCustomers} onManage={() => selectTab("customers")} onPayment={openPayment} canManageCustomers={canAccess(user,"customers")} canManagePayments={canAccess(user,"payments")} />}
          {tab === "customers" && <Customers DateInput={DateField} LoginDialog={LoginEmailDialog} customers={customers} reload={reload} onError={handleError} onPayment={openPayment} canPay={canAccess(user,"payments")} />}
          {tab === "payments" && <Payments reload={reload} onError={handleError} initialCustomerId={paymentCustomerId} />}
          {tab === "expenses" && <Expenses onError={handleError} />}
          {tab === "reports" && <Reports customers={reportCustomers} canViewRequests={canAccess(user,"requests")} />}
          {tab === "requests" && <ContactRequests />}
          {tab === "users" && isAdmin && <UsersManagement currentUserId={user.id} />}
        </section>
      </main>
    </div>
  );
}
