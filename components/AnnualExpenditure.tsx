'use client';

import { useState, type FormEvent } from 'react';
import { gbp } from '../lib/utils/format';
import type { AnnualExpense } from '../types';

function readExpenses(source: string) {
  const expenses: AnnualExpense[] = [];
  const invalidLines: number[] = [];
  let category: string | undefined;
  let unusedHeading: number | undefined;
  source.split(/\r\n?|\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const fields = line.trim().split(/\t+/);
    const [label, amount, ...noteFields] = fields.length > 1
      ? fields
      : line.trim().split(/\s+[-–—]\s+|:\s*/);
    if (amount === undefined) {
      if (unusedHeading !== undefined) invalidLines.push(unusedHeading);
      category = label;
      unusedHeading = index + 1;
      return;
    }
    const match = amount.trim().match(/^£?\s*(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/);
    const name = label.trim();
    if (!match || !name) {
      invalidLines.push(index + 1);
      return;
    }
    const annualPence = Number(match[1].replaceAll(',', '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
    if (!Number.isSafeInteger(annualPence)) {
      invalidLines.push(index + 1);
      return;
    }
    expenses.push({ name, annualPence, category, notes: noteFields.join(' ').trim() || undefined });
    unusedHeading = undefined;
  });
  if (unusedHeading !== undefined) invalidLines.push(unusedHeading);
  return { expenses, invalidLines: invalidLines.sort((a, b) => a - b) };
}

const expenseCategory = (expense: AnnualExpense) => expense.category?.trim() || 'Uncategorised';
const totalPence = (expenses: AnnualExpense[]) => expenses.reduce((sum, expense) => sum + expense.annualPence, 0);

function ExpenseTable({ expenses, filtered = false, onEdit }: {
  expenses: AnnualExpense[];
  filtered?: boolean;
  onEdit?: (expense: AnnualExpense) => void;
}) {
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(() => new Set());
  const groups = new Map<string, AnnualExpense[]>();
  for (const expense of expenses) {
    const category = expenseCategory(expense);
    const items = groups.get(category);
    if (items) items.push(expense);
    else groups.set(category, [expense]);
  }
  return <div>
    {Array.from(groups, ([category, items]) => <section className="expense-category" key={category}>
      <h3>
        <button type="button" aria-expanded={!collapsedCategories.has(category)} onClick={() => {
          setCollapsedCategories(current => {
            const next = new Set(current);
            if (next.has(category)) next.delete(category);
            else next.add(category);
            return next;
          });
        }}>
          <span className="expense-category-name">{category}</span>
          <span className="money">{gbp(totalPence(items) / 100)}</span>
        </button>
      </h3>
      <div className={`table-scroll${collapsedCategories.has(category) ? ' expense-rows-collapsed' : ''}`}>
        <table className="expense-table" aria-label={`${category} expenses`}>
          <thead><tr><th scope="col">Expense</th><th scope="col">Forecast per year</th><th scope="col">Notes</th>{onEdit && <th scope="col" className="no-print">Actions</th>}</tr></thead>
          <tbody>
            {items.map((expense, index) => <tr key={index}>
              <th scope="row">{expense.name}</th>
              <td className="money">{gbp(expense.annualPence / 100)}</td><td>{expense.notes || '—'}</td>
              {onEdit && <td className="no-print"><button type="button" className="btn" aria-label={`Edit ${expense.name} in ${category}`} onClick={() => onEdit(expense)}>Edit</button></td>}
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>)}
    <div className="expense-total strong">
      <span>{filtered ? 'Filtered annual total' : 'Annual total'}</span>
      <span className="money">{gbp(totalPence(expenses) / 100)}</span>
    </div>
  </div>;
}

export default function AnnualExpenditure({ expenses, onChange }: {
  expenses: AnnualExpense[];
  onChange: (expenses: AnnualExpense[]) => void;
}) {
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<AnnualExpense | null>();
  const [editError, setEditError] = useState('');
  const [editMessage, setEditMessage] = useState('');
  const categories = Array.from(new Set(expenses.map(expenseCategory)));
  const selectedCategory = categories.includes(categoryFilter) ? categoryFilter : '';
  const query = search.trim().toLowerCase();
  const filtered = Boolean(selectedCategory || query);
  const visibleExpenses = expenses.filter(expense =>
    (!selectedCategory || expenseCategory(expense) === selectedCategory)
    && (!query || [expense.name, expense.notes].some(value => value?.toLowerCase().includes(query)))
  );
  const { expenses: preview, invalidLines } = readExpenses(source);
  const validTotal = Number.isSafeInteger(totalPence(preview));
  const canImport = !loading && preview.length > 0 && !invalidLines.length && validTotal;

  function openEditor(expense: AnnualExpense | null) {
    setEditing(expense);
    setEditError('');
    setEditMessage('');
  }

  function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    const amount = String(form.get('amount'));
    const annualPence = Math.round(Number(amount) * 100);
    if (!name || !/^\d+(?:\.\d{1,2})?$/.test(amount) || !Number.isSafeInteger(annualPence)) {
      setEditError('Enter an expense name and a non-negative annual amount with up to two decimal places.');
      return;
    }
    const expense = {
      name,
      annualPence,
      category: String(form.get('category')).trim() || undefined,
      notes: String(form.get('notes')).trim() || undefined,
    };
    const updated = editing ? expenses.map(item => item === editing ? expense : item) : [...expenses, expense];
    if (!Number.isSafeInteger(totalPence(updated))) {
      setEditError('The annual total is too large to save.');
      return;
    }
    onChange(updated);
    setEditing(undefined);
    setCategoryFilter('');
    setSearch('');
    setEditMessage(editing ? 'Expense updated.' : 'Expense added.');
  }

  async function loadFile(file?: File) {
    if (!file) return;
    setLoading(true);
    setError('');
    setMessage('');
    try {
      setSource(await file.text());
    } catch {
      setError('The text file could not be read. Try again or paste its contents below.');
    } finally {
      setLoading(false);
    }
  }

  return <>
    <section className="card">
      <div className="card-head">
        <h2>Forecast expenses</h2>
        <button type="button" className="btn primary no-print" onClick={() => openEditor(null)}>Add expense</button>
      </div>
      {editMessage && <p className="sub no-print" role="status">{editMessage}</p>}
      {expenses.length ? <>
        <div className="stat-title">Total annual forecast</div>
        <div className="stat-value">{gbp(totalPence(expenses) / 100)}</div>
        <p className="sub">{expenses.length} expenses across {categories.length} {categories.length === 1 ? 'category' : 'categories'}</p>
        <div className="toolbar expense-filters no-print">
          <label className="form-field">
            <span>Category</span>
            <select value={selectedCategory} onChange={event => setCategoryFilter(event.target.value)}>
              <option value="">All categories</option>
              {categories.map(category => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label className="form-field">
            <span>Search expenses and notes</span>
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          {filtered && <button type="button" className="btn" onClick={() => {
            setCategoryFilter('');
            setSearch('');
          }}>Clear filters</button>}
        </div>
        {filtered && <p className="sub" role="status">
          Showing {visibleExpenses.length} of {expenses.length} expenses · {gbp(totalPence(visibleExpenses) / 100)} per year
        </p>}
        {visibleExpenses.length > 0
          ? <ExpenseTable key={JSON.stringify([selectedCategory, query])} expenses={visibleExpenses} filtered={filtered} onEdit={openEditor} />
          : <p className="empty">No expenses match these filters.</p>}
      </> : <p className="sub">No forecast expenses yet.</p>}
    </section>
    <section className="card section no-print">
      <div className="card-head"><h2>Import from plain text</h2></div>
      <p className="sub" id="expense-import-format">Use a heading for each category and one expense per line. Separate the expense, annual amount in pounds and optional notes with tabs.</p>
      <label className="form-field">
        <span>Choose a text file</span>
        <input type="file" accept=".txt,text/plain" disabled={loading} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          void loadFile(file);
        }} />
      </label>
      <label className="form-field">
        <span>Forecast text</span>
        <textarea rows={6} aria-describedby="expense-import-format" value={source} disabled={loading}
          onChange={event => { setSource(event.target.value); setError(''); setMessage(''); }} />
      </label>
      {error && <p className="notice" role="alert">{error}</p>}
      {invalidLines.length > 0 && <p className="notice" role="alert">Check the expense format on {invalidLines.length === 1 ? 'line' : 'lines'} {invalidLines.join(', ')}.</p>}
      {!validTotal && <p className="notice" role="alert">The annual total is too large to import.</p>}
      {canImport && <>
        <div className="card-head"><h2>Import preview</h2></div>
        <ExpenseTable expenses={preview} />
        <div className="form-foot">
          <button type="button" className="btn primary" onClick={() => {
            onChange(preview);
            setSource('');
            setCategoryFilter('');
            setSearch('');
            setEditMessage('');
            setMessage('Forecast imported.');
          }}>{expenses.length ? 'Replace existing forecast' : 'Import forecast'}</button>
        </div>
      </>}
      {message && <p className="sub" role="status">{message}</p>}
    </section>
    {editing !== undefined && <div className="modal-back no-print">
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="expense-editor-title">
        <h2 id="expense-editor-title">{editing ? 'Edit expense' : 'Add expense'}</h2>
        <form onSubmit={saveExpense} onKeyDown={event => {
          if (event.key === 'Escape') setEditing(undefined);
        }}>
          <div className="form-grid">
            <label className="form-field">
              <span>Expense name</span><input name="name" required autoFocus defaultValue={editing?.name} />
            </label>
            <label className="form-field">
              <span>Annual amount (£)</span>
              <input name="amount" type="number" min="0" step="0.01" required
                defaultValue={editing ? (editing.annualPence / 100).toFixed(2) : undefined} />
            </label>
            <label className="form-field">
              <span>Category</span><input name="category" list="expense-categories" defaultValue={editing ? editing.category : selectedCategory} />
              <datalist id="expense-categories">
                {categories.map(category => <option value={category} key={category} />)}
              </datalist>
            </label>
            <label className="form-field">
              <span>Notes</span><textarea name="notes" defaultValue={editing?.notes} />
            </label>
          </div>
          {editError && <p role="alert" className="notice">{editError}</p>}
          <div className="form-foot">
            {editing && <button type="button" className="btn danger" onClick={() => {
              if (!window.confirm(`Delete ${editing.name} from the forecast?`)) return;
              onChange(expenses.filter(expense => expense !== editing));
              setEditing(undefined);
              setEditMessage('Expense deleted.');
            }}>Delete expense</button>}
            <button type="button" className="btn" onClick={() => setEditing(undefined)}>Cancel</button>
            <button type="submit" className="btn primary">Save expense</button>
          </div>
        </form>
      </section>
    </div>}
  </>;
}
