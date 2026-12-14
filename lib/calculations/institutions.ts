import type { Account, CompanyAsset, Sipp } from '../../types';

type InstitutionTotal = {
  name: string;
  accountBank?: string;
  accountCount: number;
  pensionCount: number;
  companyAccountCount: number;
  value: number;
};

export function sippProvider(sipp: Pick<Sipp, 'name' | 'provider'>) {
  return sipp.provider?.trim() || sipp.name.replace(/\s+SIPP$/i, '').trim() || sipp.name;
}

export function companyInstitution(asset: Pick<CompanyAsset, 'name' | 'institution'>) {
  return asset.institution?.trim() || asset.name.trim().match(/^(.+?)\s+Business Account$/i)?.[1];
}

export function institutionTotals(
  accounts: Account[], sipps: Sipp[] = [], companyAssets: CompanyAsset[] = [],
): InstitutionTotal[] {
  const institutions = new Map<string, InstitutionTotal>();

  function getInstitution(name: string) {
    const key = name.trim().toLowerCase();
    let institution = institutions.get(key);
    if (!institution) {
      institution = { name, accountCount: 0, pensionCount: 0, companyAccountCount: 0, value: 0 };
      institutions.set(key, institution);
    }
    return institution;
  }

  for (const account of accounts) {
    const institution = getInstitution(account.bank);
    institution.accountBank ??= account.bank;
    institution.accountCount++;
    institution.value += account.balance;
  }

  for (const sipp of sipps) {
    const institution = getInstitution(sippProvider(sipp));
    institution.pensionCount++;
    institution.value += sipp.value;
  }

  for (const asset of companyAssets) {
    const name = companyInstitution(asset);
    if (!name) continue;
    const institution = getInstitution(name);
    institution.companyAccountCount++;
    institution.value += asset.value;
  }

  return [...institutions.values()];
}
