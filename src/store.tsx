import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Data, Settings, FoodEntry, Workout, Meal } from './types';
import { DEFAULT_EXERCISES, DEFAULT_TEMPLATES } from './exercises';
import { todayStr, uid, plausibleKcal, macroKcal } from './utils';
import { loadData, saveData, saveDataNow } from './platform';
import { changedKeys } from './syncRecords';
import { attachSync, noteLocalChanges } from './sync';

declare global {
  interface Window { fuel?: {
    load: () => Promise<{ data: unknown; recovered: boolean }>; save: (t: string) => Promise<boolean>; saveSync: (t: string) => boolean;
    exportFile: (t: string, n: string, e: string) => Promise<boolean>; importFile: () => Promise<string | null>;
    openFolder: () => Promise<string>; info: () => Promise<{ version: string; dataPath: string; oneDrive?: string | null }>;
    setShellPrefs?: (p: { tray: boolean; openAtLogin: boolean; backupFolder?: string | null; reminders: unknown[] }) => Promise<boolean>;
    pickFolder?: (suggested?: string | null) => Promise<string | null>; backupNow?: () => Promise<boolean>; testNotification?: (body: string) => Promise<boolean>;
    addPhotos?: () => Promise<{ file: string; date: string | null }[]>; deletePhoto?: (file: string) => Promise<boolean>;
    checkUpdate?: () => Promise<UpdateInfo>; installUpdate?: () => Promise<{ ok?: boolean; error?: string }>;
    onUpdateProgress?: (cb: (pct: number) => void) => () => void; onNav?: (cb: (screen: string) => void) => () => void; onWater?: (cb: (ml: number) => void) => () => void;
  } }
  interface UpdateInfo { available?: boolean; current: string; version?: string; notes?: string; size?: number; error?: string }
}

export const DEFAULT_SETTINGS: Settings = {
  calorieGoal: 2200, proteinG: 150, carbsG: 240, fatG: 70, workoutsPerWeek: 4,
  addExerciseCalories: false, restSeconds: 90, theme: 'system', onboarded: false,
  weightUnit: 'kg', liftUnit: 'kg', fibreG: 30, sugarG: 90, saltG: 6, waterGoalMl: 2000,
  goalDeltaKcal: -250, plan: [null, null, null, null, null, null, null], barKg: 20,
  reminders: [
    { id: 'r-lunch', time: '13:30', label: 'Log your lunch', on: false, screen: 'food' },
    { id: 'r-dinner', time: '20:00', label: 'Log your dinner', on: false, screen: 'food' },
    { id: 'r-weigh', time: '07:30', label: 'Morning weigh-in', on: false, screen: 'progress' }
  ],
  tray: true, openAtLogin: false, backupFolder: null
};

export function emptyData(): Data {
  return { version: 1, settings: { ...DEFAULT_SETTINGS }, foods: [], entries: [], savedMeals: [],
    exercises: DEFAULT_EXERCISES.map(e => ({ ...e })), templates: DEFAULT_TEMPLATES.map(t => ({ ...t, exerciseIds: [...t.exerciseIds] })),
    workouts: [], weights: [], active: null, recentFoodIds: [], water: {}, measurements: [], photos: [] };
}

const arr = <T,>(x: unknown, fallback: T[]): T[] => (Array.isArray(x) ? (x as T[]) : fallback);

