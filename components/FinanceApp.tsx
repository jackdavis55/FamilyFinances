'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState, type FormEvent } from 'react';
import { loadData, resetData, saveData } from '../lib/data/repository';
import { validateDataState } from '../lib/data/validate';
import type { DataState } from '../types';
import Dashboard from './Dashboard';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export default function FinanceApp({ allowLocal }: { allowLocal: boolean }) {
  const [client, setClient] = useState<SupabaseClient>();
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!url && !publishableKey && allowLocal) return;
    if (!url || !publishableKey?.startsWith('sb_publishable_')) {
      setProblem('Configure the Supabase project URL and publishable key for this deployment.');
      return;
    }
    try {
      setClient(createClient(url, publishableKey, { auth: { detectSessionInUrl: false } }));
    } catch {
      setProblem('Check the Supabase project URL and publishable key.');
    }
  }, [allowLocal]);

  if (!url && !publishableKey && allowLocal) return <LocalDashboard />;
  if (problem) return <main className="content"><h1>Family Finance Manager</h1><p role="alert">{problem}</p></main>;
  if (!client) return <main className="content" role="status">Connecting to Supabase…</main>;
  return <CloudSession client={client} />;
}

function LocalDashboard() {
  const [data, setData] = useState<DataState>();
  useEffect(() => { setData(loadData()); }, []);
  useEffect(() => { if (data) saveData(data); }, [data]);

  if (!data) return <main className="content" role="status">Loading your local records…</main>;
  return <Dashboard data={data} setData={setData} resetLocal={() => setData(resetData())} />;
}

function CloudSession({ client }: { client: SupabaseClient }) {
  const [userId, setUserId] = useState<string | null>();
  const [status, setStatus] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, [client]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('');
    setSigningIn(true);
    const form = new FormData(event.currentTarget);
    try {
      const { error } = await client.auth.signInWithPassword({
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      });
      if (error) setStatus('Sign-in failed. Check your email and password and try again.');
    } catch {
      setStatus('Could not connect to Supabase. Try again.');
    } finally {
      setSigningIn(false);
    }
  }

  if (userId === undefined) return <main className="content" role="status">Checking your session…</main>;
  if (userId) return <CloudDashboard key={userId} client={client} userId={userId} />;
  return <main className="content">
    <section className="card sign-in">
      <h1>Family Finance Manager</h1>
      <form onSubmit={signIn}>
        <label className="form-field"><span>Email</span><input name="email" type="email" autoComplete="username" required /></label>
        <label className="form-field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
        {status && <p role="alert" className="notice">{status}</p>}
        <button className="btn primary" disabled={signingIn}>{signingIn ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </section>
  </main>;
}

function CloudDashboard({ client, userId }: { client: SupabaseClient; userId: string }) {
  const [data, setData] = useState<DataState>();
  const [saved, setSaved] = useState<{ data: DataState; revision: number }>();
  const [loadingError, setLoadingError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const dirty = !!saved && data !== saved.data;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data: row, error } = await client.from('finance_workspace')
          .select('data, revision').eq('owner_id', userId).abortSignal(controller.signal).single();
        if (controller.signal.aborted) return;
        if (error || !row || !validateDataState(row.data)) {
          setLoadingError(true);
          return;
        }
        setData(row.data);
        setSaved({ data: row.data, revision: row.revision });
      } catch {
        if (!controller.signal.aborted) setLoadingError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [client, userId, loadAttempt]);

  useEffect(() => {
    if (!dirty) return;
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [dirty]);

  async function save() {
    if (!data || !saved || !dirty || busy) return;
    if (!validateDataState(data)) {
      setMessage('These records did not pass validation and were kept in this tab.');
      return;
    }
    setBusy(true);
    setMessage('');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const revision = saved.revision + 1;
      const { data: row, error } = await client.from('finance_workspace')
        .update({ data, revision }).eq('owner_id', userId).eq('revision', saved.revision)
        .select('revision').abortSignal(controller.signal).maybeSingle();
      if (error) throw error;
      if (!row) {
        setMessage('The saved version has changed or access was removed. Export your edits from Settings before reloading.');
        return;
      }
      setSaved({ data, revision: row.revision });
    } catch {
      setMessage(controller.signal.aborted
        ? 'Save timed out. Your edits are still here; try Save changes again or export them from Settings.'
        : 'Could not confirm the save. Your edits are still here; try again or export them from Settings.');
    } finally {
      window.clearTimeout(timeout);
      setBusy(false);
    }
  }

  async function signOut() {
    if (busy || (dirty && !window.confirm('Sign out and discard unsaved edits?'))) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      setMessage('Could not sign out. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const signOutButton = <button className="btn" disabled={busy} onClick={signOut}>Sign out</button>;
  if (!data) return <main className="content">
    {loadingError ? <>
      <p role="alert">Could not load your workspace. Check that the database setup was applied for your account.</p>
      <button className="btn" onClick={() => { setLoadingError(false); setLoadAttempt(attempt => attempt + 1); }}>Retry</button>
      {signOutButton}
    </> : <p role="status">Loading your workspace…</p>}
    {message && <p role="alert">{message}</p>}
  </main>;

  return <Dashboard data={data} setData={setData} cloudControls={<>
    <span className="sub" role="status">{dirty ? 'Unsaved changes' : 'Saved in Supabase'}</span>
    <button className="btn primary" disabled={!dirty || busy} onClick={save}>{busy && dirty ? 'Saving…' : 'Save changes'}</button>
    {signOutButton}
    {message && <span role="alert">{message}</span>}
  </>} />;
}
