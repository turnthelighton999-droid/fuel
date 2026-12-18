// Splits Fuel's data into small keyed records so phone and PC can sync item by item.
import type { Data, Settings } from './types';

/** Settings that belong to one device and are never synced. */
const LOCAL_SETTINGS: (keyof Settings)[] = ['tray', 'openAtLogin', 'backupFolder', 'reminders', 'theme'];
const syncedSettings = (s: Settings) => { const o: Record<string, unknown> = { ...s }; for (const k of LOCAL_SETTINGS) delete o[k]; return o; };

export function recordsOf(d: Data): Map<string, unknown> {
  const m = new Map<string, unknown>();
  for (const e of d.entries) m.set('entries:' + e.id, e);
  for (const f of d.foods) m.set('foods:' + f.id, f);
  for (const x of d.savedMeals) m.set('savedMeals:' + x.id, x);
  for (const x of d.exercises) m.set('exercises:' + x.id, x);
  for (const x of d.templates) m.set('templates:' + x.id, x);
  for (const x of d.workouts) m.set('workouts:' + x.id, x);
  for (const x of d.weights) m.set('weights:' + x.date, x);
  for (const x of d.measurements) m.set('measurements:' + x.date, x);
  for (const [date, ml] of Object.entries(d.water)) m.set('water:' + date, ml);
  m.set('settings', syncedSettings(d.settings));
  m.set('active', d.active);
  m.set('recent', d.recentFoodIds);
  return m;
}

/** Keys whose content differs between two versions of the data (added, changed or removed). */
export function changedKeys(prev: Data, next: Data): string[] {
  const a = recordsOf(prev), b = recordsOf(next), out: string[] = [];
  for (const [k, v] of b) { const p = a.get(k); if (p === undefined || JSON.stringify(p) !== JSON.stringify(v)) out.push(k); }
  for (const k of a.keys()) if (!b.has(k)) out.push(k);
  return out;
}

const LISTS = { entries: 'id', foods: 'id', savedMeals: 'id', exercises: 'id', templates: 'id', workouts: 'id', weights: 'date', measurements: 'date' } as const;

/** Put one record (or its deletion, when value is null) into the data. */
export function applyRecord(d: Data, key: string, value: unknown | null) {
  if (key === 'settings') { if (value) d.settings = { ...d.settings, ...(value as Partial<Settings>) }; return; }
  if (key === 'active') { d.active = (value ?? null) as Data['active']; return; }
  if (key === 'recent') { d.recentFoodIds = Array.isArray(value) ? value as string[] : d.recentFoodIds; return; }
  const i = key.indexOf(':'); const coll = key.slice(0, i), id = key.slice(i + 1);
  if (coll === 'water') { if (value == null) delete d.water[id]; else d.water[id] = Number(value) || 0; return; }
  if (!(coll in LISTS)) return;
  const field = LISTS[coll as keyof typeof LISTS];
  const list = (d as any)[coll] as any[];
  const at = list.findIndex(x => String(x[field]) === id);
  if (value == null) { if (at >= 0) list.splice(at, 1); }
  else if (at >= 0) list[at] = value; else list.push(value);
}

export function valueOf(d: Data, key: string): unknown | null {
  const v = recordsOf(d).get(key);
  return v === undefined ? null : v;
}
