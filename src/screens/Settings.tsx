import { useEffect, useState } from 'react';
import { useStore, normalise } from '../store';
import { Icon, Modal, WeightField } from '../components';
import type { Reminder, Settings as S } from '../types';
import { csvEscape, fmtWeight, n0, num, todayStr, uid } from '../utils';
import { UpdatePanel } from '../updates';
import { pickBackupText, isDesktop } from '../platform';
import { SyncPanel } from '../sync';

export function macrosFor(kcal: number, weightKg: number) {
  const p = Math.round(Math.min(2.0 * weightKg, (kcal * 0.35) / 4));
  const f = Math.round((kcal * 0.27) / 9);
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { proteinG: p, fatG: f, carbsG: c };
}

export function GoalCalculator({ onApply, onClose }: { onApply: (kcal: number, weightKg: number, delta: number) => void; onClose?: () => void }) {
  const { latestWeight, data } = useStore();
  const unit = data.settings.weightUnit;
  const imperial = unit !== 'kg';
  const [v, setV] = useState({ sex: 'male', age: '30', height: '178', ft: '5', inch: '10', activity: '1.55', goal: String(data.settings.goalDeltaKcal ?? -250) });
  const [w, setW] = useState(latestWeight || 75);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const h = imperial ? (num(v.ft) * 12 + num(v.inch)) * 2.54 : num(v.height), a = num(v.age);
  const bmr = 10 * w + 6.25 * h - 5 * a + (v.sex === 'male' ? 5 : -161);
  const tdee = bmr * num(v.activity);
  const floor = v.sex === 'male' ? 1500 : 1200;
  const target = Math.round(Math.max(floor, tdee + num(v.goal)) / 10) * 10;
  const ok = w > 30 && h > 120 && a >= 16 && a < 100;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="field" style={{ width: 110 }}>Sex<select className="input" value={v.sex} onChange={set('sex')}><option value="male">Male</option><option value="female">Female</option></select></label>
        <label className="field" style={{ width: 80 }}>Age<input className="input" inputMode="numeric" value={v.age} onChange={set('age')} /></label>
        {imperial ? <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 500, color: 'var(--ink3)' }}>Height
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input className="input" aria-label="Feet" inputMode="numeric" style={{ width: 60 }} value={v.ft} onChange={set('ft')} /><span>ft</span><input className="input" aria-label="Inches" inputMode="decimal" style={{ width: 60 }} value={v.inch} onChange={set('inch')} /><span>in</span></div></div>
          : <label className="field" style={{ width: 110 }}>Height (cm)<input className="input" inputMode="decimal" value={v.height} onChange={set('height')} /></label>}
        <div style={{ minWidth: 120 }}><WeightField unit={unit} kg={w} onChange={k => setW(k)} /></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
        <label className="field">Activity<select className="input" value={v.activity} onChange={set('activity')}>
          <option value="1.2">Mostly sitting</option><option value="1.375">Light (1–3 workouts/week)</option><option value="1.55">Moderate (3–5 workouts/week)</option><option value="1.725">Very active (6–7/week)</option></select></label>
        <label className="field">Goal<select className="input" value={v.goal} onChange={set('goal')}>
          <option value="-500">Lose about 0.5 kg (1 lb) a week</option><option value="-250">Lose slowly (about 0.25 kg / ½ lb a week)</option><option value="0">Maintain my weight</option><option value="250">Build muscle slowly</option></select></label>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, borderRadius: 12, background: 'var(--bg)' }}>
        <div><div className="num" style={{ fontSize: 28 }}>{ok ? n0(target) : '—'} <span style={{ fontSize: 14, fontWeight: 500 }}>kcal/day</span></div>
          <div className="muted" style={{ fontSize: 12 }}>{ok ? `Maintenance ≈ ${n0(tdee)} kcal. A starting estimate — after 3 weeks Fuel learns your real number from your own data.` : 'Fill in your details'}</div></div>
        <div style={{ display: 'flex', gap: 8 }}>{onClose && <button className="btn" onClick={onClose}>Cancel</button>}<button className="btn green" disabled={!ok} onClick={() => onApply(target, w, num(v.goal))}>Use this</button></div>
      </div>
    </div>
  );
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}><h2>{title}</h2>{aside}</div>
      {children}
    </div>
  );
}
function Toggle({ checked, onChange, title, sub }: { checked: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: 'var(--green)' }} />
      <span><b style={{ fontWeight: 600 }}>{title}</b>{sub && <><br /><span className="muted" style={{ fontSize: 13 }}>{sub}</span></>}</span>
    </label>
  );
}

