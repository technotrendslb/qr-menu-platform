import {q,run,transaction} from './database.js';
import {MailError} from './gmail.js';
const validDate=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
};
export async function expenseBills(path,method,body){
 const id=Number(path[1]);
 if(method==='GET'&&path.length===1)return q('SELECT * FROM expense_bills ORDER BY status DESC,due_at,id');
 if(method==='POST'&&path.length===1){
  const title=String(body.title||'').trim(),category=String(body.category||'Other').trim(),amount=Number(body.amount);
  if(!title||title.length>150||!category||category.length>60||body.amount===''||body.amount==null||!Number.isFinite(amount)||amount<0||amount>9999999999.99||!validDate(body.due_at))throw new MailError('Enter a title, category, valid amount and payment due date.');
  const result=await run('INSERT INTO expense_bills(title,category,amount,due_at) VALUES(?,?,?,?)',[title,category,amount,body.due_at]);return{ok:true,id:result.lastInsertRowid};
 }
 if(Number.isSafeInteger(id)&&id>0&&path.length===3&&path[2]==='pay'&&method==='POST'){
  if(!validDate(body.paid_at)||!validDate(body.expected_due_at)||(body.next_due_at&&!validDate(body.next_due_at)))throw new MailError('Enter valid payment and next due dates.');
  return transaction(async c=>{
   const [[bill]]=await c.execute('SELECT * FROM expense_bills WHERE id=? FOR UPDATE',[id]);
   if(!bill||bill.status!=='pending'||bill.due_at!==body.expected_due_at)throw new MailError('This payment has already been recorded or changed. Refresh the list.');
   if(body.next_due_at&&body.next_due_at<=bill.due_at)throw new MailError('The next due date must be after the current due date.');
   const [expense]=await c.execute('INSERT INTO expenses(title,category,amount,spent_at) VALUES(?,?,?,?)',[bill.title,bill.category,bill.amount,body.paid_at]);
   await c.execute('UPDATE expense_bills SET status=?,last_paid_at=?,due_at=? WHERE id=?',[body.next_due_at?'pending':'paid',body.paid_at,body.next_due_at||bill.due_at,id]);
   return{ok:true,expense_id:expense.insertId,message:body.next_due_at?'Payment recorded. The next due date is scheduled.':'Payment recorded in expense history.'};
  });
 }
 if(method==='DELETE'&&path.length===2&&Number.isSafeInteger(id)&&id>0){await run('DELETE FROM expense_bills WHERE id=?',[id]);return{ok:true};}
 throw new MailError('Payment reminder not found.');
}
