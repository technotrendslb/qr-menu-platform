import {useCallback,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Bell,CalendarClock,Check,X} from 'lucide-react';
import {api} from '../api';
import {billingToday,billState} from '../expenseDue';
import '../expense-bills.css';
const categories=['Hosting','Domain','Software','Marketing','Other'];
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value||0));
const displayDate=value=>value.split('-').reverse().join('/');
const changed=()=>window.dispatchEvent(new Event('expense-bills-updated'));

export function ExpensePaymentNotice(){
 const [bills,setBills]=useState([]),[day,setDay]=useState(billingToday);
 useEffect(()=>{let active=true;const load=()=>{setDay(billingToday());api('expense-bills').then(rows=>{if(active)setBills(rows);}).catch(()=>{});};load();const timer=setInterval(load,60000);window.addEventListener('expense-bills-updated',load);return()=>{active=false;clearInterval(timer);window.removeEventListener('expense-bills-updated',load);};},[]);
 const due=bills.filter(bill=>billState(bill,day).due);
 if(!due.length)return null;
 const overdue=due.filter(bill=>billState(bill,day).tone==='overdue').length;
 return <Link className={'expense-payment-notice '+(overdue?'overdue':'')} to="/admin/expenses" role="status"><Bell size={20}/><span><b>{due.length} {due.length===1?'payment needs':'payments need'} your attention</b><small>{overdue?`${overdue} overdue · `:''}Payments are highlighted from 7 days before their due date.</small></span><span>Review payments ↗</span></Link>;
}

export default function ExpenseBills({DateInput,onRecorded}){
 const [rows,setRows]=useState([]),[form,setForm]=useState({title:'',category:'Hosting',amount:'',due_at:billingToday()}),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[selected,setSelected]=useState(null);
 const [payment,setPayment]=useState({paid_at:billingToday(),next_due_at:''});
 const [day,setDay]=useState(billingToday);
 const load=useCallback(()=>api('expense-bills').then(setRows).catch(issue=>setError(issue.message)),[]);
 useEffect(()=>{load();const timer=setInterval(()=>{setDay(billingToday());load();},60000);return()=>clearInterval(timer);},[load]);
 const schedule=async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');setNotice('');try{await api('expense-bills','POST',form);setForm({...form,title:'',amount:''});await load();changed();setNotice('Payment reminder added.');}catch(issue){setError(issue.message);}finally{setBusy(false);}};
 const record=async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');setNotice('');try{const result=await api('expense-bills/'+selected.id+'/pay','POST',{...payment,expected_due_at:selected.due_at});setSelected(null);await load();await onRecorded();changed();setNotice(result.message);}catch(issue){setError(issue.message);}finally{setBusy(false);}};
 const remove=async row=>{if(!confirm(`Remove the reminder for ${row.title}? Recorded expense history is retained.`))return;try{await api('expense-bills/'+row.id,'DELETE');await load();changed();}catch(issue){setError(issue.message);}};
 const pending=rows.filter(row=>row.status!=='paid'),due=pending.filter(row=>billState(row,day).due);
 return <section className="expense-bills">
  <div className="expense-bills-heading"><div><span className="section-kicker">STAY AHEAD OF RENEWALS</span><h2>Upcoming payments</h2><p>Schedule hosting, domains and other bills. Record payments when they are paid.</p></div><span className="expense-due-count"><CalendarClock size={18}/>{due.length} need attention</span></div>
  {notice&&<div className="msg" role="status"><Check size={15}/> {notice}</div>}
  {!selected&&error&&<div className="msg err" role="alert">{error}</div>}
  <form className="panel expense-schedule-form" onSubmit={schedule}><h3>Add a payment reminder</h3><div className="form2"><label>What for<input required maxLength={150} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Annual hosting renewal"/></label><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(category=><option key={category}>{category}</option>)}</select></label><label>Amount ($)<input required type="number" min="0" max="9999999999.99" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></label><label>Due / expiry date<DateInput required value={form.due_at} onChange={e=>setForm({...form,due_at:e.target.value})}/></label></div><p className="field-note">Unpaid bills are highlighted one week before this date. Reminders appear here and across superadmin.</p><button className="btn" disabled={busy}>{busy?'Saving…':'Add reminder'}</button></form>
  <div className="table-wrap"><table className="tbl" aria-label="Upcoming payments"><thead><tr><th>What for</th><th>Category</th><th>Due / expiry</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(row=>{const state=billState(row,day);return <tr key={row.id} className={'expense-bill-row '+state.tone}><td data-label="What for"><b>{row.title}</b></td><td data-label="Category">{row.category}</td><td data-label="Due / expiry">{displayDate(row.due_at)}</td><td data-label="Amount">{money(row.amount)}</td><td data-label="Status"><span className={'expense-bill-status '+state.tone}>{state.label}</span>{row.last_paid_at&&<small className="sub">Last paid {displayDate(row.last_paid_at)}</small>}</td><td data-label="Actions"><div className="row">{row.status!=='paid'&&<button className="btn sm" onClick={()=>{setSelected(row);setPayment({paid_at:billingToday(),next_due_at:''});setError('');}}>Record payment</button>}<button className="text-button" onClick={()=>remove(row)}>Remove reminder</button></div></td></tr>;})}</tbody></table>{!rows.length&&<p className="empty-state">Add a due date above to start tracking upcoming payments.</p>}</div>
  {selected&&<div className="admin-dialog-overlay" onClick={()=>{if(!busy)setSelected(null);}} onKeyDown={e=>{if(e.key==='Escape'&&!busy)setSelected(null);}}><form className="panel expense-record-dialog" role="dialog" aria-modal="true" aria-labelledby="record-bill-title" onSubmit={record} onClick={e=>e.stopPropagation()}><div className="expense-bills-heading"><h2 id="record-bill-title">Record payment</h2><button type="button" className="text-button" aria-label="Close record payment" disabled={busy} onClick={()=>setSelected(null)}><X size={20}/></button></div><p><b>{selected.title}</b> · {money(selected.amount)}</p><label>Payment date<DateInput required value={payment.paid_at} onChange={e=>setPayment({...payment,paid_at:e.target.value})}/></label><label>Next due date (optional)<DateInput value={payment.next_due_at} onChange={e=>setPayment({...payment,next_due_at:e.target.value})}/></label><p className="field-note">Set the next due date for a renewal, or leave it empty to mark this bill paid. The payment is added to expense history.</p>{error&&<div className="msg err" role="alert">{error}</div>}<div className="row"><button className="btn" disabled={busy}>{busy?'Recording…':'Record payment'}</button><button type="button" className="btn ghost" disabled={busy} onClick={()=>setSelected(null)}>Cancel</button></div></form></div>}
 </section>;
}
