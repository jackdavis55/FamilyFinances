export const gbp=(n:number)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);
export const ukDate=(s?:string)=>s?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'}).format(new Date(s+'T00:00:00')):'—';
export const taxYear=(date:string)=>{const d=new Date(date+'T00:00:00');const y=d.getFullYear();const start=new Date(y,3,6);return d>=start?`${y}/${String(y+1).slice(2)}`:`${y-1}/${String(y).slice(2)}`};
export const taxYearRange=(year:string)=>{const y=Number(year.slice(0,4));return {from:`${y}-04-06`,to:`${y+1}-04-05`}};

const ukCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London', dateStyle: 'short' });

export function ukToday() {
  return ukCalendar.format(new Date());
}

export function anniversary(date: string, years: number) {
  const [year, month, day] = date.split('-').map(Number);
  const targetYear = year + years;
  const leap = targetYear % 4 === 0 && (targetYear % 100 !== 0 || targetYear % 400 === 0);
  const targetDay = month === 2 && day === 29 && !leap ? 28 : day;
  return [String(targetYear).padStart(4, '0'), String(month).padStart(2, '0'), String(targetDay).padStart(2, '0')].join('-');
}

const halfPennyCurrency = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});

export const gbpWithHalfPence = (value: number) => halfPennyCurrency.format(value);
