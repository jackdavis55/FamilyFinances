import type { DataState } from '../types';

export const seed: DataState = {
  people: [{ id: 'example-person', name: 'Example Saver', active: true }],
  accounts: [{
    id: 'example-account',
    personId: 'example-person',
    bank: 'Example Building Society',
    name: 'Example Saver Account',
    type: 'Savings',
    interestType: 'Fixed',
    rate: 4,
    frequency: 'At maturity',
    destination: 'To account',
    original: 1000,
    balance: 1000,
    accrued: 0,
    openDate: '2026-09-01',
    startDate: '2026-09-01',
    maturity: '2027-09-01',
    taxable: true,
    taxCategory: 'Taxable',
  }],
  payments: [],
  transactions: [],
};
