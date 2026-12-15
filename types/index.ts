export type Person={id:string;name:string;notes?:string;active:boolean;role?:FamilyRole};
export type Rate={date:string;rate:number};
export type Account={id:string;personId:string;bank:string;name:string;ref?:string;type:string;interestType:'Fixed'|'Variable';rate:number;frequency:string;destination:string;original:number;balance:number;accrued:number;openDate:string;startDate:string;accrualStartDate?:string;termMonths?:number;maturity?:string;nextPayment?:string;taxable:boolean;taxCategory:string;rates?:Rate[];reviewed?:boolean;reviewNote?:string};
export type Payment={id:string;accountId:string;date:string;amount:number;type:string;notes?:string};
export type Transaction={id:string;accountId:string;date:string;kind:'Deposit'|'Withdrawal';amount:number;notes?:string};
export type DataState={people:Person[];accounts:Account[];payments:Payment[];transactions:Transaction[];inheritanceGifts?:InheritanceGift[];inheritanceEstates?:InheritanceEstate[];companyAssets?:CompanyAsset[];sipps?:Sipp[];annualExpenses?:AnnualExpense[]};

export type FamilyRole = 'Parent' | 'Child';
export type InheritanceGift = {
  id: string;
  donorId: string;
  recipientId: string;
  date: string;
  amount: number;
  exempt: number;
};
export type InheritanceEstate = { personId: string; netValue?: number; propertyValue?: number; qualifyingHomeValue?: number; netValueIncludesSipps?: boolean };

export type FinancialAsset = { id: string; name: string; value: number; notes?: string };
export type CompanyAsset = FinancialAsset & { institution?: string };
export type Sipp = FinancialAsset & { personId: string; provider?: string; rate?: number };

export type AnnualExpense = { name: string; annualPence: number; category?: string; notes?: string };
