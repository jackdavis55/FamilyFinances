'use client';

import { useEffect, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type { DataState, InheritanceEstate, InheritanceGift } from '../types';
import { estimateParentInheritance, validGiftDate } from '../lib/calculations/inheritance';
import { importInheritanceGifts } from '../lib/data/inheritance-gifts';
import { anniversary, gbp, ukDate, ukToday } from '../lib/utils/format';

const pensionRulesStart = '2027-04-06';
const giftProjectionYears = [0, 1, 2, 3, 5];

export default function InheritanceTaxPlanning({ data, setData, openFamily, cloudControls }: {
  data: DataState;
  setData: Dispatch<SetStateAction<DataState>>;
  openFamily: () => void;
  cloudControls?: ReactNode;
}) {
  const [today, setToday] = useState(ukToday);
  const [giftYearsAhead, setGiftYearsAhead] = useState(0);
  const [includeFuturePensionRules, setIncludeFuturePensionRules] = useState(true);
  const [editing, setEditing] = useState<InheritanceGift>();
  const [formKey, refreshForm] = useState(0);
  const [error, setError] = useState('');
  const [propertyError, setPropertyError] = useState('');
  const [propertyApplied, setPropertyApplied] = useState(false);
  const [giftImport, setGiftImport] = useState<{ records: unknown }>();
  const [importMessage, setImportMessage] = useState('');
  useEffect(() => {
    const timer = window.setInterval(() => setToday(ukToday()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const parents = data.people.filter(person => person.role === 'Parent');
  const children = data.people.filter(person => person.role === 'Child');
  const gifts = data.inheritanceGifts ?? [];
  const estates = data.inheritanceEstates ?? [];
  const parentCompanyShare = parents.length === 2
    ? (data.companyAssets ?? []).reduce((total, asset) => total + asset.value, 0) / 2
    : 0;
  const hasParentSipps = data.sipps?.some(sipp => parents.some(parent => parent.id === sipp.personId));
  const pensionRulesInForce = today >= pensionRulesStart;
  const futureScenario = !pensionRulesInForce && hasParentSipps && includeFuturePensionRules;
  const estimateDate = futureScenario ? pensionRulesStart : today;
  const includeSipps = pensionRulesInForce || futureScenario;
  const giftProjectionDate = anniversary(today, giftYearsAhead);
  const estimates = parents.map(parent => {
    const savings = data.accounts.filter(account => account.personId === parent.id)
      .reduce((sum, account) => sum + account.balance + account.accrued, 0);
    const override = estates.find(estate => estate.personId === parent.id);
    const propertyValue = override?.propertyValue ?? 0;
    const companyShare = parentCompanyShare;
    const pensionValue = (data.sipps ?? []).reduce((sum, sipp) => sipp.personId === parent.id ? sum + sipp.value : sum, 0);
    const pensionAdded = includeSipps && !override?.netValueIncludesSipps ? pensionValue : 0;
    const parentGifts = gifts.filter(gift => gift.donorId === parent.id);
    const estimate = estimateParentInheritance(
      (override?.netValue ?? savings + companyShare) + propertyValue + pensionAdded, parentGifts, estimateDate, override?.qualifyingHomeValue,
    );
    const giftProjection = giftProjectionDate === estimateDate
      ? estimate
      : estimateParentInheritance(0, parentGifts, giftProjectionDate);
    return {
      parent, savings, override, propertyValue, companyShare, pensionValue, pensionAdded, ...estimate,
      projectedGifts: giftProjection.counted, projectedGiftTax: giftProjection.giftTax,
    };
  });
  const rows = estimates.flatMap(estimate => estimate.rows)
    .sort((a, b) => b.gift.date.localeCompare(a.gift.date));
  const sum = (key: 'pensionAdded' | 'pensionValue' | 'propertyValue' | 'residenceAllowance' | 'estateWithGifts' | 'projectedGifts' | 'projectedGiftTax' | 'counted' | 'bandRemaining' | 'netEstate' | 'estateTax' | 'giftTax' | 'totalTax') =>
    gbp(estimates.reduce((total, estimate) => total + estimate[key], 0));

  async function readGiftFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setGiftImport(undefined);
    setImportMessage('');
    try {
      setGiftImport({ records: JSON.parse(await file.text()) });
    } catch {
      setImportMessage('Could not read this gift JSON file.');
    }
  }

  function applyGiftImport() {
    if (!giftImport) return;
    try {
      const { added, skipped } = importInheritanceGifts(data, giftImport.records, ukToday());
      if (added.length) {
        setData(current => ({ ...current, inheritanceGifts: [...(current.inheritanceGifts ?? []), ...added] }));
      }
      setImportMessage(`Added ${added.length} gift records. Skipped ${skipped} matching records.`);
      setGiftImport(undefined);
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : 'Could not import the gifts.');
    }
  }

  function saveGift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const gift = {
      id: editing?.id ?? crypto.randomUUID(),
      donorId: String(form.get('donor')),
      recipientId: String(form.get('recipient')),
      date: String(form.get('date')),
      amount: Number(form.get('amount')),
      exempt: Number(form.get('exempt')),
    };
    if (!validGiftDate(gift.date) || gift.date > ukToday()) {
      setError('Enter a valid gift date on or before today.');
      return;
    }
    if (gift.exempt > gift.amount) {
      setError('The exempt amount must be no more than the gift amount.');
      return;
    }
    setData(current => ({
      ...current,
      inheritanceGifts: editing
        ? (current.inheritanceGifts ?? []).map(row => row.id === gift.id ? gift : row)
        : [...(current.inheritanceGifts ?? []), gift],
    }));
    setEditing(undefined);
    refreshForm(key => key + 1);
    setError('');
  }

  function saveEstateValues(
    event: React.FormEvent<HTMLFormElement>,
    field: 'netValue' | 'propertyValue',
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const readAmount = (name: string) => {
      const raw = String(form.get(name) ?? '').trim().replace(/^£\s*/, '');
      if (!raw) return undefined;
      const value = Number(raw.replaceAll(',', ''));
      return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw) && value <= 999999999999
        ? value : NaN;
    };
    const values = new Map<string, { value?: number; qualifyingHomeValue?: number }>();
    for (const parent of parents) {
      const value = field === 'netValue'
        ? (form.get(parent.id) === '' ? undefined : Number(form.get(parent.id)))
        : readAmount(parent.id);
      const qualifyingHomeValue = field === 'propertyValue' ? readAmount(`qualifying-home-${parent.id}`) : undefined;
      if (Number.isNaN(value) || Number.isNaN(qualifyingHomeValue)) {
        setPropertyError(`Enter valid property and home values for ${parent.name}, such as £250,000 or 250000.50.`);
        return;
      }
      if ((qualifyingHomeValue ?? 0) > (value ?? 0)) {
        setPropertyError(`The qualifying home value for ${parent.name} must be within their total net property value.`);
        return;
      }
      values.set(parent.id, { value, qualifyingHomeValue });
    }
    setData(current => ({
      ...current,
      inheritanceEstates: parents.flatMap(parent => {
        const entered = values.get(parent.id);
        const value = entered?.value;
        const existing = current.inheritanceEstates?.find(estate => estate.personId === parent.id);
        const estate: InheritanceEstate = {
          ...existing,
          personId: parent.id,
          [field]: value,
          qualifyingHomeValue: field === 'propertyValue' ? entered?.qualifyingHomeValue : existing?.qualifyingHomeValue,
          netValueIncludesSipps: field === 'netValue'
            ? (value !== undefined && form.has(`includes-sipps-${parent.id}`) ? true : undefined)
            : existing?.netValueIncludesSipps,
        };
        return estate.netValue === undefined && estate.propertyValue === undefined ? [] : [estate];
      }),
    }));
    if (field === 'propertyValue') {
      setPropertyError('');
      setPropertyApplied(true);
    }
  }

  return <>
    {hasParentSipps && <section className="card section">
      <div className="card-head"><h2>SIPPs and Inheritance Tax</h2></div>
      {!pensionRulesInForce && <label className="no-print">
        <input type="checkbox" checked={includeFuturePensionRules} onChange={event => setIncludeFuturePensionRules(event.target.checked)} /> Apply the rules from 6 April 2027
      </label>}
      <p className="sub">{includeSipps
        ? 'This estimate treats the recorded SIPP balances as unused pension funds in scope.'
        : 'The current-rules estimate assumes discretionary SIPP benefits. Include any pension value already in scope in the parent’s saved net estate.'}{' '}
        <a className="link" href="https://www.gov.uk/government/publications/inheritance-tax-on-pensions-technical-note/technical-note-inheritance-tax-on-pensions">HMRC guidance on pension inheritance tax</a>
      </p>
    </section>}
    {parents.length === 2 && <section className="grid layout2" aria-label="Inheritance tax summary">
      <div className="card">
        <h2 className="stat-title">Parents’ estate in this estimate</h2>
        <div className="stat-value">{sum('netEstate')}</div>
        <p className="stat-foot">Uses current asset values and an assumed date of death of {ukDate(estimateDate)}.</p>
        <p className="stat-foot">Including recorded non-exempt gifts within seven years, the value considered for IHT is <strong>{sum('estateWithGifts')}</strong>.</p>
      </div>
      <div className="card">
        <h2 className="stat-title">Seven-year gifts added to the estate for IHT</h2>
        <fieldset className="no-print">
          <legend className="sub">Gift projection date</legend>
          <div className="toolbar">
            {giftProjectionYears.map(years => <label key={years} className="sub">
              <input type="radio" name="gift-projection-years" checked={giftYearsAhead === years} onChange={() => setGiftYearsAhead(years)} />
              {years === 0 ? 'Today' : `In ${years} ${years === 1 ? 'year' : 'years'}`}
            </label>)}
          </div>
        </fieldset>
        <div aria-live="polite">
          <div className="stat-value">{sum('projectedGifts')}</div>
          <p className="stat-foot">Recorded gifts from both parents within seven years of {ukDate(giftProjectionDate)}, after recorded exemptions.</p>
          <p className="stat-foot">Estimated IHT on these gifts after taper relief <strong>{sum('projectedGiftTax')}</strong></p>
        </div>
      </div>
    </section>}
    <section className="card section">
      <div className="card-head"><h2>Parents’ estate values</h2><span>As of {ukDate(today)}</span></div>
      <p className="sub">The estimate assumes both parents die on {ukDate(estimateDate)} and each leaves a separate estate. Only recorded, non-exempt gifts within seven years enter the calculation. Children’s balances and earnings are excluded.</p>
      {parents.length !== 2 && <div className="notice">Assign the Parent category to exactly two family members to show the combined estimate. <button className="link" onClick={openFamily}>Manage family members</button></div>}
      <div>
        {estimates.map(({ parent, savings, override, propertyValue, companyShare, pensionAdded }) => <div className="mat-row" key={parent.id}>
          <span>{parent.name} · estate including property{companyShare > 0 ? ' and company assets' : ''}{pensionAdded > 0 ? ' and recorded SIPPs' : ''}</span><strong>{gbp((override?.netValue ?? savings + companyShare) + propertyValue + pensionAdded)}</strong>
        </div>)}
      </div>
      {parents.length > 0 && <form onSubmit={event => saveEstateValues(event, 'netValue')}>
        <p className="sub">Enter each parent’s total net value of assets they still own, with property entered in the section below. Leave SIPP balances out of this amount when the app adds them automatically, or tick the box if they are already included. Include bank accounts, investments, valuables and other assets that form part of their estate, less any debts you have yet to account for. Leave blank to use tracked balances and accrued interest for this part of the estate.</p>
        <p className="sub"><a className="link" href="https://www.gov.uk/valuing-estate-of-someone-who-died/estimate-estate-value">GOV.UK guide to valuing the estate</a></p>
        <div className="form-grid">
          {estimates.map(({ parent, savings, override }) => <div key={parent.id}>
            <label className="form-field">
              <span>{parent.name} · net estate excluding property (£)</span>
              <input className="field" name={parent.id} type="number" min="0" max="999999999999" step="0.01" defaultValue={override?.netValue} placeholder={String(Math.round(savings * 100) / 100)} />
            </label>
            <label className="sub"><input type="checkbox" name={`includes-sipps-${parent.id}`} defaultChecked={override?.netValueIncludesSipps} /> Saved net estate already includes recorded SIPPs</label>
          </div>)}
        </div>
        <div className="form-foot"><button className="btn primary">Save estate values</button></div>
      </form>}
    </section>

    {parents.length > 0 && <section className="card section">
      <div className="card-head"><h2>Property values</h2></div>
      <p className="sub">Enter the total net value of each parent’s share of their properties after outstanding mortgages. For jointly owned property, enter only each parent’s share in their field.</p>
      <p className="sub">For the residence nil-rate band, enter the portion of that net property value made up of a home the parent lived in that passes to direct descendants. Leave it blank if no share qualifies.</p>
      <div className="print-only">
        {estimates.map(({ parent, override }) => <div className="mat-row" key={parent.id}>
          <span>{parent.name}</span><strong>{gbp(override?.propertyValue ?? 0)}</strong>
        </div>)}
      </div>
      <form onSubmit={event => saveEstateValues(event, 'propertyValue')} onChange={() => {
        setPropertyApplied(false);
        setPropertyError('');
      }}>
        <div className="form-grid">
          {estimates.map(({ parent, override }) => <div key={parent.id}>
            <label className="form-field">
              <span>{parent.name} · net property value (£)</span>
              <input className="field" name={parent.id} type="text" inputMode="decimal" defaultValue={override?.propertyValue} placeholder="0" />
            </label>
            <label className="form-field">
              <span>{parent.name} · qualifying home share (£)</span>
              <input className="field" name={`qualifying-home-${parent.id}`} type="text" inputMode="decimal" defaultValue={override?.qualifyingHomeValue} />
            </label>
          </div>)}
        </div>
        {propertyError && <p className="notice" role="alert">{propertyError}</p>}
        <div className="form-foot"><button className="btn primary">{cloudControls ? 'Apply property values' : 'Save property values'}</button></div>
      </form>
      {propertyApplied && <div className="no-print">
        <p className="sub" role="status">{cloudControls
          ? 'Property values applied to the estimate. Use Save changes to sync your edits to Supabase.'
          : 'Property values updated in the estimate.'}</p>
        {cloudControls && <div className="toolbar">{cloudControls}</div>}
      </div>}
    </section>}

    {parents.length === 2 && <section className="card section">
      <div className="card-head"><h2>Estimated Inheritance Tax</h2><strong>{sum('totalTax')}</strong></div>
      <div className="table-scroll"><table>
        <thead><tr><th scope="col">Calculation</th>{estimates.map(({ parent }) => <th scope="col" key={parent.id}>{parent.name}</th>)}<th scope="col">Combined</th></tr></thead>
        <tbody>
          {([
            ['Property included in estate', 'propertyValue'],
            ['Recorded SIPP balances', 'pensionValue'],
            ['SIPP value added to net estate', 'pensionAdded'],
            ['Estate plus gifts in scope', 'estateWithGifts'],
            ['Less non-exempt gifts within seven years', 'counted'],
            ['Remaining net estate', 'netEstate'],
            ['Basic nil-rate band available for estate', 'bandRemaining'],
            ['Residence nil-rate band', 'residenceAllowance'],
            ['Inheritance Tax on estate', 'estateTax'],
            ['Add Inheritance Tax on gifts after taper', 'giftTax'],
            ['Total estimated Inheritance Tax', 'totalTax'],
          ] as const).map(([label, key]) => <tr key={key}>
            <th scope="row">{label}</th>
            {estimates.map(estimate => <td key={estimate.parent.id}>{gbp(estimate[key])}</td>)}
            <td className="money">{sum(key)}</td>
          </tr>)}
        </tbody>
      </table></div>
      <p className="sub">Each parent’s £325,000 nil-rate band goes against their oldest in-scope gifts first. Estate tax is 40% above the remaining basic band and any qualifying residence nil-rate band. The residence band is capped at £175,000 per parent and falls by £1 for every £2 the net estate exceeds £2 million. This estimate uses the gift exemptions you enter and treats both parents as separate estates. Spouse exemptions, transferable bands and other reliefs are outside this estimate. <a className="link" href="https://www.gov.uk/guidance/inheritance-tax-residence-nil-rate-band">HMRC residence guidance</a> <a className="link" href="https://www.gov.uk/guidance/work-out-inheritance-tax-due-on-gifts">HMRC gift guidance</a></p>
    </section>}

    <section className="card section no-print">
      <div className="card-head"><h2>{editing ? 'Edit cash gift' : 'Record a cash gift'}</h2></div>
      {parents.length > 0 && children.length > 0 ? <form key={formKey} onSubmit={saveGift}>
        <div className="form-grid">
          <label className="form-field"><span>From</span><select name="donor" required defaultValue={editing?.donorId ?? ''}><option value="" disabled>Select a parent</option>{parents.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          <label className="form-field"><span>To</span><select name="recipient" required defaultValue={editing?.recipientId ?? ''}><option value="" disabled>Select a child</option>{children.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          <label className="form-field"><span>Gift date</span><input name="date" type="date" required max={today} defaultValue={editing?.date ?? today} /></label>
          <label className="form-field"><span>Gift amount (£)</span><input name="amount" type="number" required min="0.01" max="999999999999" step="0.01" defaultValue={editing?.amount} /></label>
          <label className="form-field"><span>Exempt portion (£)</span><input name="exempt" type="number" min="0" max="999999999999" step="0.01" defaultValue={editing?.exempt ?? 0} /></label>
        </div>
        {error && <p className="notice" role="alert">{error}</p>}
        <div className="form-foot">
          {editing && <button type="button" className="btn" onClick={() => { setEditing(undefined); refreshForm(key => key + 1); setError(''); }}>Cancel</button>}
          <button className="btn primary">{editing ? 'Save gift' : 'Add gift'}</button>
        </div>
      </form> : <p className="sub">Categorise a parent and a child to record a gift. <button className="link" onClick={openFamily}>Manage family members</button></p>}
    </section>

    <section className="card section">
      <div className="card-head"><h2>Children’s gift history</h2></div>
      <p className="sub">Gift amounts show the source and date of money each child received. Investment balances are tracked separately.</p>
      <div className="no-print">
        <p className="sub">Imported gifts start with £0 recorded as exempt. Use Edit to enter any applicable exemption.</p>
        <div className="toolbar">
          <label className="form-field"><span>Choose gift JSON</span>
            <input type="file" accept=".json,application/json" onChange={event => void readGiftFile(event.currentTarget)} />
          </label>
          <button className="btn" type="button" disabled={!giftImport} onClick={applyGiftImport}>Import gifts</button>
        </div>
        {importMessage && <p className="notice" role="status">{importMessage}</p>}
      </div>
      {!children.length && <p className="sub">No children are recorded in the family workspace.</p>}
      {children.map(child => {
        const received = rows.filter(({ gift }) => gift.recipientId === child.id);
        return <section key={child.id} aria-labelledby={`gifts-${child.id}`}>
          <div className="mat-row">
            <h3 id={`gifts-${child.id}`}>{child.name}</h3>
            <span>{received.length} {received.length === 1 ? 'gift' : 'gifts'} · <strong>{gbp(received.reduce((total, { gift }) => total + gift.amount, 0))}</strong></span>
          </div>
          {received.length ? <div className="table-scroll"><table aria-labelledby={`gifts-${child.id}`}>
            <thead><tr>{['Date', 'From', 'Amount', 'Exempt', 'Status', 'Band used', 'Tax rate', 'Gift tax', 'Actions'].map(label => <th scope="col" key={label} className={label === 'Actions' ? 'no-print' : undefined}>{label}</th>)}</tr></thead>
            <tbody>{received.map(({ gift, rate, status, bandUsed, tax }) => <tr key={gift.id}>
              <td>{ukDate(gift.date)}</td>
              <td>{data.people.find(person => person.id === gift.donorId)?.name}</td>
              <td>{gbp(gift.amount)}</td><td>{gbp(gift.exempt)}</td><td>{status}</td>
              <td>{gbp(bandUsed)}</td><td>{status === 'Within 7 years' ? `${rate}%` : '—'}</td><td className="money">{gbp(tax)}</td>
              <td className="no-print"><div className="actions">
                <button className="btn" onClick={() => { setEditing(gift); refreshForm(key => key + 1); setError(''); }}>Edit</button>
                <button className="btn" onClick={() => {
                  if (!window.confirm('Delete this gift?')) return;
                  setData(current => ({ ...current, inheritanceGifts: (current.inheritanceGifts ?? []).filter(row => row.id !== gift.id) }));
                  if (editing?.id === gift.id) { setEditing(undefined); refreshForm(key => key + 1); setError(''); }
                }}>Delete</button>
              </div></td>
            </tr>)}</tbody>
          </table></div> : <p className="sub">No cash gifts recorded.</p>}
        </section>;
      })}
    </section>
  </>;
}
