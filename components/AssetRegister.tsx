'use client';

import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { CompanyAsset, DataState, FinancialAsset, Sipp } from '../types';
import { companyInstitution, sippProvider } from '../lib/calculations/institutions';
import { annualSippInterest, defaultSippRate, validSippRate } from '../lib/calculations/pensions';
import { gbp, gbpWithHalfPence } from '../lib/utils/format';

type Props = {
  kind: 'company' | 'pensions';
  data: DataState;
  setData: Dispatch<SetStateAction<DataState>>;
  openFamily: () => void;
};

type RegisterRow = FinancialAsset & Partial<Pick<Sipp, 'personId' | 'provider' | 'rate'> & Pick<CompanyAsset, 'institution'>>;

export default function AssetRegister({ kind, data, setData, openFamily }: Props) {
  const [editing, setEditing] = useState<RegisterRow | null>();
  const [error, setError] = useState('');
  const company = kind === 'company';
  const itemName = company ? 'asset' : 'SIPP';
  const rows: RegisterRow[] = (company ? data.companyAssets : data.sipps) ?? [];
  const parents = data.people.filter(person => person.role === 'Parent');
  const totalPence = rows.reduce((total, row) => total + Math.round(row.value * 100), 0);
  const share = gbpWithHalfPence(totalPence / 200);

  function openForm(row: RegisterRow | null) {
    setError('');
    setEditing(row);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    const rawValue = String(form.get('value')).trim();
    const value = Number(rawValue);
    const notes = String(form.get('notes')).trim();
    const institution = String(form.get('institution') ?? '').trim();
    const provider = String(form.get('provider') ?? '').trim();
    const personId = String(form.get('personId') ?? '');
    const rawRate = String(form.get('rate') ?? '').trim();
    const rate = Number(rawRate);
    if (!name || !rawValue || !Number.isFinite(value) || value < 0
      || value > 999999999999 || Number(value.toFixed(2)) !== value
      || (!company && !data.people.some(person => person.id === personId))) {
      setError('Enter a name, a valid value in pounds and, for a SIPP, an account holder.');
      return;
    }
    if (!company && (!rawRate || !validSippRate(rate))) {
      setError('Enter a non-negative annual interest rate.');
      return;
    }

    const asset = { id: editing?.id ?? crypto.randomUUID(), name, value, notes };
    setData(current => company
      ? { ...current, companyAssets: [...(current.companyAssets ?? []).filter(row => row.id !== asset.id), { ...asset, institution: institution || undefined }] }
      : { ...current, sipps: [...(current.sipps ?? []).filter(row => row.id !== asset.id), { ...asset, personId, provider: provider || undefined, rate }] });
    setEditing(undefined);
  }

  function remove(row: RegisterRow) {
    if (!window.confirm(`Delete ${row.name}?`)) return;
    setData(current => company
      ? { ...current, companyAssets: current.companyAssets?.filter(asset => asset.id !== row.id) }
      : { ...current, sipps: current.sipps?.filter(sipp => sipp.id !== row.id) });
    if (editing?.id === row.id) setEditing(undefined);
  }

  return <>
    <div className="grid stats">
      <div className="card">
        <div className="stat-title">{company ? 'Total company assets' : 'Total SIPP value'}</div>
        <div className="stat-value">{gbp(totalPence / 100)}</div>
      </div>
      {company && (parents.length === 2 ? parents.map(parent => parent.name) : ['Parent 1', 'Parent 2']).map((name, index) =>
        <div className="card" key={index}>
          <div className="stat-title">{name} · 50% share</div>
          <div className="stat-value">{share}</div>
        </div>
      )}
    </div>
    {company && parents.length !== 2 && <div className="notice">
      Mark exactly two family members as Parent to show their names against the shares.{' '}
      <button className="link" onClick={openFamily}>Manage family members</button>
    </div>}
    {company && <div className="notice" style={{ marginTop: 16, fontSize: '110%' }}>
      <strong>Company information to obtain</strong><br />
      ... for info contact RAA North East Ltd (Richmond Accountant &amp; Advisory), Wynyard: <a className="link" href="mailto:sedgefield@raa-uk.com">sedgefield@raa-uk.com</a>
      {' '}or <a className="link" href="mailto:Helena.Rutter@raa-uk.com">Helena.Rutter@raa-uk.com</a>.
    </div>}
    {!company && data.people.length === 0 && <div className="notice no-print">
      Add a family member before recording a SIPP.{' '}
      <button className="link" onClick={openFamily}>Manage family members</button>
    </div>}
    {(company || data.people.length > 0) && <div className="toolbar">
      <button className="btn primary" onClick={() => openForm(null)}><Plus size={14} /> Add {itemName}</button>
    </div>}
    {editing !== undefined && <section className="card section no-print">
      <div className="card-head"><h2>{editing ? 'Edit' : 'Add'} {itemName}</h2></div>
      <form key={editing?.id ?? 'new'} onSubmit={save}>
        <div className="form-grid">
          <label className="form-field">
            <span>{company ? 'Asset name' : 'Pension name'}</span>
            <input name="name" defaultValue={editing?.name} required />
          </label>
          {company && <label className="form-field">
            <span>Financial institution (if applicable)</span>
            <input name="institution" defaultValue={editing ? companyInstitution(editing) : ''} />
          </label>}
          {!company && <label className="form-field">
            <span>Provider</span>
            <input name="provider" defaultValue={editing ? sippProvider(editing) : ''} required />
          </label>}
          {!company && <label className="form-field">
            <span>Account holder</span>
            <select name="personId" defaultValue={editing?.personId ?? ''} required>
              <option value="" disabled>Select a family member</option>
              {data.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>}
          <label className="form-field">
            <span>Current value (£)</span>
            <input name="value" type="number" min="0" max="999999999999" step="0.01" defaultValue={editing?.value} required />
          </label>
          {!company && <label className="form-field">
            <span>Annual interest rate (%)</span>
            <input name="rate" type="number" min="0" step="any" defaultValue={editing?.rate ?? defaultSippRate} required />
          </label>}
          <label className="form-field">
            <span>Notes</span>
            <input name="notes" defaultValue={editing?.notes} />
          </label>
        </div>
        {error && <p className="notice" role="alert">{error}</p>}
        <div className="form-foot">
          <button className="btn" type="button" onClick={() => setEditing(undefined)}>Cancel</button>
          <button className="btn primary">Save {itemName}</button>
        </div>
      </form>
    </section>}
    <section className="card section">
      {rows.length ? <div className="table-scroll"><table>
        <thead><tr>
          <th scope="col">{company ? 'Asset' : 'Provider / pension name'}</th>
          {!company && <><th scope="col">Provider</th><th scope="col">Account holder</th></>}
          {company && <th scope="col">Institution</th>}
          <th scope="col">Current value</th>
          {!company && <><th scope="col">Annual rate</th><th scope="col">Estimated annual interest (non-taxable)</th></>}
          <th scope="col">Notes</th>
          <th scope="col" className="no-print">Actions</th>
        </tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <td className="strong">{row.name}</td>
          {!company && <><td>{sippProvider(row)}</td><td>{data.people.find(person => person.id === row.personId)?.name}</td></>}
          {company && <td>{companyInstitution(row) ?? '—'}</td>}
          <td className="money">{gbp(row.value)}</td>
          {!company && <>
            <td>{row.rate ?? defaultSippRate}%</td>
            <td className="money">{gbp(annualSippInterest(row))}</td>
          </>}
          <td>{row.notes || '—'}</td>
          <td className="no-print"><div className="actions">
            <button className="icon-btn" aria-label={`Edit ${row.name}`} onClick={() => openForm(row)}><Pencil size={14} /></button>
            <button className="icon-btn" aria-label={`Delete ${row.name}`} onClick={() => remove(row)}><Trash2 size={14} /></button>
          </div></td>
        </tr>)}</tbody>
      </table></div> : <div className="empty">{company ? 'No company assets recorded.' : 'No SIPPs recorded.'}</div>}
    </section>
  </>;
}
