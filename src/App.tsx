import { useCallback, useEffect, useRef, useState } from 'react';
import { StoreProvider, useStore } from './store';
import { ErrorBoundary, Icon, Modal } from './components';
import Today from './screens/Today';
import FoodScreen from './screens/Food';
import Workouts from './screens/Workouts';
import Progress from './screens/Progress';
import Settings, { GoalCalculator, macrosFor } from './screens/Settings';
import type { Meal } from './types';
import { addDays, n0, todayStr, weekStart } from './utils';
import { UpdateBanner, checkForUpdates } from './updates';
import { useSyncStatus, syncLabel, SyncPanel } from './sync';
import { isDesktop } from './platform';
import WeeklyCheckIn from './screens/CheckIn';
import { lastWeekStart } from './insights';

export type Screen = 'today' | 'food' | 'workouts' | 'progress' | 'settings';
const NAV: [Screen, string, string][] = [['today', 'Today', 'today'], ['food', 'Food', 'food'], ['workouts', 'Workouts', 'workout'], ['progress', 'Progress', 'progress'], ['settings', 'Settings', 'settings']];

export default function App() {
  const [toast, setToast] = useState<{ msg: string; undo?: () => void; id: number } | null>(null);
  const onToast = useCallback((msg: string, undo?: () => void) => setToast({ msg, undo, id: Date.now() }), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.undo ? 6000 : 3500); return () => clearTimeout(t); }, [toast]);
  return (
    <StoreProvider onToast={onToast}>
      <Shell />
      {toast && <div className="toast" role="status">{toast.msg}{toast.undo && <button onClick={() => { toast.undo!(); setToast(null); }}>Undo</button>}</div>}
    </StoreProvider>
  );
}

