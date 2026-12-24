import React from 'react';

export const iconNames=['circle','small','medium','large','cup','bottle','plate','leaf','sprout','flame','chef','star','snow','sun','heart','fish','nut'];
const paths={
 leaf:'M20 4C9 2 2 9 5 16s14 4 15-12ZM5 20 16 9',
 sprout:'M12 21v-9M12 15C3 16 2 9 3 6c6-1 10 3 9 9ZM12 11c-1-6 3-9 9-8 1 6-3 10-9 8Z',
 flame:'M13 2c2 7-6 7-3 12 2-1 3-3 3-4 6 4 7 12-1 12C2 22 1 12 7 8c0 3 1 4 2 4-1-5 3-6 4-10Z',
 chef:'M7 13a4 4 0 1 1-1-8 6 6 0 0 1 11 0 4 4 0 1 1 0 8v7H7ZM7 17h10',
 cup:'M4 4h12v11a5 5 0 0 1-10 0V4Zm12 2h2a3 3 0 0 1 0 6h-2M3 22h16',
 bottle:'M9 2h6v5l3 5v10H6V12l3-5ZM6 14h12M9 5h6',
 plate:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm4 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0Z',
 star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
 snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3',
 sun:'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 heart:'M12 21S1 14 2 7c1-6 8-5 10-1 2-4 9-5 10 1 1 7-10 14-10 14Z',
 fish:'M4 12c5-9 13-9 17 0-4 9-12 9-17 0ZM4 12 1 6v12Zm12-2h.01',
 nut:'M6 10c-4 8 3 13 9 10 7-4 4-13-1-14ZM4 10c-1-5 4-9 8-7l5 4-3 3Z',
};
export function MenuIcon({name='circle',className=''}) {
 const radius={small:4,medium:7,large:9,circle:7}[name];
 return <svg className={'menu-icon '+className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{radius?<><circle cx="12" cy="12" r={radius}/><path d="M10 12h4m-2-2v4"/></>:<path d={paths[name]||paths.plate}/>}</svg>;
}
export function ItemLabels({labels=[]}) { return <div className="item-labels">{labels.map(label=><span key={label.id}><MenuIcon name={label.icon}/>{label.name}</span>)}</div>; }
export function ItemPrice({price,currency='$',unit='piece',from=false}) { return <span className="item-price">{from&&<small>From </small>}{currency}{Number(price).toFixed(2)}<small> / {unit||'piece'}</small></span>; }
export function IconPicker({value='circle',onChange,label='Icon'}) { return <fieldset className="icon-picker"><legend>{label}</legend><div>{iconNames.map(name=><button type="button" key={name} title={name} aria-label={name+' icon'} aria-pressed={name===value} onClick={()=>onChange(name)}><MenuIcon name={name}/></button>)}</div></fieldset>; }
