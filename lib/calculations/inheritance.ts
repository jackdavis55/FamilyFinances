import type { InheritanceGift } from '../../types';

const NIL_RATE_BAND = 32_500_000;
const toPence = (value: number) => Math.round(value * 100);
const ukCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London', dateStyle: 'short' });

export function ukToday() {
  return ukCalendar.format(new Date());
}

export function validGiftDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function anniversary(date: string, years: number) {
  const [year, month, day] = date.split('-').map(Number);
  const targetYear = year + years;
  const leap = targetYear % 4 === 0 && (targetYear % 100 !== 0 || targetYear % 400 === 0);
  const targetDay = month === 2 && day === 29 && !leap ? 28 : day;
  return [String(targetYear).padStart(4, '0'), String(month).padStart(2, '0'), String(targetDay).padStart(2, '0')].join('-');
}

export function estimateParentInheritance(netEstate: number, gifts: InheritanceGift[], today: string) {
  const days = new Map<string, InheritanceGift[]>();
  const rows = gifts.map(gift => ({ gift, rate: 0, bandUsed: 0, tax: 0, status:
    gift.date > today ? 'Future' : today >= anniversary(gift.date, 7) ? 'Outside 7 years' :
    gift.exempt === gift.amount ? 'Exempt' : 'Within 7 years' }));
  const byId = new Map(rows.map(row => [row.gift.id, row]));
  for (const row of rows) {
    if (row.status !== 'Within 7 years') continue;
    const date = row.gift.date;
    const group = days.get(date) ?? [];
    group.push(row.gift);
    days.set(date, group);
  }

  let bandRemaining = NIL_RATE_BAND;
  let counted = 0;
  let giftTax = 0;
  for (const date of [...days.keys()].sort()) {
    const group = days.get(date)!;
    const net = (gift: InheritanceGift) => toPence(gift.amount) - toPence(gift.exempt);
    const groupValue = group.reduce((sum, gift) => sum + net(gift), 0);
    const groupBand = Math.min(bandRemaining, groupValue);
    const rate = 40 - 8 * [3, 4, 5, 6].filter(year => today > anniversary(date, year)).length;
    const groupTax = Math.round((groupValue - groupBand) * rate / 100);
    let cumulative = 0;
    let allocatedBand = 0;
    let allocatedTax = 0;
    for (const gift of group) {
      cumulative += net(gift);
      const nextBand = Math.round(groupBand * (cumulative / groupValue));
      const nextTax = Math.round(groupTax * (cumulative / groupValue));
      Object.assign(byId.get(gift.id)!, {
        rate,
        bandUsed: (nextBand - allocatedBand) / 100,
        tax: (nextTax - allocatedTax) / 100,
      });
      allocatedBand = nextBand;
      allocatedTax = nextTax;
    }
    counted += groupValue;
    bandRemaining -= groupBand;
    giftTax += groupTax;
  }

  const estateWithGifts = toPence(netEstate) + counted;
  const estateAfterGifts = estateWithGifts - counted;
  const estateTax = Math.round(Math.max(0, estateAfterGifts - bandRemaining) * 0.4);
  return {
    rows,
    estateWithGifts: estateWithGifts / 100,
    counted: counted / 100,
    netEstate: estateAfterGifts / 100,
    bandRemaining: bandRemaining / 100,
    estateTax: estateTax / 100,
    giftTax: giftTax / 100,
    totalTax: (estateTax + giftTax) / 100,
  };
}