function Shell() {
  const { data, update, date, setDate, toast } = useStore();
  const [screen, setScreen] = useState<Screen>('today');
  const [meal, setMeal] = useState<Meal | undefined>();
  const [navKey, setNavKey] = useState(0);
  const sync = useSyncStatus();
  const [onboardSignIn, setOnboardSignIn] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const go = useCallback((s: Screen, opts?: { meal?: string }) => { setScreen(s); setMeal(opts?.meal as Meal | undefined); setNavKey(k => k + 1); mainRef.current?.scrollTo(0, 0); }, []);

  // Theme
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.dataset.theme = data.settings.theme === 'system' ? (mq.matches ? 'dark' : 'light') : data.settings.theme;
    apply(); mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply);
  }, [data.settings.theme]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key.toLowerCase() === 'k') { e.preventDefault(); go('food'); }
      const i = Number(e.key); if (i >= 1 && i <= NAV.length) { e.preventDefault(); go(NAV[i - 1][0]); }
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  // Desktop shell: tray / start-up / backups / reminders follow the settings.
  const shellKey = JSON.stringify([data.settings.tray, data.settings.openAtLogin, data.settings.backupFolder, data.settings.reminders]);
  useEffect(() => { window.fuel?.setShellPrefs?.({ tray: data.settings.tray, openAtLogin: data.settings.openAtLogin, backupFolder: data.settings.backupFolder, reminders: data.settings.reminders }); }, [shellKey]);
  useEffect(() => {
    const offNav = window.fuel?.onNav?.(sc => { if (NAV.some(n => n[0] === sc)) go(sc as Screen); });
    const offWater = window.fuel?.onWater?.(ml => { update(d => { const t = todayStr(); d.water[t] = (d.water[t] ?? 0) + ml; }); toast(`Added ${ml} ml water`); });
    return () => { offNav?.(); offWater?.(); };
  }, [go]);
  // Check for a new version shortly after start-up.
  useEffect(() => { if (!isDesktop()) return; const t = setTimeout(() => checkForUpdates(true), 4000); return () => clearTimeout(t); }, []);

  // Weekly check-in: offered once per week, if there was anything logged last week.
  const thisWeek = weekStart(todayStr());
  const lw = lastWeekStart(todayStr());
  const hadLastWeek = data.entries.some(e => e.date >= lw && e.date < thisWeek) || data.weights.some(w => w.date >= lw && w.date < thisWeek);
  const showCheckIn = data.settings.onboarded && hadLastWeek && data.settings.lastCheckInWeek !== thisWeek;

  // Roll the selected day forward at midnight if the user was on "today".
  useEffect(() => {
    let last = todayStr();
    const t = setInterval(() => { const now = todayStr(); if (now !== last) { if (date === last) setDate(now); last = now; } }, 30000);
    return () => clearInterval(t);
  }, [date, setDate]);

  const streak = (() => { let n = 0, d = todayStr(); if (!data.entries.some(e => e.date === d)) d = addDays(d, -1); while (data.entries.some(e => e.date === d)) { n++; d = addDays(d, -1); } return n; })();

  return (
    <div className="app">
      <nav className="side" aria-label="Main">
        <div className="brand"><div className="logo"><Icon name="flame" size={18} sw={2.4} /></div><span className="txt" style={{ color: 'var(--ink)' }}>Fuel</span></div>
        {NAV.map(([k, label, icon], i) => (
          <button key={k} className={'nav' + (screen === k ? ' on' : '')} aria-current={screen === k ? 'page' : undefined} onClick={() => go(k)} title={`${label} (Ctrl+${i + 1})`}>
            <Icon name={icon} /><span className="txt">{label}</span>{k === 'workouts' && data.active ? <span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--blue)', marginLeft: 'auto' }} aria-label="Workout in progress" /> : <kbd>Ctrl {i + 1}</kbd>}
          </button>
        ))}
        {sync.email && <div className="sync-dot" style={{ marginTop: 'auto' }} title={sync.email}><i style={{ background: sync.phase === 'error' ? 'var(--red)' : sync.phase === 'offline' ? 'var(--orange)' : 'var(--green)' }} />{syncLabel(sync)}</div>}
        <div className="streak card" style={{ marginTop: sync.email ? 4 : 'auto', padding: '14px 12px', borderRadius: 12 }}>
          <div className="lbl">Streak</div>
          <div className="num" style={{ fontSize: 22, marginTop: 4 }}>{streak} {streak === 1 ? 'day' : 'days'}</div>
          <div className="muted" style={{ fontSize: 12 }}>{streak ? 'of logging in a row' : 'Log food today to start one'}</div>
        </div>
      </nav>
      <main className="main" ref={mainRef}>
        <UpdateBanner />
        <ErrorBoundary key={screen}>
          {screen === 'today' && <Today go={go} />}
          {screen === 'food' && <FoodScreen key={navKey} initialMeal={meal} />}
          {screen === 'workouts' && <Workouts />}
          {screen === 'progress' && <Progress />}
          {screen === 'settings' && <Settings />}
        </ErrorBoundary>
      </main>
      {showCheckIn && <WeeklyCheckIn ws={lw} onClose={() => update(d => { d.settings.lastCheckInWeek = thisWeek; })} />}
      {!data.settings.onboarded && (
        <Modal title="Welcome to Fuel" width={660} onClose={() => update(d => { d.settings.onboarded = true; })}>
          {sync.configured && (onboardSignIn || sync.email
            ? <>{sync.email ? <div style={{ padding: 12, borderRadius: 12, background: 'var(--greenSoft)', color: 'var(--greenInk)' }}>Signed in — your data is syncing. You can close this.</div> : null}
                <SyncPanel />
                <button className="btn primary" onClick={() => sync.email ? update(d => { d.settings.onboarded = true; }) : setOnboardSignIn(false)}>{sync.email ? 'Done' : 'Back'}</button></>
            : <button className="btn" onClick={() => setOnboardSignIn(true)}>Already use Fuel on another device? Sign in to sync</button>)}
          {!(onboardSignIn || sync.email) && <>
          <div className="muted">Let's set a daily calorie target. Fill in a few details and Fuel will suggest one — you can change it any time in Settings.</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span className="lbl">Units</span>
            <div className="seg">{(['kg', 'st', 'lb'] as const).map(u => <button key={u} className={data.settings.weightUnit === u ? 'on' : ''} onClick={() => update(d => { d.settings.weightUnit = u; d.settings.liftUnit = u === 'kg' ? 'kg' : d.settings.liftUnit; })}>{u === 'st' ? 'Stone' : u}</button>)}</div></div>
          <GoalCalculator key={data.settings.weightUnit} onApply={(kcal, w, delta) => {
            update(d => { d.settings = { ...d.settings, calorieGoal: kcal, goalDeltaKcal: delta, ...macrosFor(kcal, w), startWeightKg: w, onboarded: true, lastCheckInWeek: weekStart(todayStr()) }; if (!d.weights.length) d.weights.push({ date: todayStr(), kg: w }); });
            toast(`You're set: ${n0(kcal)} kcal a day`);
          }} />
          <button className="btn ghost" onClick={() => update(d => { d.settings.onboarded = true; })}>Skip for now — use 2,200 kcal</button>
          </>}
        </Modal>
      )}
    </div>
  );
}
