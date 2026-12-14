import type { Sipp } from '../../types';
import { taxYear, taxYearRange } from '../utils/format';

export const defaultSippRate = 2;

export function validSippRate(rate: unknown): rate is number {
  return typeof rate === 'number' && Number.isFinite(rate) && rate >= 0;
}

export function annualSippInterest(sipp: Pick<Sipp, 'value' | 'rate'>): number {
  return sipp.value * ((sipp.rate ?? defaultSippRate) / 100);
}

export function estimatedSippInterest(sipp: Sipp, asOf: string): number {
  const { from } = taxYearRange(taxYear(asOf));
  const days = (Date.parse(asOf) - Date.parse(from)) / 86_400_000;
  return Math.round(annualSippInterest(sipp) * (days / 365) * 100) / 100;
}
