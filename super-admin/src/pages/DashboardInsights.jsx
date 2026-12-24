import { useEffect,useState } from 'react';
import { api } from '../api';
const money=n=>'$'+Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
export default function DashboardInsights(){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{api('dashboard').then(setData).catch(e=>setError(e.message));},[]);
 if(error)return <div className="msg err" role="alert">{error}</div>;if(!data)return <p className="field-note">Loading business activity…</p>;
 const f=data.finance;return <section className="dashboard-insights"><div className="dashboard-heading"><div><span className="section-kicker">BUSINESS PERFORMANCE</span><h3>Your platform at a glance.</h3></div></div><div className="overview-stats">{[['Total collected',money(f.revenue)],['Operating expenses',money(f.expenses)],['Net collected',money(f.revenue-f.expenses)],['Collected this month',money(f.month_revenue)]].map(([label,value])=><article className="overview-stat" key={label}><span>{label}</span><b>{value}</b></article>)}</div><section className="panel"><div className="dashboard-heading"><h3>Recent contact requests</h3><span className="pill">{f.leads} total</span></div>{data.recent.map(l=><article className="dashboard-lead" key={l.id}><div><b>{l.name}</b><small>{l.phone} · {l.created_at}</small></div><p>{l.message||"Requested a conversation about their customer."}</p></article>)}{!data.recent.length&&<p className="empty-state">Contact requests from the landing page will appear here.</p>}</section></section>;
}
