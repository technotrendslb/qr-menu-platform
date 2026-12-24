import assert from 'node:assert/strict';
import { filterCustomers, filterPayments, filterExpenses } from '../super-admin/src/tableFilters.js';
const customers=[
 {id:1,restaurant:'Cedar Kitchen',name:'Maya',email:'hello@cedar.test',phone:'961123',tenant_status:'active',expires_at:'2026-12-31'},
 {id:2,restaurant:'Olive',tenant_status:'active',expires_at:'2026-12-10'},
 {id:3,restaurant:'Archived Cedar',tenant_status:'archived',expires_at:'2026-12-01'},
 {id:4,restaurant:'New cafe',tenant_status:'active',expires_at:'2026-12-11'},
 {id:5,restaurant:'Future cafe',tenant_status:'active',expires_at:'2027-01-10'},
 {id:6,restaurant:'Later cafe',tenant_status:'active',expires_at:'2027-01-11'},
 {id:7,restaurant:'Legacy cafe'},
];
const ids=rows=>rows.map(r=>r.id);
const options={today:'2026-12-11'};
assert.deepEqual(ids(filterCustomers(customers,{...options,search:' CEDAR ',status:'active'})),[1]);
assert.deepEqual(ids(filterCustomers(customers,{...options,status:'due'})),[1,4,5]);
assert.deepEqual(ids(filterCustomers(customers,{...options,status:'expired'})),[2]);
assert.deepEqual(ids(filterCustomers(customers,{...options,status:'archived'})),[3]);
assert.deepEqual(ids(filterCustomers(customers,{...options,status:'unconnected'})),[7]);
assert.deepEqual(ids(filterCustomers(customers,{...options,search:'961123'})),[1]);
assert.equal(filterCustomers(customers,options).length,7);
assert.equal(filterCustomers(customers,{...options,search:'no match'}).length,0);
const payments=[{id:1,restaurant:'Cedar',method:'cash',note:'Annual',paid_at:'2026-12-11 18:00:00'},{id:2,restaurant:'Olive',method:'bank transfer',paid_at:'2026-12-12'},{id:3,method:'cash',paid_at:null}];
assert.deepEqual(ids(filterPayments(payments,{search:' cedar ',method:'cash',from:'2026-12-11',to:'2026-12-11'})),[1]);
assert.deepEqual(ids(filterPayments(payments,{method:'bank transfer'})),[2]);
assert.deepEqual(ids(filterPayments(payments,{to:'2026-12-11'})),[1]);
assert.deepEqual(ids(filterPayments(payments,{search:'Deleted customer'})),[3]);
assert.equal(filterPayments(payments).length,3);
const expenses=[{id:1,title:'Annual hosting',category:'Hosting',spent_at:'2026-12-11'},{id:2,title:'Advertising',category:'Marketing',spent_at:'2026-12-01'}];
assert.deepEqual(ids(filterExpenses(expenses,{search:' ANNUAL ',category:'Hosting',from:'2026-12-11',to:'2026-12-11'})),[1]);
assert.deepEqual(ids(filterExpenses(expenses,{category:'Marketing'})),[2]);
assert.equal(filterExpenses(expenses,{category:'Domain'}).length,0);
assert.equal(filterExpenses(expenses).length,2);
console.log('PASS: restaurant status boundaries, case-insensitive contact search, combined filters, inclusive date ranges, missing dates, no matches and reset defaults');
