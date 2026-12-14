export const gbp=(n:number)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);
export const ukDate=(s?:string)=>s?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'}).format(new Date(s+'T00:00:00')):'—';
export const taxYear=(date:string)=>{const d=new Date(date+'T00:00:00');const y=d.getFullYear();const start=new Date(y,3,6);return d>=start?`${y}/${String(y+1).slice(2)}`:`${y-1}/${String(y).slice(2)}`};
export const taxYearRange=(year:string)=>{const y=Number(year.slice(0,4));return {from:`${y}-04-06`,to:`${y+1}-04-05`}};
