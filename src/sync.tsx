import { useState, useSyncExternalStore } from 'react';
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { Data } from './types';
import { applyRecord, recordsOf, valueOf } from './syncRecords';
import { SUPABASE_URL, SUPABASE_KEY } from './config';
import { Icon } from './components';

// ---------- Status shared with the UI ----------
export type SyncStatus = { configured: boolean; email: string | null; phase: 'off' | 'syncing' | 'ok' | 'offline' | 'error'; last: number | null; error?: string; pending: number };
let status: SyncStatus = { configured: !!(SUPABASE_URL && SUPABASE_KEY), email: null, phase: 'off', last: null, pending: 0 };
const subs = new Set<() => void>();
const setStatus = (p: Partial<SyncStatus>) => { status = { ...status, ...p }; subs.forEach(f => f()); };
export const getSyncStatus = () => status;
export const useSyncStatus = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => status);

// ---------- Engine ----------
interface Host { get: () => Data | null; apply: (fn: (d: Data) => void) => void; }
interface Meta { userId: string | null; cursor: string | null; dirty: string[] }
const META_KEY = 'fuel-sync-meta';
let host: Host | null = null;
let sb: SupabaseClient | null = null;
let session: Session | null = null;
let meta: Meta = { userId: null, cursor: null, dirty: [] };
let running = false, again = false, timer: number | undefined, debounce: number | undefined;

const saveMeta = () => idbSet(META_KEY, meta).catch(() => {});

export async function attachSync(h: Host) {
  host = h;
  if (!status.configured) return;
  meta = { ...meta, ...((await idbGet(META_KEY).catch(() => null)) as Meta | null ?? {}) };
  sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'fuel-auth' } });
  const { data } = await sb.auth.getSession();
  await onSession(data.session);
  sb.auth.onAuthStateChange((_e, s) => { if (s?.user?.id !== session?.user?.id) onSession(s); else session = s; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSoon(0); });
  window.addEventListener('online', () => syncSoon(0));
  window.setInterval(() => { if (document.visibilityState === 'visible') syncSoon(0); }, 30000);
}

async function onSession(s: Session | null) {
  session = s;
  if (!s) { setStatus({ email: null, phase: 'off' }); return; }
  setStatus({ email: s.user.email ?? null });
  if (meta.userId !== s.user.id) {
    // First sync for this account on this device: upload everything we have. Untouched records carry
    // stamp 1, so anything the account already has (newer) wins over this device's defaults.
    const d = host?.get();
    meta = { userId: s.user.id, cursor: null, dirty: d ? [...recordsOf(d).keys()] : [] };
    saveMeta();
  }
  syncSoon(0);
}

/** Called by the store after each local edit with the keys that changed. */
export function noteLocalChanges(keys: string[]) {
  if (!keys.length || !meta.userId) return;
  const s = new Set(meta.dirty); keys.forEach(k => s.add(k)); meta.dirty = [...s];
  setStatus({ pending: meta.dirty.length }); saveMeta(); syncSoon(2000);
}

export function syncSoon(ms: number) {
  if (!session) return;
  clearTimeout(debounce);
  debounce = window.setTimeout(() => { void runSync(); }, ms);
}

async function runSync() {
  if (!sb || !session || !host) return;
  if (running) { again = true; return; }
  running = true;
  setStatus({ phase: 'syncing', error: undefined });
  try {
    if (!navigator.onLine) throw Object.assign(new Error('offline'), { offline: true });
    await pull();
    await push();
    setStatus({ phase: 'ok', last: Date.now(), pending: meta.dirty.length });
  } catch (e: any) {
    if ((globalThis as any).__SYNC_DEBUG) console.error('sync error', e);
    const offline = e?.offline || /fetch|network|Failed to fetch|Load failed/i.test(String(e?.message ?? e));
    setStatus({ phase: offline ? 'offline' : 'error', error: offline ? undefined : String(e?.message ?? e), pending: meta.dirty.length });
  } finally {
    running = false;
    clearTimeout(timer);
    if (again) { again = false; syncSoon(500); }
  }
}

