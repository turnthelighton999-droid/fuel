export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = (n: number) => String(n).padStart(2, '0');
export const dateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => dateStr(new Date());
export const parseDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };
export const daysBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);
export const fmtLong = (s: string) => parseDate(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = (s: string) => parseDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const fmtDow = (s: string) => parseDate(s).toLocaleDateString('en-GB', { weekday: 'short' });
export const n0 = (x: number) => Math.round(x).toLocaleString('en-GB');
export const n1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('en-GB', { maximumFractionDigits: 1 });
export const num = (s: string | number | undefined) => { const v = parseFloat(String(s ?? '').replace(',', '.')); return isFinite(v) ? v : 0; };
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const weekStart = (s: string) => { const d = parseDate(s); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return dateStr(d); };
export const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
export const epley1RM = (kg: number, reps: number) => (reps <= 0 || kg <= 0 ? 0 : reps === 1 ? kg : kg * (1 + reps / 30));
export const fmtDuration = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const ss = s % 60; return h ? `${h}:${pad(m)}:${pad(ss)}` : `${m}:${pad(ss)}`; };
export function csvEscape(v: unknown) { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }

// Energy implied by macros (kcal per 100 g). Alcohol counts 7 kcal/g.
export const macroKcal = (p: number, c: number, f: number, alcohol = 0) => p * 4 + c * 4 + f * 9 + alcohol * 7;
/**
 * Pick a believable kcal/100 g for crowd-sourced data. Nothing can exceed ~900 kcal/100 g, and a label value
 * far from what its macros imply is usually a typo or kJ entered as kcal. Returns [kcal, wasEstimated].
 */
export function plausibleKcal(labelKcal: number, kj: number, p: number, c: number, f: number, alcohol = 0): [number, boolean] {
  const m = macroKcal(p, c, f, alcohol);
  const fits = (k: number) => isFinite(k) && k > 0 && k <= 900 && (m < 30 || (k / m < 2.2 && k / m > 0.45));
  if (fits(labelKcal)) return [labelKcal, false];
  const fromKj = kj / 4.184;
  if (fits(fromKj)) return [fromKj, !(isFinite(labelKcal) && labelKcal > 0) ? false : true];
  if (m > 0) return [Math.min(m, 900), true];
  return [isFinite(labelKcal) && labelKcal > 0 && labelKcal <= 900 ? labelKcal : 0, true];
}

// ---- Units: data is always stored in kg; these convert for display and input. ----
export const LB = 0.45359237;
export type WeightUnit = 'kg' | 'st' | 'lb';
export function fmtWeight(kg: number, unit: WeightUnit, signed = false): string {
  const sign = signed ? (kg > 0 ? '+' : kg < 0 ? '−' : '±') : kg < 0 ? '−' : '';
  const a = Math.abs(kg);
  if (unit === 'lb') return `${sign}${n1(a / LB)} lb`;
  if (unit === 'st') {
    const totalLb = a / LB; let st = Math.floor(totalLb / 14); let lb = Math.round((totalLb - st * 14) * 10) / 10;
    if (lb >= 14) { st += 1; lb = 0; }
    return st > 0 ? `${sign}${st} st ${n1(lb)} lb` : `${sign}${n1(lb)} lb`;
  }
  return `${sign}${n1(a)} kg`;
}
/** Weight value in the chosen unit for charts (stone charts use decimal stone). */
export const weightIn = (kg: number, unit: WeightUnit) => unit === 'kg' ? kg : unit === 'lb' ? kg / LB : kg / LB / 14;
export const weightUnitLabel = (unit: WeightUnit) => unit === 'st' ? 'st' : unit;
/** A logged set's weight in kg, whichever unit it was typed in. */
export const setKg = (s: { kg: string; u?: 'lb' }) => num(s.kg) * (s.u === 'lb' ? LB : 1);
/** Show a kg amount in the lifting unit, rounded sensibly. */
export const liftShow = (kg: number, unit: 'kg' | 'lb') => unit === 'lb' ? String(Math.round(kg / LB * 2) / 2) : String(Math.round(kg * 4) / 4);

/** Estimated 1-rep maxes are rough, so show them to the nearest 0.5 kg / 1 lb. */
export const e1Show = (kg: number, unit: 'kg' | 'lb') => unit === 'lb' ? String(Math.round(kg / LB)) : String(Math.round(kg * 2) / 2);
