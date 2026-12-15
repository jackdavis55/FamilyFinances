import type {DataState} from '../../types';
import {validGiftDate} from '../calculations/inheritance';
import {validSippRate} from '../calculations/pensions';

export function validateDataState(value: unknown): value is DataState {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<DataState>;
  if (!Array.isArray(data.people) || !Array.isArray(data.accounts) || !Array.isArray(data.payments) || !Array.isArray(data.transactions)) return false;
  const people = new Set<string>();
  const roles = new Map<string, string>();
  for (const p of data.people) {
    if (!p || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string' || typeof p.active !== 'boolean' || people.has(p.id)) return false;
    if (p.role !== undefined && p.role !== 'Parent' && p.role !== 'Child') return false;
    if (p.role) roles.set(p.id, p.role);
    people.add(p.id);
  }
  const accounts = new Set<string>();
  for (const a of data.accounts) {
    if (!a || typeof a.id !== 'string' || !a.id || accounts.has(a.id) || !people.has(a.personId) || typeof a.bank !== 'string' || typeof a.name !== 'string' || !['Fixed','Variable'].includes(a.interestType) || typeof a.taxable !== 'boolean') return false;
    for (const n of [a.rate,a.original,a.balance,a.accrued]) if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return false;
    if (a.accrualStartDate !== undefined && (typeof a.accrualStartDate !== 'string' || !validGiftDate(a.accrualStartDate))) return false;
    accounts.add(a.id);
  }
  for (const row of [...data.payments, ...data.transactions]) {
    if (!row || typeof row.id !== 'string' || !accounts.has(row.accountId) || typeof row.date !== 'string' || typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount < 0) return false;
  }
  for (const p of data.payments) if (typeof p.type !== 'string') return false;
  for (const t of data.transactions) if (!['Deposit','Withdrawal'].includes(t.kind)) return false;
  const validMoney = (value: number) => typeof value === 'number' && Number.isFinite(value)
    && value >= 0 && value <= 999999999999 && Number(value.toFixed(2)) === value;
  if (data.inheritanceGifts !== undefined) {
    if (!Array.isArray(data.inheritanceGifts)) return false;
    const ids = new Set<string>();
    for (const gift of data.inheritanceGifts) {
      if (!gift || typeof gift.id !== 'string' || !gift.id || ids.has(gift.id)
        || roles.get(gift.donorId) !== 'Parent' || roles.get(gift.recipientId) !== 'Child'
        || typeof gift.date !== 'string' || !validGiftDate(gift.date)
        || !validMoney(gift.amount) || gift.amount === 0
        || !validMoney(gift.exempt) || gift.exempt > gift.amount) return false;
      ids.add(gift.id);
    }
  }
  if (data.inheritanceEstates !== undefined) {
    if (!Array.isArray(data.inheritanceEstates)) return false;
    const ids = new Set<string>();
    for (const estate of data.inheritanceEstates) {
      if (!estate || roles.get(estate.personId) !== 'Parent' || ids.has(estate.personId)
        || (estate.netValue === undefined && estate.propertyValue === undefined)
        || (estate.netValue !== undefined && !validMoney(estate.netValue))
        || (estate.propertyValue !== undefined && !validMoney(estate.propertyValue))
        || (estate.qualifyingHomeValue !== undefined && (!validMoney(estate.qualifyingHomeValue) || estate.qualifyingHomeValue > (estate.propertyValue ?? 0)))
        || (estate.netValueIncludesSipps !== undefined && typeof estate.netValueIncludesSipps !== 'boolean')
        || (estate.netValueIncludesSipps && estate.netValue === undefined)) return false;
      ids.add(estate.personId);
    }
  }
  for (const assets of [data.companyAssets, data.sipps]) {
    if (assets === undefined) continue;
    if (!Array.isArray(assets)) return false;
    const ids = new Set<string>();
    for (const asset of assets) {
      if (!asset || typeof asset.id !== 'string' || !asset.id || ids.has(asset.id)
        || typeof asset.name !== 'string' || !asset.name.trim() || !validMoney(asset.value)
        || (asset.notes !== undefined && typeof asset.notes !== 'string')) return false;
      ids.add(asset.id);
    }
  }
  if (data.companyAssets?.some(asset => asset.institution !== undefined
    && (typeof asset.institution !== 'string' || !asset.institution.trim()))) return false;
  if (data.sipps?.some(sipp => !people.has(sipp.personId)
    || (sipp.rate !== undefined && !validSippRate(sipp.rate))
    || (sipp.provider !== undefined && (typeof sipp.provider !== 'string' || !sipp.provider.trim())))) return false;
  if (data.annualExpenses !== undefined) {
    if (!Array.isArray(data.annualExpenses)) return false;
    let total = 0;
    for (const expense of data.annualExpenses) {
      if (!expense || typeof expense.name !== 'string' || !expense.name.trim()
        || !Number.isSafeInteger(expense.annualPence) || expense.annualPence < 0
        || (expense.category !== undefined && typeof expense.category !== 'string')
        || (expense.notes !== undefined && typeof expense.notes !== 'string')) return false;
      total += expense.annualPence;
    }
    if (!Number.isSafeInteger(total)) return false;
  }
  return true;
}
