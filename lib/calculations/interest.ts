import type { Account, Payment } from '../../types';
import { anniversary, taxYear, taxYearRange } from '../utils/format';

const millisecondsPerDay = 86_400_000;
const timestamp = (date: string) => Date.parse(date);

function proratedInterest(account: Account, from: string, to: string, annualDays: number): number {
  const start = timestamp(from);
  const end = timestamp(to);
  if (end <= start) return 0;

  const rateStart = Number.isFinite(timestamp(account.startDate)) ? account.startDate : from;
  const rates = (account.rates?.length ? account.rates : [{ date: rateStart, rate: account.rate }])
    .slice().sort((a, b) => a.date.localeCompare(b.date));
  let total = 0;
  for (const [index, rate] of rates.entries()) {
    const segmentStart = Math.max(start, timestamp(rate.date));
    const nextRate = rates[index + 1];
    const segmentEnd = nextRate ? Math.min(end, timestamp(nextRate.date)) : end;
    if (segmentEnd > segmentStart) {
      const days = (segmentEnd - segmentStart) / millisecondsPerDay;
      total += account.balance * (rate.rate / 100) * (days / annualDays);
    }
  }
  return Math.round(total * 100) / 100;
}

export function estimatedInterest(account: Account, from: string, to: string): number {
  return proratedInterest(account, from, to, 365);
}

export function estimatedAccruedInterest(account: Account, asOf: string, lastPaymentDate?: string): number {
  const { maturity, startDate } = account;
  if (!Number.isFinite(timestamp(asOf))) return 0;

  const hasStart = Number.isFinite(timestamp(startDate));
  const accrualStartDate = hasStart ? startDate : taxYearRange(taxYear(asOf)).from;

  const paymentStart = lastPaymentDate && lastPaymentDate <= asOf && lastPaymentDate > accrualStartDate
    ? lastPaymentDate : accrualStartDate;
  if (!maturity || !Number.isFinite(timestamp(maturity))) {
    return proratedInterest(account, paymentStart, asOf, 365);
  }

  const accrualEnd = maturity < asOf ? maturity : asOf;
  if (account.frequency === 'At maturity' || !hasStart) {
    return proratedInterest(account, paymentStart, accrualEnd, 365);
  }

  const yearOffset = Number(accrualEnd.slice(0, 4)) - Number(maturity.slice(0, 4));
  const anniversaryThisYear = anniversary(maturity, yearOffset);
  const cycleOffset = anniversaryThisYear <= accrualEnd ? yearOffset : yearOffset - 1;
  const cycleStart = anniversary(maturity, cycleOffset);
  const cycleEnd = anniversary(maturity, cycleOffset + 1);
  const accrualStart = paymentStart > cycleStart ? paymentStart : cycleStart;
  const cycleDays = (timestamp(cycleEnd) - timestamp(cycleStart)) / millisecondsPerDay;
  return proratedInterest(account, accrualStart, accrualEnd, cycleDays);
}

export function paymentsForTaxYear(accountId: string, payments: Payment[], from: string, to: string) {
  return payments.filter(p => p.accountId === accountId && p.date >= from && p.date <= to)
    .reduce((sum, payment) => sum + payment.amount, 0);
}