// Accept anything that looks like Fuel data; fill gaps with defaults so a partial or older file still opens.
export function normalise(raw: any): Data {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const exercises = arr(raw.exercises, base.exercises);
  // Repair impossible calorie values that came from crowd-sourced food data (e.g. 13,200 kcal/100 g).
  const foods = arr<any>(raw.foods, []).map(f => {
    if (!f || f.source !== 'online' || !f.per100) return f;
    const n = f.per100; const [k, est] = plausibleKcal(n.kcal, NaN, n.p || 0, n.c || 0, n.f || 0);
    return Math.round(k) === Math.round(n.kcal) ? f : { ...f, per100: { ...n, kcal: Math.round(k) }, kcalEstimated: est };
  });
  const entries = arr<any>(raw.entries, []).map(e => {
    if (!e || typeof e.kcal !== 'number') return e;
    const food = e.foodId ? foods.find((f: any) => f && f.id === e.foodId) : null;
    if (food && e.grams > 0 && food.source === 'online') {
      const k = food.per100.kcal * e.grams / 100;
      if (Math.abs(k - e.kcal) > 1) return { ...e, kcal: k };
    }
    // Nothing edible has more than ~9 kcal per gram; if an entry does, rebuild it from its macros.
    const m = macroKcal(e.p || 0, e.c || 0, e.f || 0);
    if (e.grams > 0 ? e.kcal / e.grams > 9.5 : (m > 0 && e.kcal > m * 3 + 200)) return { ...e, kcal: m };
    return e;
  });
  for (const e of base.exercises) if (!exercises.some(x => x.id === e.id)) exercises.push(e);
  return {
    version: 1,
    settings: (() => {
      const st = { ...DEFAULT_SETTINGS, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
      if (!Array.isArray(st.plan) || st.plan.length !== 7) st.plan = [...DEFAULT_SETTINGS.plan];
      if (!Array.isArray(st.reminders)) st.reminders = DEFAULT_SETTINGS.reminders.map(r => ({ ...r }));
      return st;
    })(),
    foods, entries: (entries as FoodEntry[]).filter(e => e && typeof e.kcal === 'number' && e.date),
    savedMeals: arr(raw.savedMeals, []), exercises, templates: arr(raw.templates, base.templates),
    workouts: arr<Workout>(raw.workouts, []).filter(w => w && w.date), weights: arr(raw.weights, []),
    active: raw.active && typeof raw.active === 'object' ? raw.active : null, recentFoodIds: arr(raw.recentFoodIds, []),
    water: raw.water && typeof raw.water === 'object' && !Array.isArray(raw.water) ? raw.water : {},
    measurements: arr(raw.measurements, []), photos: arr(raw.photos, []),
    _stamps: raw._stamps && typeof raw._stamps === 'object' ? raw._stamps : {}
  };
}

interface Ctx {
  data: Data; update: (fn: (d: Data) => void) => void; replaceAll: (d: Data) => void;
  date: string; setDate: (d: string) => void; toast: (msg: string, undo?: () => void) => void;
  latestWeight: number;
}
const StoreCtx = createContext<Ctx>(null as unknown as Ctx);
export const useStore = () => useContext(StoreCtx);

export function StoreProvider({ children, onToast }: { children: React.ReactNode; onToast: (m: string, undo?: () => void) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [date, setDate] = useState(todayStr());
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<Data | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await loadData();
        const fixed = normalise(res.data);
        setData(fixed); latest.current = fixed;
        attachSync({
          get: () => latest.current,
          apply: fn => {
            const cur = latest.current; if (!cur) return;
            const next = structuredClone(cur); fn(next);
            latest.current = next; setData(next);
            clearTimeout(timer.current);
            timer.current = window.setTimeout(() => { timer.current = undefined; saveData(next).catch(() => {}); }, 250);
          }
        });
        if (res.recovered) onToast('Your data file could not be read, so Fuel restored the newest backup.');
        // Save straight away if loading repaired anything (e.g. impossible calorie values).
        if (res.data && JSON.stringify(fixed.entries) !== JSON.stringify((res.data as any).entries)) saveData(fixed).catch(() => {});
      } catch { setData(emptyData()); }
    })();
  }, []);

  const persist = useCallback((d: Data, now = false) => {
    if (now) { saveDataNow(d); return; }
    saveData(d).catch(() => onToast('Could not save your changes. Check your storage space.'));
  }, [onToast]);

  useEffect(() => {
    // Phones rarely fire beforeunload, so also flush when the app is hidden.
    const flush = () => { if (timer.current && latest.current) { clearTimeout(timer.current); timer.current = undefined; persist(latest.current, true); } };
    const onVis = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('beforeunload', flush); window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', onVis);
    return () => { window.removeEventListener('beforeunload', flush); window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onVis); };
  }, [persist]);

  const commit = useCallback((incoming: Data) => {
    const prev = latest.current;
    const next = structuredClone(incoming);
    if (prev) { const keys = changedKeys(prev, next); const now = Date.now(); next._stamps = { ...(next._stamps ?? {}) }; for (const k of keys) next._stamps[k] = now; queueMicrotask(() => noteLocalChanges(keys)); }
    latest.current = next; setData(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { timer.current = undefined; persist(next); }, 250);
  }, [persist]);

  const update = useCallback((fn: (d: Data) => void) => {
    setData(prev => {
      if (!prev) return prev;
      const next = structuredClone(prev); fn(next);
      // Stamp what changed so sync can merge phone and PC edits record by record.
      const keys = changedKeys(prev, next);
      if (keys.length) { const now = Date.now(); next._stamps = { ...(next._stamps ?? {}) }; for (const k of keys) next._stamps[k] = now; queueMicrotask(() => noteLocalChanges(keys)); }
      latest.current = next;
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { timer.current = undefined; persist(next); }, 250);
      return next;
    });
  }, [persist]);

  if (!data) return <div className="boot">Loading…</div>;
  const latestWeight = [...data.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kg ?? data.settings.startWeightKg ?? 75;
  return <StoreCtx.Provider value={{ data, update, replaceAll: commit, date, setDate, toast: onToast, latestWeight }}>{children}</StoreCtx.Provider>;
}

export function dayTotals(entries: FoodEntry[], date: string) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const e of entries) if (e.date === date) { t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; }
  return t;
}
export function mealTotals(entries: FoodEntry[], date: string, meal: Meal) {
  return entries.filter(e => e.date === date && e.meal === meal).reduce((s, e) => s + e.kcal, 0);
}
export const burnedOn = (workouts: Workout[], date: string) => workouts.filter(w => w.date === date).reduce((s, w) => s + (w.kcal || 0), 0);

export function estimateKcal(w: Workout, weightKg: number, endAt = Date.now(), exMet: (id: string) => number | undefined = () => undefined) {
  let cardioMin = 0, kcal = 0;
  for (const ex of w.exercises) if (ex.kind === 'cardio') {
    const m = parseFloat(ex.minutes || '0') || 0; cardioMin += m;
    kcal += (exMet(ex.exerciseId) ?? 7) * weightKg * m / 60;
  }
  if (w.exercises.some(e => e.kind === 'strength')) {
    const totalMin = Math.max(0, ((w.endedAt ?? endAt) - w.startedAt) / 60000);
    kcal += 5 * weightKg * Math.max(0, Math.min(totalMin, 180) - cardioMin) / 60;
  }
  return Math.round(kcal);
}
export const newWorkout = (name: string, date: string): Workout => ({ id: uid(), date, name, startedAt: Date.now(), exercises: [], kcal: 0 });
