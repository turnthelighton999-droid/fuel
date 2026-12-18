import type { Data } from './types';
import { addDays, daysBetween, epley1RM, setKg, weekStart } from './utils';
import { dayTotals } from './store';

/** Exponentially smoothed "trend weight": evens out day-to-day water swings so real change is visible. */
export function trendSeries(data: Data, from: string, to: string) {
  const byDate = new Map(data.weights.map(w => [w.date, w.kg]));
  const sorted = [...data.weights].sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return [];
  const start = sorted[0].date;
  const out: { date: string; trend: number; actual?: number }[] = [];
  // Start from the average of the first few weigh-ins, fill gaps between weigh-ins by straight lines, then smooth daily.
  let t = sorted.slice(0, 3).reduce((s, w) => s + w.kg, 0) / Math.min(3, sorted.length);
  let i = 0;
  for (let d = start; d <= to; d = addDays(d, 1)) {
    while (i + 1 < sorted.length && sorted[i + 1].date <= d) i++;
    const prev = sorted[i], next = sorted[i + 1];
    const est = next ? prev.kg + (next.kg - prev.kg) * (daysBetween(prev.date, d) / daysBetween(prev.date, next.date)) : prev.kg;
    t = t + 0.15 * (est - t);
    if (d >= from) out.push({ date: d, trend: t, actual: byDate.get(d) });
  }
  return out;
}
export const trendOn = (data: Data, date: string) => trendSeries(data, date, date).at(-1)?.trend;

const FULL_DAY_KCAL = 800; // days logged below this are treated as incomplete and ignored

export interface Tdee { ok: true; tdee: number; avgIntake: number; days: number; loggedDays: number; weighIns: number; trendChange: number }
export interface TdeeMissing { ok: false; loggedDays: number; weighIns: number; needDays: number; needWeighIns: number }
/**
 * Estimates real maintenance calories from what was eaten and how the trend weight moved:
 * maintenance = average intake − (trend change × 7,700 kcal per kg ÷ days).
 */
export function adaptiveTdee(data: Data, end: string, window = 21): Tdee | TdeeMissing {
  const start = addDays(end, -(window - 1));
  let total = 0, loggedDays = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) { const k = dayTotals(data.entries, d).kcal; if (k >= FULL_DAY_KCAL) { total += k; loggedDays++; } }
  const weighIns = data.weights.filter(w => w.date >= start && w.date <= end).length;
  const first = [...data.weights].sort((a, b) => a.date.localeCompare(b.date))[0];
  const needDays = 12, needWeighIns = 5;
  if (loggedDays < needDays || weighIns < needWeighIns || !first || first.date > addDays(start, 4)) return { ok: false, loggedDays, weighIns, needDays, needWeighIns };
  const series = trendSeries(data, start, end);
  const change = series.at(-1)!.trend - series[0].trend;
  const days = daysBetween(series[0].date, series.at(-1)!.date) || 1;
  const avgIntake = total / loggedDays;
  const tdee = Math.round((avgIntake - (change * 7700) / days) / 10) * 10;
  return { ok: true, tdee, avgIntake, days: window, loggedDays, weighIns, trendChange: change };
}

export interface PB { exerciseId: string; name: string; bestE1rm: number; bestKg: number; bestKgReps: number; date: string }
/** Best estimated 1-rep max and heaviest weight per exercise. */
export function personalBests(data: Data, excludeWorkoutId?: string): Map<string, PB> {
  const m = new Map<string, PB>();
  for (const w of data.workouts) {
    if (w.id === excludeWorkoutId) continue;
    for (const e of w.exercises) if (e.kind === 'strength') for (const s of e.sets) {
      if (!s.done) continue;
      const kg = setKg(s), reps = parseFloat(s.reps) || 0; if (kg <= 0 || reps <= 0) continue;
      const e1 = epley1RM(kg, reps);
      const cur = m.get(e.exerciseId);
      if (!cur) { m.set(e.exerciseId, { exerciseId: e.exerciseId, name: e.name, bestE1rm: e1, bestKg: kg, bestKgReps: reps, date: w.date }); continue; }
      if (e1 > cur.bestE1rm) { cur.bestE1rm = e1; cur.date = w.date; }
      if (kg > cur.bestKg || (kg === cur.bestKg && reps > cur.bestKgReps)) { cur.bestKg = kg; cur.bestKgReps = reps; }
    }
  }
  return m;
}

export function weekSummary(data: Data, ws: string) {
  const we = addDays(ws, 6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const kcals = days.map(d => dayTotals(data.entries, d).kcal);
  const logged = kcals.filter(k => k > 0);
  const avg = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0;
  const onTarget = logged.filter(k => k <= data.settings.calorieGoal * 1.05 && k >= data.settings.calorieGoal * 0.8).length;
  const protein = days.map(d => dayTotals(data.entries, d).p).filter((_, i) => kcals[i] > 0);
  const avgProtein = protein.length ? protein.reduce((a, b) => a + b, 0) / protein.length : 0;
  const tStart = trendOn(data, addDays(ws, -1)), tEnd = trendOn(data, we);
  const workouts = data.workouts.filter(w => w.date >= ws && w.date <= we);
  const before = personalBests({ ...data, workouts: data.workouts.filter(w => w.date < ws) });
  const after = personalBests({ ...data, workouts: data.workouts.filter(w => w.date <= we) });
  const prs = [...after.values()].filter(p => { const b = before.get(p.exerciseId); return b && p.bestE1rm > b.bestE1rm + 0.01; });
  return { ws, we, avg, loggedDays: logged.length, onTarget, avgProtein, trendChange: tStart != null && tEnd != null ? tEnd - tStart : null,
    trendEnd: tEnd ?? null, workouts: workouts.length, burned: workouts.reduce((a, w) => a + w.kcal, 0), prs };
}
export const lastWeekStart = (today: string) => addDays(weekStart(today), -7);
