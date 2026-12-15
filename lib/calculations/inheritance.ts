import type { InheritanceGift } from '../../types';
import { anniversary } from '../utils/format';

const NIL_RATE_BAND = 32_500_000;
const RESIDENCE_NIL_RATE_BAND = 17_500_000;
const RESIDENCE_TAPER_THRESHOLD = 200_000_000;
const toPence = (value: number) => Math.round(value * 100);
export function validGiftDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function estimateParentInheritance(netEstate: number, gifts: InheritanceGift[], today: string, qualifyingHomeValue = 0) {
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
    const rate = 40 - 8 * [3, 4, 5, 6].filter(year => today >= anniversary(date, year)).length;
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

  const estate = toPence(netEstate);
  const residenceTaper = Math.max(0, estate - RESIDENCE_TAPER_THRESHOLD) / 2;
  const residenceAllowance = Math.min(toPence(qualifyingHomeValue), Math.max(0, RESIDENCE_NIL_RATE_BAND - residenceTaper));
  const estateTax = Math.round(Math.max(0, estate - bandRemaining - residenceAllowance) * 0.4);
  return {
    rows,
    estateWithGifts: (estate + counted) / 100,
    counted: counted / 100,
    netEstate: estate / 100,
    residenceAllowance: residenceAllowance / 100,
    bandRemaining: bandRemaining / 100,
    estateTax: estateTax / 100,
    giftTax: giftTax / 100,
    totalTax: (estateTax + giftTax) / 100,
  };
}
