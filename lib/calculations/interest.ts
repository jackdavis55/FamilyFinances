import type { Account, Payment } from '../../types';
import { taxYear, taxYearRange } from '../utils/format';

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
  if (!Number.isFinite(timestamp(asOf))) return 0;

  const { accrualStartDate } = account;
  const start = accrualStartDate || taxYearRange(taxYear(asOf)).from;
  const paymentStart = lastPaymentDate && lastPaymentDate <= asOf && lastPaymentDate > start
    ? lastPaymentDate : start;
  const days = Math.max(0, (timestamp(asOf) - timestamp(paymentStart)) / millisecondsPerDay);
  return Math.round(account.balance * (account.rate / 100) * (days / 365) * 100) / 100;
}

export function paymentsForTaxYear(accountId: string, payments: Payment[], from: string, to: string) {
  return payments.filter(p => p.accountId === accountId && p.date >= from && p.date <= to)
    .reduce((sum, payment) => sum + payment.amount, 0);
}