export default function Settings() {
  const { data, update, replaceAll, toast, latestWeight } = useStore();
  const s = data.settings;
  const [calc, setCalc] = useState(false);
  const [info, setInfo] = useState<{ version: string; dataPath: string; oneDrive?: string | null } | null>(null);
  useEffect(() => { window.fuel?.info().then(setInfo).catch(() => {}); }, []);
  const setS = (patch: Partial<S>) => update(d => { d.settings = { ...d.settings, ...patch }; });
  const numField = (k: keyof S, label: string, unit?: string) => (
    <label className="field">{label}{unit ? ` (${unit})` : ''}
      <input className="input" inputMode="numeric" defaultValue={String(s[k] ?? '')} key={String(s[k])}
        onBlur={e => { const v = num(e.target.value); if (v > 0) setS({ [k]: v } as Partial<S>); else e.target.value = String(s[k] ?? ''); }} /></label>
  );
  const macroKcal = s.proteinG * 4 + s.carbsG * 4 + s.fatG * 9;
  const desktop = !!window.fuel?.setShellPrefs;

  async function exportJson() {
    const text = JSON.stringify(data, null, 2);
    if (window.fuel) { if (await window.fuel.exportFile(text, `fuel-backup-${todayStr()}.json`, 'json')) toast('Backup saved'); }
    else download(text, `fuel-backup-${todayStr()}.json`);
  }
  async function exportCsv(kind: 'food' | 'workouts') {
    const rows = kind === 'food'
      ? [['date', 'meal', 'food', 'brand', 'amount', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g', 'sugar_g', 'salt_g'], ...[...data.entries].sort((a, b) => a.date.localeCompare(b.date)).map(e => [e.date, e.meal, e.name, e.brand ?? '', e.amountLabel, Math.round(e.kcal), e.p.toFixed(1), e.c.toFixed(1), e.f.toFixed(1), e.fibre?.toFixed(1) ?? '', e.sugar?.toFixed(1) ?? '', e.salt?.toFixed(2) ?? ''])]
      : [['date', 'workout', 'exercise', 'set', 'weight', 'unit', 'reps', 'minutes', 'distance_km', 'workout_kcal'], ...[...data.workouts].sort((a, b) => a.date.localeCompare(b.date)).flatMap(w => w.exercises.flatMap(e =>
          e.kind === 'cardio' ? [[w.date, w.name, e.name, '', '', '', '', e.minutes ?? '', e.distanceKm ?? '', w.kcal]] : e.sets.map((st, i) => [w.date, w.name, e.name, i + 1, st.kg, st.u ?? 'kg', st.reps, '', '', w.kcal])))];
    const text = rows.map(r => r.map(csvEscape).join(',')).join('\r\n');
    const name = `fuel-${kind}-${todayStr()}.csv`;
    if (window.fuel) { if (await window.fuel.exportFile(text, name, 'csv')) toast('Exported'); } else download(text, name);
  }
  async function importJson() {
    const text = await pickBackupText();
    if (!text) return;
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !('settings' in parsed)) throw new Error();
      const next = normalise(parsed);
      if (!confirm(`Replace everything in Fuel with this backup?\n\n${next.entries.length} food entries, ${next.workouts.length} workouts, ${next.weights.length} weigh-ins.\n\nTip: export a backup of your current data first.`)) return;
      replaceAll(next); toast('Backup restored');
    } catch { toast("That file isn't a Fuel backup"); }
  }
  async function chooseBackupFolder() {
    const suggested = info?.oneDrive ? `${info.oneDrive}\\Fuel backups` : null;
    const dir = await window.fuel?.pickFolder?.(suggested);
    if (dir) { setS({ backupFolder: dir }); toast('Backups will also be saved there daily'); }
  }
  const setRem = (id: string, patch: Partial<Reminder>) => update(d => { const r = d.settings.reminders.find(x => x.id === id); if (r) Object.assign(r, patch); });

  return (
    <div className="page">
      <header className="head"><div><div className="lbl">Settings</div><h1>Goals and preferences</h1></div></header>
      {!isDesktop() && <SyncPanel />}
      <section className="row">
        <div className="col" style={{ flex: '3 1 480px', gap: 20 }}>
          <Section title="Daily targets" aside={<button className="btn" onClick={() => setCalc(true)}>Work it out for me</button>}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 12, alignItems: 'end' }}>
              {numField('calorieGoal', 'Calories', 'kcal')}{numField('proteinG', 'Protein', 'g')}{numField('carbsG', 'Carbs', 'g')}{numField('fatG', 'Fat', 'g')}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="muted" style={{ fontSize: 13 }}>Your macros add up to {n0(macroKcal)} kcal{Math.abs(macroKcal - s.calorieGoal) > 100 ? ` — ${n0(Math.abs(macroKcal - s.calorieGoal))} ${macroKcal > s.calorieGoal ? 'over' : 'under'} your calorie target` : ''}.</span>
              <button className="btn ghost" style={{ height: 32 }} onClick={() => { setS(macrosFor(s.calorieGoal, latestWeight)); toast('Macros balanced to your calorie target'); }}>Balance macros to calories</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 12, alignItems: 'end' }}>
              {numField('fibreG', 'Fibre, at least', 'g')}{numField('sugarG', 'Sugar, under', 'g')}{numField('saltG', 'Salt, under', 'g')}{numField('waterGoalMl', 'Water', 'ml')}
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ minWidth: 150 }}><WeightField key={`${s.weightUnit}-${s.goalWeightKg}`} unit={s.weightUnit} kg={s.goalWeightKg ?? NaN} label="Goal weight" onChange={k => { if (k > 30 && k < 400) setS({ goalWeightKg: Math.round(k * 10) / 10 }); }} /></div>
              <label className="field" style={{ flex: 1, minWidth: 220 }}>Goal pace (for the adaptive target)<select className="input" value={s.goalDeltaKcal} onChange={e => setS({ goalDeltaKcal: Number(e.target.value) })}>
                <option value={-500}>Lose about 0.5 kg (1 lb) a week</option><option value={-250}>Lose slowly</option><option value={0}>Maintain</option><option value={250}>Build muscle slowly</option></select></label>
            </div>
            <Toggle checked={s.addExerciseCalories} onChange={v => setS({ addExerciseCalories: v })} title="Add workout calories to my daily budget" sub="Off by default — burn estimates are rough, and eating them all back often stalls progress." />
          </Section>

          <Section title="Units and workouts">
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
              <div><div className="lbl" style={{ marginBottom: 6 }}>Body weight</div><div className="seg">{(['kg', 'st', 'lb'] as const).map(u => <button key={u} className={s.weightUnit === u ? 'on' : ''} onClick={() => setS({ weightUnit: u })}>{u === 'st' ? 'Stone' : u}</button>)}</div></div>
              <div><div className="lbl" style={{ marginBottom: 6 }}>Lifting</div><div className="seg">{(['kg', 'lb'] as const).map(u => <button key={u} className={s.liftUnit === u ? 'on' : ''} onClick={() => setS({ liftUnit: u })}>{u}</button>)}</div></div>
              <div><div className="lbl" style={{ marginBottom: 6 }}>Appearance</div><div className="seg">{(['light', 'dark', 'system'] as const).map(t => <button key={t} className={s.theme === t ? 'on' : ''} onClick={() => setS({ theme: t })}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 12, alignItems: 'end' }}>
              {numField('workoutsPerWeek', 'Workouts per week')}{numField('restSeconds', 'Rest timer', 'seconds')}{numField('barKg', 'Barbell weight', 'kg')}
            </div>
          </Section>

          {isDesktop() && <Section title="Reminders" aside={desktop ? <button className="btn ghost" style={{ height: 32 }} onClick={() => window.fuel?.testNotification?.('This is what a Fuel reminder looks like.')}>Send a test</button> : undefined}>
            <div className="muted" style={{ fontSize: 13, marginTop: -6 }}>Windows notifications. They work while Fuel is open or sitting in the tray.</div>
            {s.reminders.map(r => (
              <div key={r.id} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input type="checkbox" aria-label={`Turn on ${r.label}`} checked={r.on} onChange={e => setRem(r.id, { on: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--green)', flex: 'none' }} />
                <input type="time" className="input" style={{ width: 120, flex: 'none' }} value={r.time} onChange={e => e.target.value && setRem(r.id, { time: e.target.value })} aria-label="Time" />
                <input className="input" value={r.label} onChange={e => setRem(r.id, { label: e.target.value })} aria-label="Reminder text" />
                <button className="icon-btn plain" aria-label="Delete reminder" onClick={() => update(d => { d.settings.reminders = d.settings.reminders.filter(x => x.id !== r.id); })}><Icon name="trash" size={16} /></button>
              </div>))}
            <div><button className="btn" onClick={() => update(d => { d.settings.reminders.push({ id: 'r-' + uid(), time: '18:00', label: 'Time to train', on: true, screen: 'workouts' }); })}><Icon name="plus" size={14} />Add reminder</button></div>
          </Section>}
        </div>

        <div className="col" style={{ flex: '2 1 320px', gap: 20 }}>
          {isDesktop() && <SyncPanel />}
          {isDesktop() ? <UpdatePanel /> : null}
          {isDesktop() && <Section title="Running in the background">
            <Toggle checked={s.tray} onChange={v => setS({ tray: v })} title="Keep Fuel in the system tray" sub="Closing the window tucks Fuel by the clock, so reminders still arrive. Right-click the tray icon to quick-add water or quit." />
            <Toggle checked={s.openAtLogin} onChange={v => setS({ openAtLogin: v })} title="Start Fuel when Windows starts" sub="Opens quietly in the tray." />
          </Section>}
          <Section title="Your data">
            <div className="muted" style={{ fontSize: 13, marginTop: -6 }}>{isDesktop() ? 'Fuel saves as you go and keeps 30 days of daily backups on this computer.' : 'Fuel saves on this device as you go. Turn on sync to keep a copy in your account too.'}</div>
            {isDesktop() && <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 600 }}>Extra backup to OneDrive or another folder</div>
              <div className="muted" style={{ fontSize: 13, wordBreak: 'break-all' }}>{s.backupFolder ? s.backupFolder : 'Off — if this computer dies, local backups go with it.'}</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn" disabled={!desktop} onClick={chooseBackupFolder}><Icon name="folder" size={16} />{s.backupFolder ? 'Change folder' : info?.oneDrive ? 'Back up to OneDrive…' : 'Choose folder…'}</button>
                {s.backupFolder && <><button className="btn" onClick={async () => { if (await window.fuel?.backupNow?.()) toast('Backed up'); }}>Back up now</button><button className="btn ghost" onClick={() => setS({ backupFolder: null })}>Turn off</button></>}
              </div>
            </div>}
            <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={exportJson}><Icon name="download" size={16} />Export full backup (.json)</button>
            <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => exportCsv('food')}><Icon name="download" size={16} />Export food log (.csv for Excel)</button>
            <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => exportCsv('workouts')}><Icon name="download" size={16} />Export workouts (.csv for Excel)</button>
            <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={importJson}><Icon name="upload" size={16} />Restore from a backup…</button>
            {isDesktop() && <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => window.fuel?.openFolder()}><Icon name="folder" size={16} />Open data folder</button>}
            <div className="muted" style={{ fontSize: 12 }}>{data.entries.length} food entries · {data.workouts.length} workouts · {data.weights.length} weigh-ins{s.goalWeightKg ? ` · goal ${fmtWeight(s.goalWeightKg, s.weightUnit)}` : ''}. Packaged-food data © Open Food Facts contributors (ODbL).</div>
          </Section>
        </div>
      </section>
      {calc && <Modal title="Work out my calorie target" onClose={() => setCalc(false)} width={680}>
        <GoalCalculator onClose={() => setCalc(false)} onApply={(kcal, w, delta) => { update(d => { d.settings = { ...d.settings, calorieGoal: kcal, goalDeltaKcal: delta, ...macrosFor(kcal, w) }; if (!d.weights.length) d.weights.push({ date: todayStr(), kg: w }); }); setCalc(false); toast(`Target set to ${n0(kcal)} kcal`); }} />
      </Modal>}
    </div>
  );
}

function download(text: string, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
