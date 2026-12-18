import { useEffect, useState, useSyncExternalStore } from 'react';
import { Icon } from './components';

// One shared update state for the startup banner and the Settings panel.
type State =
  | { phase: 'idle' | 'checking'; current?: string }
  | { phase: 'none'; current: string; checkedAt: number }
  | { phase: 'available'; current: string; version: string; notes?: string; size?: number }
  | { phase: 'installing'; current: string; version: string; pct: number }
  | { phase: 'error'; current?: string; message: string };
let state: State = { phase: 'idle' };
let dismissed = false;
const subs = new Set<() => void>();
const set = (s: State) => { state = s; subs.forEach(f => f()); };
const useUpdate = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => state);

export const updatesSupported = () => !!window.fuel?.checkUpdate;

export async function checkForUpdates(quiet = false) {
  if (!window.fuel?.checkUpdate || state.phase === 'checking' || state.phase === 'installing') return;
  set({ phase: 'checking', current: state.current });
  const r = await window.fuel.checkUpdate();
  if (r.error) { set(quiet ? { phase: 'idle', current: r.current } : { phase: 'error', current: r.current, message: friendly(r.error) }); return; }
  if (r.available && r.version) { set({ phase: 'available', current: r.current, version: r.version, notes: r.notes, size: r.size }); dismissed = false; }
  else set({ phase: 'none', current: r.current, checkedAt: Date.now() });
}
const friendly = (e: string) => /fetch|network|ENOTFOUND|ECONN|ERR_/i.test(e) ? "Couldn't reach GitHub. Check your internet connection." : e;

export async function installUpdate() {
  if (state.phase !== 'available' || !window.fuel?.installUpdate) return;
  const { current, version } = state;
  set({ phase: 'installing', current, version, pct: 0 });
  const off = window.fuel.onUpdateProgress?.(pct => { if (state.phase === 'installing') set({ ...state, pct }); });
  const r = await window.fuel.installUpdate();
  if (r.error) { off?.(); set({ phase: 'error', current, message: r.error }); }
  // On success Fuel closes itself; the installer reopens it.
}

/** Thin banner shown across the top after the startup check finds a new version. */
export function UpdateBanner() {
  const s = useUpdate();
  const [, force] = useState(0);
  if (!(s.phase === 'available' && !dismissed) && s.phase !== 'installing') return null;
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', margin: '16px auto 0', maxWidth: 1160, width: 'calc(100% - 80px)', boxSizing: 'border-box', borderRadius: 12, background: 'var(--greenSoft)', color: 'var(--greenInk)', fontWeight: 500, flexWrap: 'wrap' }}>
      <Icon name="download" size={18} />
      {s.phase === 'installing'
        ? <span style={{ flex: 1 }}>{s.pct < 100 ? `Downloading Fuel ${s.version}… ${s.pct}%` : 'Restarting to finish the update…'}</span>
        : <><span style={{ flex: 1 }}>Fuel {s.version} is available. Restarting takes about 10 seconds and keeps all your data.</span>
            <button className="btn ghost" style={{ height: 34, color: 'inherit' }} onClick={() => { dismissed = true; force(x => x + 1); }}>Later</button>
            <button className="btn green" style={{ height: 34 }} onClick={installUpdate}>Restart and update</button></>}
    </div>
  );
}

/** The Settings card with the manual "Check for updates" button. */
export function UpdatePanel() {
  const s = useUpdate();
  const [ver, setVer] = useState<string | undefined>(state.current);
  useEffect(() => { window.fuel?.info().then(i => setVer(i.version)).catch(() => {}); }, []);
  const ok = updatesSupported();
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h2>Updates</h2><span className="muted" style={{ fontSize: 13 }}>Version {ver ?? '—'}</span>
      </div>
      {s.phase === 'available' && <div style={{ padding: 12, borderRadius: 12, background: 'var(--greenSoft)', color: 'var(--greenInk)' }}>
        <b>Fuel {s.version} is ready.</b>{s.notes ? <div style={{ fontSize: 13, marginTop: 4, whiteSpace: 'pre-line', color: 'var(--ink2)', maxHeight: 140, overflow: 'auto' }}>{s.notes}</div> : null}</div>}
      {s.phase === 'installing' && <div>
        <div style={{ fontSize: 14, marginBottom: 6 }}>{s.pct < 100 ? `Downloading ${s.version}… ${s.pct}%` : 'Restarting to finish the update…'}</div>
        <div className="bar"><div style={{ width: `${s.pct}%`, background: 'var(--green)' }} /></div></div>}
      {s.phase === 'none' && <div style={{ fontSize: 14, color: 'var(--green)', fontWeight: 600 }}><Icon name="check" size={14} /> You're on the latest version.</div>}
      {s.phase === 'error' && <div style={{ fontSize: 14, color: 'var(--red)' }}>{s.message}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {s.phase === 'available'
          ? <button className="btn green" onClick={installUpdate}>Restart and update</button>
          : <button className="btn" disabled={!ok || s.phase === 'checking' || s.phase === 'installing'} onClick={() => checkForUpdates(false)}>
              {s.phase === 'checking' ? <><div className="spin" />Checking…</> : 'Check for updates'}</button>}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>Fuel also checks automatically each time it starts. Updates come from github.com/turnthelighton999-droid/fuel and are verified before installing.</div>
    </div>
  );
}
