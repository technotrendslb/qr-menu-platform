export function billingToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 return ['year','month','day'].map(key=>parts.find(part=>part.type===key).value).join('-');
}
export function billState(bill,today=billingToday()){
 if(bill.status==='paid')return{tone:'paid',label:'Paid',due:false};
 const days=Math.round((Date.parse(bill.due_at+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
 if(days<0)return{tone:'overdue',label:'Overdue',due:true};
 if(days===0)return{tone:'soon',label:'Due today',due:true};
 if(days<=7)return{tone:'soon',label:`Due in ${days} ${days===1?'day':'days'}`,due:true};
 return{tone:'scheduled',label:'Scheduled',due:false};
}
