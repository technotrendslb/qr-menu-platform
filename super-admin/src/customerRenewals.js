import {billingToday,billState} from './expenseDue.js';
export function renewalState(customer,today=billingToday()){
 if(customer.tenant_status!=='active')return{tone:'inactive',label:customer.tenant_status==='archived'?'Archived':'Not connected',due:false};
 const state=billState({status:'pending',due_at:String(customer.expires_at||'').slice(0,10)},today);
 return state.tone==='scheduled'?{...state,label:'Up to date'}:state;
}
export function customersDue(customers,today=billingToday()){
 return customers.filter(customer=>renewalState(customer,today).due).sort((a,b)=>String(a.expires_at).localeCompare(String(b.expires_at)));
}

// A subscription is paid when a recorded payment covers its current expiry.
export function subscriptionPaid(customer,payments){
 const expiry=String(customer.expires_at||'').slice(0,10);
 return !!expiry && payments.some(payment=>String(payment.customer_id)===String(customer.id) && String(payment.period_end||'').slice(0,10)>=expiry);
}
export function filterSubscriptions(customers,payments,{search='',status='',from='',to=''}={}){
 return customers.filter(customer=>{
  const expiry=String(customer.expires_at||'').slice(0,10);
  const paid=subscriptionPaid(customer,payments);
  return customer.tenant_status==='active'
   && String(customer.restaurant||'').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
   && (!status || (status==='paid'?paid:!paid))
   && (!from || (!!expiry && expiry>=from)) && (!to || (!!expiry && expiry<=to));
 }).sort((a,b)=>String(a.expires_at).localeCompare(String(b.expires_at)));
}