async function pull() {
  for (let page = 0; page < 50; page++) {
    let q = sb!.from('fuel_records').select('key,data,u,deleted,server_at').order('server_at', { ascending: true }).order('key').limit(1000);
    if (meta.cursor) q = q.gt('server_at', meta.cursor);
    const { data: rows, error } = await q;
    if (error) throw error;
    if (!rows?.length) return;
    const dirty = new Set(meta.dirty);
    host!.apply(d => {
      d._stamps ??= {};
      for (const r of rows) {
        const mine = d._stamps[r.key] ?? 0;
        if (r.u > mine) { applyRecord(d, r.key, r.deleted ? null : r.data); d._stamps[r.key] = r.u; dirty.delete(r.key); }
        else if (r.u < mine) dirty.add(r.key); // ours is newer: make sure it gets uploaded
      }
    });
    meta.dirty = [...dirty];
    meta.cursor = rows[rows.length - 1].server_at;
    saveMeta();
    if (rows.length < 1000) return;
  }
}

async function push() {
  while (meta.dirty.length) {
    const d = host!.get(); if (!d) return;
    const batch = meta.dirty.slice(0, 300);
    const rows = batch.map(key => {
      const v = valueOf(d, key);
      return { user_id: session!.user.id, key, data: v, u: d._stamps?.[key] ?? 1, deleted: v === null };
    });
    const { error } = await sb!.from('fuel_records').upsert(rows, { onConflict: 'user_id,key' });
    if (error) throw error;
    const sent = new Set(batch);
    meta.dirty = meta.dirty.filter(k => !sent.has(k));
    saveMeta();
  }
}

export async function signIn(email: string, password: string, create: boolean): Promise<string | null> {
  if (!sb) return 'Sync is not set up yet.';
  const r = create ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
  if (r.error) return r.error.message;
  if (create && !r.data.session) return 'Account created, but Supabase wants the email confirmed first. Turn off "Confirm email" in Supabase, or click the link in your email, then sign in.';
  return null;
}
export async function signOut() {
  await sb?.auth.signOut();
  meta = { userId: null, cursor: null, dirty: [] }; saveMeta();
  setStatus({ email: null, phase: 'off', pending: 0 });
}
export const syncNow = () => syncSoon(0);

// ---------- UI ----------
function ago(t: number | null) {
  if (!t) return 'not yet';
  const s = Math.round((Date.now() - t) / 1000);
  return s < 10 ? 'just now' : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function syncLabel(s: SyncStatus) {
  if (!s.email) return null;
  return s.phase === 'syncing' ? 'Syncing…' : s.phase === 'offline' ? 'Offline — will sync later' : s.phase === 'error' ? 'Sync problem' : `Synced ${ago(s.last)}`;
}

export function SyncPanel() {
  const s = useSyncStatus();
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function go(create: boolean) { setBusy(true); setErr(null); const e = await signIn(email.trim(), pw, create); setBusy(false); if (e) setErr(e); else setPw(''); }
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h2>Sync between devices</h2>
        {s.email && <span style={{ fontSize: 13, fontWeight: 600, color: s.phase === 'error' ? 'var(--red)' : s.phase === 'offline' ? 'var(--orangeInk)' : 'var(--green)' }}>{syncLabel(s)}</span>}
      </div>
      {!s.configured ? <div className="muted" style={{ fontSize: 13 }}>Sync isn't connected in this version yet.</div>
        : s.email ? <>
          <div style={{ fontSize: 14 }}>Signed in as <b>{s.email}</b>. Everything you log syncs to your phone and PC automatically{s.pending ? ` (${s.pending} change${s.pending === 1 ? '' : 's'} waiting)` : ''}.</div>
          {s.phase === 'error' && s.error && <div style={{ fontSize: 13, color: 'var(--red)' }}>{s.error}</div>}
          <div className="muted" style={{ fontSize: 12 }}>Progress photos stay on the device they were added on.</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={syncNow} disabled={s.phase === 'syncing'}><Icon name="upload" size={14} />Sync now</button>
            <button className="btn ghost" onClick={() => { if (confirm('Sign out of sync on this device? Your data stays here.')) signOut(); }}>Sign out</button>
          </div>
        </> : <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={e => { e.preventDefault(); go(false); }}>
          <div className="muted" style={{ fontSize: 13 }}>Sign in with the same email and password on your phone and PC to keep them in step. First time? Use <b>Create account</b> on one device, then <b>Sign in</b> on the other.</div>
          <label className="field">Email<input className="input" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
          <label className="field">Password<input className="input" type="password" autoComplete="current-password" minLength={6} value={pw} onChange={e => setPw(e.target.value)} required /></label>
          {err && <div style={{ fontSize: 13, color: 'var(--red)' }}>{err}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn green" disabled={busy || !email || pw.length < 6}>{busy ? 'Please wait…' : 'Sign in'}</button>
            <button type="button" className="btn" disabled={busy || !email || pw.length < 6} onClick={() => go(true)}>Create account</button>
          </div>
        </form>}
    </div>
  );
}
