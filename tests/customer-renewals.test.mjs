import assert from 'node:assert/strict';
import {customersDue,renewalState,filterSubscriptions,subscriptionPaid} from '../super-admin/src/customerRenewals.js';
const today='2026-12-21',customer={tenant_status:'active'};
assert.equal(renewalState({...customer,expires_at:'2026-12-29'},today).due,false);
assert.equal(renewalState({...customer,expires_at:'2026-12-28'},today).tone,'soon');
assert.equal(renewalState({...customer,expires_at:today},today).label,'Due today');
assert.equal(renewalState({...customer,expires_at:'2026-12-20'},today).tone,'overdue');
assert.equal(renewalState({tenant_status:'archived',expires_at:'2026-12-20'},today).due,false);
assert.equal(renewalState({expires_at:'2026-12-20'},today).due,false);
assert.equal(renewalState({...customer,expires_at:'2027-12-20'},today).due,false);
assert.deepEqual(customersDue([{...customer,id:1,expires_at:'2026-12-28'},{...customer,id:2,expires_at:'2026-12-20'},{...customer,id:3,expires_at:'2026-12-29'}],today).map(row=>row.id),[2,1]);
console.log('PASS: customer seven-day renewal notices, overdue ordering, renewal clearing and archived exclusions');

const subscriptions=[
 {...customer,id:1,restaurant:'Cedar',expires_at:'2026-12-28'},
 {...customer,id:2,restaurant:'Olive',expires_at:'2026-12-29'},
 {...customer,id:3,restaurant:'Unpaid cafe',expires_at:'2027-01-01'},
 {tenant_status:'archived',id:4,restaurant:'Archived',expires_at:'2026-12-28'},
 {...customer,id:5,restaurant:'No date'},
];
const payments=[{customer_id:1,period_end:'2026-12-28'},{customer_id:2,period_end:'2025-12-29'}];
assert.equal(subscriptionPaid(subscriptions[0],payments),true);
assert.equal(subscriptionPaid(subscriptions[1],payments),false);
assert.equal(subscriptionPaid(subscriptions[4],payments),false);
const ids=rows=>rows.map(row=>row.id);
assert.deepEqual(ids(filterSubscriptions(subscriptions,payments,{status:'paid'})),[1]);
assert.deepEqual(ids(filterSubscriptions(subscriptions,payments,{status:'unpaid',from:'2026-12-29',to:'2027-01-01'})),[2,3]);
assert.deepEqual(ids(filterSubscriptions(subscriptions,payments,{search:' CEDAR ',from:'2026-12-28',to:'2026-12-28'})),[1]);
assert.deepEqual(ids(filterSubscriptions(subscriptions,payments,{status:'paid',from:'2026-12-29'})),[]);
assert.equal(filterSubscriptions(subscriptions,payments).length,4);
console.log('PASS: paid status uses coverage of the current subscription, combined search/status filters and inclusive expiry ranges');
