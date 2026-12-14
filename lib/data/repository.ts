import {seed} from '../../data/seed';import type {DataState} from '../../types';
const KEY='family-finance-manager-v1';
export function loadData():DataState{if(typeof window==='undefined')return seed;try{const raw=localStorage.getItem(KEY);return raw?JSON.parse(raw) as DataState:seed}catch{return seed}}
export function saveData(data:DataState){if(typeof window!=='undefined')localStorage.setItem(KEY,JSON.stringify(data))}
export function resetData(){if(typeof window!=='undefined')localStorage.removeItem(KEY);return seed}
export const repositories={families:'FamilyRepository',accounts:'InvestmentRepository',payments:'InterestPaymentRepository',transactions:'TransactionRepository',rates:'InterestRateRepository',adjustments:'TaxAdjustmentRepository'} as const;
