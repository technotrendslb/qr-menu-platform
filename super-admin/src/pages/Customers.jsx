import {useEffect,useState} from 'react';
import {api} from '../api';
import {filterCustomers} from '../tableFilters';
import CustomerPasswordReset from './CustomerPasswordReset';

const today=()=>new Date().toISOString().slice(0,10);
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value||0));
const date=value=>value?String(value).slice(0,10).split('-').reverse().join('/'):'Not set';
const daysLeft=value=>Math.ceil((Date.parse(String(value).slice(0,10))-Date.parse(today()))/86400000);
function Icon({name}) {
 const paths={search:'m21 21-5-5M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0Z',store:'M3 10h18L19 3H5ZM5 10v11h14V10M9 21v-7h6v7M3 10c0 4 5 4 5 0 0 4 4 4 4 0 0 4 4 4 4 0 0 4 5 4 5 0',arrow:'M7 17 17 7M7 7h10v10',plus:'M12 5v14M5 12h14',chevron:'m8 10 4 4 4-4',back:'m12 5-7 7 7 7M5 12h14',check:'m5 12 4 4L19 6',calendar:'M4 5h16v16H4ZM8 2v6m8-6v6M4 10h16',menu:'M5 6h14M5 12h14M5 18h14'};
 return <svg className="customer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]||paths.store}/></svg>;
}
function subscription(customer){
 if(customer.tenant_status==='deleting')return {label:'Deletion pending',tone:'muted'};
 if(customer.tenant_status==='archived')return {label:'Archived',tone:'muted'};
 if(!customer.tenant_status)return {label:'Not connected',tone:'muted'};
 const days=daysLeft(customer.expires_at);
 if(days<0)return {label:'Expired',tone:'expired'};
 if(days<=30)return {label:'Renewing soon',tone:'due'};
 return {label:'Active',tone:'active'};
}
export default function Customers({customers,reload,onError,onPayment,DateInput,LoginDialog,canPay=true}) {
 const [plans,setPlans]=useState([]),[plansError,setPlansError]=useState('');
 const [form,setForm]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [search,setSearch]=useState(''),[status,setStatus]=useState('all'),[planFilter,setPlanFilter]=useState('all');
 const [loginCustomer,setLoginCustomer]=useState(null),[notice,setNotice]=useState(''),[checks,setChecks]=useState({});
 const [resetCustomer,setResetCustomer]=useState(null);
 const loadPlans=()=>api('plans').then(data=>{setPlans(data);setPlansError('');}).catch(e=>setPlansError(e.message));
 useEffect(()=>{loadPlans();},[]);
 const shown=filterCustomers(customers,{search,status,today:today()}).filter(c=>planFilter==='all'||(c.menu_plan||'ordering')===planFilter);
 const planName=code=>plans.find(p=>p.code===code)?.name||({simple:'Simple',deluxe:'Deluxe',ordering:'Ordering'})[code]||'Ordering';
 const metrics=[['all','All customers',customers.length,'store'],['active','Active',filterCustomers(customers,{status:'active',today:today()}).length,'check'],['due','Renewing in 30 days',filterCustomers(customers,{status:'due',today:today()}).length,'calendar'],['expired','Expired',filterCustomers(customers,{status:'expired',today:today()}).length,'calendar']];
 const begin=customer=>{
  setError('');setNotice('');
  setForm(customer?{...customer}:{restaurant:'',name:'',phone:'',email:'',menu_plan:'ordering',price:plans.find(p=>p.code==='ordering')?.annual_price??60,expires_at:new Date(new Date().setFullYear(new Date().getFullYear()+1)).toISOString().slice(0,10),paid:false,tenant_password:''});
  window.scrollTo({top:0,behavior:'smooth'});
 };
 const change=(key,value)=>setForm(current=>({...current,[key]:value}));
 const selectPlan=plan=>setForm(current=>({...current,menu_plan:plan.code,price:plan.annual_price}));
 const save=async e=>{
  e.preventDefault();setBusy(true);setError('');
  try{await api(form.id?'customers/'+form.id:'customers',form.id?'PUT':'POST',form);const name=form.restaurant;setForm(null);await reload();setNotice(name+' has been saved.');}
  catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const remove=async customer=>{
  if(!confirm(`Permanently delete ${customer.restaurant} and all related customer information? This removes its menu database, uploads, payment history, and account data. This cannot be undone.`))return;
  try{await api('customers/'+customer.id,'DELETE');await reload();}catch(e){onError(e.message);}
 };
 const archive=async customer=>{
  if(!confirm(`Archive ${customer.restaurant}? Menu access will stop, but its data will be kept and you can restore access later.`))return;
  try{await api('customers/'+customer.id+'/archive','POST',{});await reload();}catch(e){onError(e.message);}
 };
 const restore=async customer=>{try{await api('customers/'+customer.id+'/restore','POST',{});await reload();}catch(e){onError(e.message);}};
 const provision=async customer=>{
  const password=prompt('Set a customer admin password (at least 10 characters). This creates a new empty menu; existing installations are retained.');
  if(!password)return;
  try{await api('customers/'+customer.id+'/provision','POST',{tenant_password:password});await reload();}catch(e){onError(e.message);}
 };
 const checkMenu=async customer=>{
  setChecks(current=>({...current,[customer.id]:{state:'checking',message:'Checking menu…'}}));
  try{
   const base=new URL(customer.menu_url);if(base.origin!==location.origin){setChecks(current=>({...current,[customer.id]:{state:'info',message:'Open the menu to check this external website.'}}));return;}
   base.hash='';base.search='';if(!base.pathname.endsWith('/'))base.pathname+='/';
   const url=new URL(customer.tenant_status?'api/menu':'api.php',base);url.searchParams.set('path','health');
   const response=await fetch(url,{cache:'no-store',credentials:'omit'}),result=await response.json();
   if(!response.ok||(customer.tenant_status?!result.settings:result.ok!==true))throw new Error();
   setChecks(current=>({...current,[customer.id]:{state:'ok',message:'Menu is responding.'}}));
  }catch{setChecks(current=>({...current,[customer.id]:{state:'err',message:'Could not verify this menu. Open it to check.'}}));}
 };
 const closeMenu=e=>e.currentTarget.closest('details')?.removeAttribute('open');
 const selectedPlan=plans.find(p=>p.code===(form?.menu_plan||'ordering'));
 return <div className="customers-workspace">
  {resetCustomer&&<CustomerPasswordReset customer={resetCustomer} onClose={()=>setResetCustomer(null)} onSaved={message=>{setNotice(message);setResetCustomer(null);}}/>}
  {loginCustomer&&<LoginDialog customer={loginCustomer} onClose={()=>setLoginCustomer(null)} onSent={message=>{setNotice(message);setLoginCustomer(null);}}/>}
  {notice&&<div className="msg customer-notice" role="status"><Icon name="check"/>{notice}</div>}
  {plansError&&<div className="msg err" role="alert">Could not load menu plans. <button className="text-button" onClick={loadPlans}>Try again</button></div>}
  {form?<>
   <div className="customer-editor-heading"><button type="button" className="customer-back" onClick={()=>setForm(null)} disabled={busy}><Icon name="back"/>All customers</button><span>{form.id?'EDIT CUSTOMER':'NEW CUSTOMER'}</span></div>
   <form className="customer-editor" onSubmit={save}>
    <div className="customer-form-sections">
     <section className="customer-form-card"><div className="customer-section-heading"><span>01</span><div><h2>Business details</h2><p>The business and your main contact.</p></div></div><div className="customer-fields"><label className="customer-field-full">Business name<input required maxLength={255} placeholder="e.g. Cedar Studio" autoComplete="organization" value={form.restaurant} onChange={e=>change('restaurant',e.target.value)}/></label><label>Contact name<input maxLength={120} autoComplete="name" placeholder="Full name" value={form.name||''} onChange={e=>change('name',e.target.value)}/></label><label>Phone<input type="tel" maxLength={40} autoComplete="tel" placeholder="+961 70 123 456" value={form.phone||''} onChange={e=>change('phone',e.target.value)}/></label><label className="customer-field-full">Email address <span className="customer-optional">Optional</span><input type="email" maxLength={254} autoComplete="email" placeholder="hello@business.com" value={form.email||''} onChange={e=>change('email',e.target.value)}/><small>Used for account emails and login details.</small></label></div></section>
     <section className="customer-form-card"><div className="customer-section-heading"><span>02</span><div><h2>Menu & subscription</h2><p>Choose the experience your guests will see.</p></div></div><fieldset className="customer-plan-picker"><legend className="customer-sr-only">Menu experience</legend>{plans.map(plan=><label key={plan.code} className={(form.menu_plan||'ordering')===plan.code?'selected':''}><input type="radio" name="menu_plan" value={plan.code} checked={(form.menu_plan||'ordering')===plan.code} onChange={()=>selectPlan(plan)}/><span className="customer-plan-mark"><Icon name={plan.ordering?'store':'menu'}/></span><b>{plan.name}</b><span>{plan.ordering?'With online orders':'Browse-only menu'}</span><strong>{money(plan.annual_price)}<small>/ year</small></strong></label>)}</fieldset><div className="customer-fields"><label>Annual price ($)<input aria-label="Annual price ($)" required type="number" min="0" max="99999999.99" step="0.01" value={form.price} onChange={e=>change('price',e.target.value)}/><small>Plan price or your agreed custom price.</small></label><label>Valid until<DateInput required value={form.expires_at} onChange={e=>change('expires_at',e.target.value)}/><small>Subscription access ends on this date.</small></label></div>{!form.id&&<label className="customer-payment-check"><input type="checkbox" checked={!!form.paid} onChange={e=>change('paid',e.target.checked)}/><span><b>First-year payment received</b><small>Record {money(form.price)} as the first payment.</small></span></label>}</section>
     <section className="customer-form-card"><div className="customer-section-heading"><span>03</span><div><h2>{form.id?'Business links':'Administrator access'}</h2><p>{form.id?'Quick access to this business’s menu and administration.':'Create a password for the customer administrator.'}</p></div></div>{!form.id?<div className="customer-fields"><label className="customer-field-full">Customer admin password<input required type="password" minLength={10} maxLength={200} autoComplete="new-password" placeholder="At least 10 characters" value={form.tenant_password||''} onChange={e=>change('tenant_password',e.target.value)}/><small>Share this password with the customer administrator.</small></label></div>:<div className="customer-fields"><label className="customer-field-full">Menu URL<input type="url" readOnly={!!form.tenant_status} value={form.menu_url||''} onChange={e=>change('menu_url',e.target.value)}/></label><label className="customer-field-full">Admin URL<input type="url" readOnly={!!form.tenant_status} value={form.admin_url||''} onChange={e=>change('admin_url',e.target.value)}/></label></div>}</section>
     {error&&<div className="msg err" role="alert">{error}</div>}
     <div className="customer-form-footer"><button className="customer-primary" disabled={busy}>{busy?'Saving…':form.id?'Save changes':'Create customer'}<Icon name="arrow"/></button><button className="customer-secondary" type="button" disabled={busy} onClick={()=>setForm(null)}>Cancel</button></div>
    </div>
    <aside className="customer-subscription-preview"><span className="customer-preview-kicker">SUBSCRIPTION SUMMARY</span><div className="customer-preview-avatar"><Icon name="store"/></div><h2>{form.restaurant.trim()||'Your business'}</h2><span className="customer-preview-plan">{selectedPlan?.name||planName(form.menu_plan)} menu</span><div className="customer-preview-price">{money(form.price)}<small>per year</small></div><p>{selectedPlan?.description}</p><div className="customer-preview-date"><Icon name="calendar"/><span>Valid until<b>{date(form.expires_at)}</b></span></div><div className="customer-preview-note"><Icon name="check"/><span>{form.id?'Menu changes take effect when you save.':'Menu link and admin access are created automatically.'}</span></div></aside>
   </form>
  </>:<>
   <div className="customer-metrics">{metrics.map(([key,label,count,icon])=><button type="button" key={key} className={'customer-metric '+(status===key?'selected':'')} aria-pressed={status===key} onClick={()=>setStatus(key)}><span className={'customer-metric-icon tone-'+key}><Icon name={icon}/></span><span><small>{label}</small><strong>{count}</strong></span><Icon name="arrow"/></button>)}</div>
   <section className="customer-directory"><div className="customer-directory-heading"><div><span className="customer-preview-kicker">YOUR WORKSPACE</span><h2>Customer directory <span>{customers.length}</span></h2><p>Manage customers, subscriptions and business access.</p></div><button type="button" className="customer-primary" disabled={!plans.length} onClick={()=>begin()}><Icon name="plus"/>Add customer</button></div>
    <div className="customer-filters"><label className="customer-search"><Icon name="search"/><input type="search" aria-label="Search customers" placeholder="Search customers, contacts or email…" value={search} onChange={e=>setSearch(e.target.value)}/></label><label><span className="customer-sr-only">Subscription status</span><select aria-label="Subscription status" value={status} onChange={e=>setStatus(e.target.value)}>{[['all','All subscriptions'],['active','Active'],['due','Renewing soon'],['expired','Expired'],['archived','Archived'],['unconnected','Not connected']].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label><span className="customer-sr-only">Menu plan filter</span><select aria-label="Menu plan filter" value={planFilter} onChange={e=>setPlanFilter(e.target.value)}><option value="all">All menu plans</option>{plans.map(plan=><option key={plan.code} value={plan.code}>{plan.name}</option>)}</select></label>{(search||status!=='all'||planFilter!=='all')&&<button type="button" className="customer-clear" onClick={()=>{setSearch('');setStatus('all');setPlanFilter('all');}}>Clear filters</button>}</div>
    <div className="table-wrap customers-table-wrap"><table className="tbl customers-table" aria-label="Customers"><thead><tr><th>Business</th><th>Subscription</th><th>Plan & billing</th><th>Quick links</th><th>Manage</th></tr></thead><tbody>{shown.map((customer,index)=>{const state=subscription(customer);return <tr key={customer.id}><td data-label="Business"><div className="customer-identity"><span className={'customer-avatar avatar-'+index%3}>{customer.restaurant.trim().slice(0,2).toUpperCase()}</span><div><b>{customer.restaurant}</b><span>{customer.name||'No contact name'}</span>{customer.email&&<a href={'mailto:'+customer.email}>{customer.email}</a>}{customer.phone&&<a href={'tel:'+customer.phone}>{customer.phone}</a>}</div></div></td><td data-label="Subscription"><span className={'customer-status '+state.tone}><i/>{state.label}</span><span className="customer-cell-note">Until {date(customer.expires_at)}</span></td><td data-label="Plan & billing"><span className={'customer-plan-badge '+(customer.menu_plan||'ordering')}>{planName(customer.menu_plan)}</span><span className="customer-billing">{money(customer.price)}<small>/ year</small></span></td><td data-label="Quick links"><div className="customer-quick-links">{customer.menu_url&&<a href={customer.menu_url} target="_blank" rel="noreferrer">Menu<Icon name="arrow"/></a>}{customer.admin_url&&<a href={customer.admin_url} target="_blank" rel="noreferrer">Admin<Icon name="arrow"/></a>}{!customer.menu_url&&!customer.admin_url&&<small>No links yet</small>}</div>{checks[customer.id]&&<small role="status" className={'url-check '+checks[customer.id].state}>{checks[customer.id].message}</small>}</td><td data-label="Manage"><div className="customer-row-actions"><button type="button" className="customer-edit" onClick={()=>begin(customer)} aria-label={'Edit '+customer.restaurant}>Edit</button>{customer.tenant_status==='active'&&<button type="button" className="customer-archive" onClick={()=>archive(customer)} aria-label={'Archive '+customer.restaurant}>Archive</button>}{customer.tenant_status==='archived'&&<button type="button" className="customer-restore" onClick={()=>restore(customer)} aria-label={'Restore access for '+customer.restaurant}>Restore access</button>}<button type="button" className="customer-delete" onClick={()=>remove(customer)} aria-label={'Permanently delete '+customer.restaurant}>Delete</button><details className="customer-more"><summary aria-label={'More actions for '+customer.restaurant}>More<Icon name="chevron"/></summary><div className="customer-more-menu">{canPay&&<button type="button" onClick={e=>{closeMenu(e);onPayment(customer.id);}}>Record payment</button>}<button type="button" disabled={customer.tenant_status!=='active'} onClick={e=>{closeMenu(e);setResetCustomer(customer);}}>Reset password</button><button type="button" disabled={!customer.email||customer.tenant_status!=='active'} title={!customer.email?'Add an email address first':''} onClick={e=>{closeMenu(e);setLoginCustomer(customer);}}>Email login details</button>{customer.menu_url&&<button type="button" disabled={checks[customer.id]?.state==='checking'} onClick={e=>{closeMenu(e);checkMenu(customer);}}>Check menu connection</button>}{!customer.tenant_status&&<button type="button" onClick={e=>{closeMenu(e);provision(customer);}}>Create shared menu</button>}</div></details></div></td></tr>;})}</tbody></table>{!shown.length&&<div className="customer-empty"><Icon name="store"/><h3>{customers.length?'No matching customers':'Your first customer starts here'}</h3><p>{customers.length?'Try a different name, subscription or menu plan.':'Add a customer to create their menu and administrator access.'}</p><button type="button" className="customer-secondary" disabled={!customers.length&&!plans.length} onClick={()=>{if(!customers.length)begin();else{setSearch('');setStatus('all');setPlanFilter('all');}}}>{customers.length?'Clear filters':'Add customer'}</button></div>}</div>
    <div className="customer-directory-footer"><span>Showing <b>{shown.length}</b> of <b>{customers.length}</b> customers</span><span><i/>Your customer workspace</span></div>
   </section>
  </>}
 </div>;
}
