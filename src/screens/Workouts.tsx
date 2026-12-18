import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, estimateKcal, newWorkout } from '../store';
import { Icon, Modal } from '../components';
import type { Exercise, WExercise, Workout } from '../types';
import { addDays, e1Show, epley1RM, fmtDow, fmtDuration, fmtShort, liftShow, LB, n0, num, parseDate, setKg, todayStr, uid, weekStart } from '../utils';
import { personalBests } from '../insights';

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach(t => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2); });
    setTimeout(() => ctx.close(), 1200);
  } catch {}
}

export const volumeOf = (w: Workout) => w.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).reduce((b, s) => b + setKg(s) * num(s.reps), 0), 0);

export default function Workouts() {
  const { data } = useStore();
  return data.active ? <Session /> : <Overview />;
}

function Overview() {
  const { data, update, toast } = useStore();
  const [view, setView] = useState<Workout | null>(null);
  const [editTpl, setEditTpl] = useState<string | null>(null);
  const exName = (id: string) => data.exercises.find(e => e.id === id)?.name ?? id;
  const history = [...data.workouts].sort((a, b) => b.startedAt - a.startedAt);
  const ws = weekStart(todayStr());
  const weekCount = data.workouts.filter(w => w.date >= ws).length;
  const dow = (parseDate(todayStr()).getDay() + 6) % 7;
  const todaysTpl = data.templates.find(t => t.id === data.settings.plan[dow]);
  const doneToday = data.workouts.some(w => w.date === todayStr());
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  function start(name: string, ids: string[]) {
    update(d => {
      const w = newWorkout(name, todayStr());
      w.exercises = ids.map(id => d.exercises.find(e => e.id === id)).filter(Boolean).map(e => makeWEx(e!, d.workouts, d.settings.liftUnit));
      d.active = w;
    });
  }
  function remove(w: Workout) {
    update(d => { d.workouts = d.workouts.filter(x => x.id !== w.id); });
    setView(null);
    toast(`Deleted ${w.name}`, () => update(d => { d.workouts.push(w); }));
  }

  return (
    <div className="page">
      <header className="head">
        <div><div className="lbl">Workouts · {weekCount} of {data.settings.workoutsPerWeek} this week</div><h1>Start a workout</h1></div>
        <button className="btn primary" onClick={() => start('Workout', [])}><Icon name="play" size={14} />Empty workout</button>
      </header>
      <section className="row">
        <div className="col" style={{ flex: '3 1 480px' }}>
          {todaysTpl && <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, background: doneToday ? 'var(--card)' : 'var(--greenSoft)', borderColor: doneToday ? 'var(--line)' : 'transparent' }}>
            <div className="grow" style={{ flex: 1 }}><div className="lbl">{doneToday ? 'Done today' : "Today's plan"}</div><h2 style={{ fontSize: 22, marginTop: 4 }}>{todaysTpl.name}</h2>
              <div className="muted" style={{ fontSize: 13 }}>{todaysTpl.exerciseIds.map(exName).join(' · ')}</div></div>
            {!doneToday && <button className="btn green lg" onClick={() => start(todaysTpl.name, todaysTpl.exerciseIds)}><Icon name="play" size={14} />Start</button>}
          </div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(230px,1fr))', gap: 16 }}>
            {data.templates.map(t => (
              <div key={t.id} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2>{t.name}</h2>
                  <button className="icon-btn plain" aria-label={`Edit ${t.name}`} onClick={() => setEditTpl(t.id)}><Icon name="edit" size={16} /></button>
                </div>
                <div className="muted" style={{ fontSize: 13, minHeight: 38 }}>{t.exerciseIds.map(exName).join(' · ') || 'No exercises'}</div>
                <button className="btn green" onClick={() => start(t.name, t.exerciseIds)}><Icon name="play" size={14} />Start</button>
              </div>
            ))}
            <button className="card" style={{ padding: 20, border: '1px dashed var(--ink3)', background: 'transparent', color: 'var(--ink2)', fontWeight: 600, minHeight: 150 }}
              onClick={() => { const id = 'tpl-' + uid(); update(d => { d.templates.push({ id, name: 'New routine', exerciseIds: [] }); }); setEditTpl(id); }}>+ New routine</button>
          </div>
        </div>
        <div className="col" style={{ flex: '2 1 320px', gap: 20 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ marginBottom: 4 }}>Weekly plan</h2>
          {DAYS.map((d, i) => (
            <div key={d} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 36, fontWeight: i === dow ? 700 : 500, color: i === dow ? 'var(--ink)' : 'var(--ink3)' }}>{d}</span>
              <select className="input" style={{ height: 36 }} aria-label={`${d} plan`} value={data.settings.plan[i] ?? ''} onChange={e => update(x => { x.settings.plan[i] = e.target.value || null; })}>
                <option value="">Rest</option>{data.templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            </div>))}
        </div>
        <div className="card" style={{ padding: '8px 0' }}>
          <h2 style={{ padding: '14px 20px' }}>History</h2>
          {history.length === 0 ? <div className="empty">Finished workouts will show up here.</div> :
            <div className="list" style={{ borderTop: '1px solid var(--line2)', maxHeight: 560, overflow: 'auto' }}>
              {history.slice(0, 60).map(w => (
                <button key={w.id} className="li" onClick={() => setView(w)}>
                  <div style={{ width: 48, flex: 'none' }}><div style={{ fontWeight: 600 }}>{fmtDow(w.date)}</div><div className="muted" style={{ fontSize: 12 }}>{fmtShort(w.date)}</div></div>
                  <div className="grow"><div className="ellip" style={{ fontWeight: 600 }}>{w.name}</div>
                    <div className="muted ellip" style={{ fontSize: 12 }}>{w.endedAt ? fmtDuration(w.endedAt - w.startedAt) : ''} · {w.exercises.length} exercise{w.exercises.length === 1 ? '' : 's'}{volumeOf(w) ? ` · ${n0(volumeOf(w))} kg` : ''}</div></div>
                  <div style={{ textAlign: 'right' }}><div className="num">{n0(w.kcal)}</div><div className="muted" style={{ fontSize: 11 }}>kcal</div></div>
                </button>))}
            </div>}
        </div>
        </div>
      </section>
      {view && <Modal title={`${view.name} · ${fmtShort(view.date)}`} onClose={() => setView(null)}>
        {view.exercises.map((e, i) => (
          <div key={i}><div style={{ fontWeight: 600, marginBottom: 4 }}>{e.name}</div>
            <div className="muted" style={{ fontSize: 13 }}>{e.kind === 'cardio' ? `${e.minutes || 0} min${num(e.distanceKm) ? ` · ${e.distanceKm} km` : ''}` : e.sets.filter(s => s.done).map(s => `${liftShow(setKg(s), data.settings.liftUnit)} ${data.settings.liftUnit} × ${s.reps || 0}`).join(' · ') || 'No sets completed'}</div></div>))}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--line)', paddingTop: 14 }}>
          <span className="muted">≈ {n0(view.kcal)} kcal burned{view.endedAt ? ` · ${fmtDuration(view.endedAt - view.startedAt)}` : ''}</span>
          <button className="btn danger" onClick={() => remove(view)}><Icon name="trash" size={16} />Delete</button>
        </div>
      </Modal>}
      {editTpl && <TemplateEditor id={editTpl} onClose={() => setEditTpl(null)} />}
    </div>
  );
}

function makeWEx(e: Exercise, history: Workout[], unit: 'kg' | 'lb'): WExercise {
  if (e.kind === 'cardio') return { exerciseId: e.id, name: e.name, kind: 'cardio', sets: [], minutes: '', distanceKm: '' };
  const last = [...history].sort((a, b) => b.startedAt - a.startedAt).find(w => w.exercises.some(x => x.exerciseId === e.id))?.exercises.find(x => x.exerciseId === e.id);
  const prev = last?.sets.filter(s => s.done) ?? [];
  const n = Math.max(3, prev.length);
  const u = unit === 'lb' ? 'lb' as const : undefined;
  const kgOf = (s?: { kg: string; u?: 'lb' }) => s && s.kg !== '' ? liftShow(setKg(s), unit) : '';
  return { exerciseId: e.id, name: e.name, kind: 'strength', sets: Array.from({ length: n }, (_, i) => ({ kg: kgOf(prev[i] ?? prev.at(-1)), reps: prev[i]?.reps ?? prev.at(-1)?.reps ?? '', done: false, u })) };
}

const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
function PlateCalc({ initialKg, onClose }: { initialKg: number; onClose: () => void }) {
  const { data } = useStore();
  const unit = data.settings.liftUnit;
  const bar = unit === 'lb' ? Math.round(data.settings.barKg / LB) : data.settings.barKg;
  const [target, setTarget] = useState(initialKg > 0 ? liftShow(initialKg, unit) : '');
  const t = num(target);
  let side = (t - bar) / 2; const plates: number[] = [];
  if (side > 0) for (const p of PLATES[unit]) while (side >= p - 1e-9) { plates.push(p); side -= p; }
  const left = Math.round(side * 100) / 100;
  const colors: Record<number, string> = { 25: '#C2412D', 20: '#3A64D8', 15: '#D9A92B', 10: '#1F7A52', 5: '#ECEEF0', 2.5: '#15181C', 1.25: '#9AA1A9', 45: '#3A64D8', 35: '#D9A92B', };
  return (
    <Modal title="Plate calculator" onClose={onClose}>
      <label className="field">Target weight ({unit})<input className="input" inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} autoFocus /></label>
      {t <= bar ? <div className="muted">That's just the {bar} {unit} bar{t < bar && t > 0 ? ' — the target is lighter than the bar' : ''}.</div> : <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, padding: '20px 0', background: 'var(--bg)', borderRadius: 12 }} aria-hidden="true">
          <div style={{ width: 60, height: 10, background: '#9AA1A9', borderRadius: 3 }} />
          {plates.map((p, i) => <div key={i} style={{ width: p >= 15 || p >= 35 ? 16 : 12, height: 30 + Math.min(p, 45) * 2.4, borderRadius: 4, background: colors[p] ?? '#5B616A', border: '1px solid rgba(0,0,0,.15)' }} />)}
          <div style={{ width: 24, height: 10, background: '#9AA1A9', borderRadius: 3 }} />
        </div>
        <div style={{ fontSize: 16 }}>Each side: <b>{plates.length ? plates.join(' + ') : 'nothing'} {unit}</b></div>
        <div className="muted" style={{ fontSize: 13 }}>Bar {bar} {unit} + {Math.round((t - bar - left * 2) * 10) / 10} {unit} of plates{left > 0 ? ` · ${left} ${unit} per side can't be made with standard plates` : ''}.</div>
      </>}
    </Modal>
  );
}

function Session() {
  const { data, update, toast, latestWeight } = useStore();
  const w = data.active!;
  const [now, setNow] = useState(Date.now());
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const unit = data.settings.liftUnit;
  const [plateFor, setPlateFor] = useState<number | null>(null);
  const beeped = useRef(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (restEnd && now >= restEnd && !beeped.current) { beeped.current = true; beep(); setRestEnd(null); }
  }, [now, restEnd]);

  const prevFor = useMemo(() => {
    const m = new Map<string, string[]>();
    const sorted = [...data.workouts].sort((a, b) => b.startedAt - a.startedAt);
    for (const e of w.exercises) {
      const last = sorted.find(x => x.exercises.some(y => y.exerciseId === e.exerciseId))?.exercises.find(y => y.exerciseId === e.exerciseId);
      m.set(e.exerciseId, last ? last.sets.filter(s => s.done).map(s => `${liftShow(setKg(s), unit)} × ${s.reps}`) : []);
    }
    return m;
  }, [data.workouts, w.exercises.length, unit]);

  // If the lifting unit changes mid-workout, convert the numbers already typed.
  useEffect(() => {
    const want = unit === 'lb' ? 'lb' : undefined;
    if (!w.exercises.some(e => e.sets.some(s => s.u !== want))) return;
    ed(a => { for (const e of a.exercises) for (const s of e.sets) if (s.u !== want) { s.kg = s.kg === '' ? '' : liftShow(setKg(s), unit); s.u = want; } });
  }, [unit]);
  const histPB = useMemo(() => personalBests(data, w.id), [data.workouts]);
  const met = (id: string) => data.exercises.find(e => e.id === id)?.met;
  const kcal = estimateKcal(w, latestWeight, now, met);
  const vol = volumeOf(w);
  const setsDone = w.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
  const ed = (fn: (a: Workout) => void) => update(d => { if (d.active) fn(d.active); });

  function toggleSet(ei: number, si: number) {
    const ex = w.exercises[ei], set = ex.sets[si], was = set.done;
    ed(a => { a.exercises[ei].sets[si].done = !was; });
    if (was) return;
    // Supersets: rest only after the last exercise in the group.
    if (!ex.superset) { beeped.current = false; setRestEnd(Date.now() + data.settings.restSeconds * 1000); }
    // Personal best? Compare with history and with sets already done today.
    const kg = setKg(set), reps = num(set.reps), e1 = epley1RM(kg, reps), prev = histPB.get(ex.exerciseId);
    const today = Math.max(0, ...ex.sets.filter((s, i) => s.done && i !== si).map(s => epley1RM(setKg(s), num(s.reps))));
    if (prev && e1 > prev.bestE1rm + 0.01 && e1 > today) toast(`New personal best! ${ex.name}: ${liftShow(kg, unit)} ${unit} × ${reps} (est. 1-rep max ${e1Show(e1, unit)} ${unit})`);
  }
  function finish(saveAsTemplate: boolean, date: string) {
    update(d => {
      if (!d.active) return;
      const done = { ...d.active, date, endedAt: Date.now() };
      done.exercises = done.exercises.map(e => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.kind === 'cardio' ? num(e.minutes) > 0 : e.sets.length > 0);
      done.kcal = estimateKcal(done, latestWeight, Date.now(), met);
      d.workouts.push(done);
      if (saveAsTemplate) d.templates.push({ id: 'tpl-' + uid(), name: done.name, exerciseIds: done.exercises.map(e => e.exerciseId) });
      d.active = null;
    });
    toast('Workout saved. Nice work.');
  }

  const ws = weekStart(todayStr());
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const restLeft = restEnd ? Math.max(0, restEnd - now) : 0;

  return (
    <div className="page">
      <header className="head">
        <div>
          <div className="lbl">Workout in progress · {fmtDuration(now - w.startedAt)}</div>
          <input aria-label="Workout name" value={w.name} onChange={e => ed(a => { a.name = e.target.value; })}
            style={{ font: '600 32px/1.15 var(--display)', letterSpacing: '-.02em', border: 0, background: 'transparent', padding: 0, marginTop: 6, width: '100%', maxWidth: 520, outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {restEnd ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 40, padding: '0 6px 0 14px', borderRadius: 10, background: 'var(--blueSoft)', color: 'var(--blueInk)', fontWeight: 600 }}>
              <Icon name="timer" size={16} />Rest {fmtDuration(restLeft)}
              <button className="btn ghost" style={{ height: 30, padding: '0 8px', color: 'inherit' }} onClick={() => setRestEnd(restEnd + 15000)}>+15s</button>
              <button className="btn ghost" style={{ height: 30, padding: '0 8px', color: 'inherit' }} onClick={() => setRestEnd(null)}>Skip</button>
            </div>) : <span className="muted" style={{ fontSize: 13 }}>Rest timer starts when you tick a set</span>}
          <button className="btn" onClick={() => { if (confirm('Discard this workout? Nothing will be saved.')) update(d => { d.active = null; }); }}>Discard</button>
          <button className="btn primary" onClick={() => setFinishing(true)}>Finish workout</button>
        </div>
      </header>

      <section className="row">
        <div className="col" style={{ flex: '3 1 480px' }}>
          {w.exercises.length === 0 && <div className="card empty">Add your first exercise to get going.</div>}
          {w.exercises.map((e, ei) => (
            <div key={ei} className="card" style={{ padding: '18px 22px', ...(e.superset || w.exercises[ei - 1]?.superset ? { borderColor: 'var(--blue)' } : {}), ...(w.exercises[ei - 1]?.superset ? { marginTop: -10, borderTopLeftRadius: 4, borderTopRightRadius: 4 } : {}), ...(e.superset ? { borderBottomLeftRadius: 4, borderBottomRightRadius: 4 } : {}) }}>
              {e.superset && !w.exercises[ei - 1]?.superset && <div className="badge" style={{ background: 'var(--blueSoft)', color: 'var(--blueInk)', marginBottom: 8 }}>Superset · rest after the last one</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
                <h2>{e.name}</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {e.kind === 'strength' && <span className="muted" style={{ fontSize: 13 }}>{prevFor.get(e.exerciseId)?.length ? `Last: ${prevFor.get(e.exerciseId)!.join(', ')}` : 'First time'}</span>}
                  {e.kind === 'strength' && <button className="icon-btn plain" title="Plate calculator" aria-label={`Plate calculator for ${e.name}`} onClick={() => setPlateFor(setKg(e.sets.find(s => !s.done) ?? e.sets.at(-1) ?? { kg: '' }))}><Icon name="workout" size={16} /></button>}
                  {ei < w.exercises.length - 1 && <button className={'icon-btn plain'} title={e.superset ? 'Unlink superset' : 'Superset with the next exercise'} aria-pressed={!!e.superset} aria-label="Superset with next exercise"
                    style={e.superset ? { background: 'var(--blueSoft)', color: 'var(--blueInk)' } : undefined} onClick={() => ed(a => { a.exercises[ei].superset = !a.exercises[ei].superset; })}><Icon name="link" size={16} /></button>}
                  <button className="icon-btn plain" aria-label={`Remove ${e.name}`} onClick={() => ed(a => { a.exercises.splice(ei, 1); })}><Icon name="trash" size={16} /></button>
                </div>
              </div>
              <input className="input" style={{ height: 32, fontSize: 13, marginBottom: 10, background: 'transparent', borderStyle: 'dashed' }} placeholder="Add a note (seat height, grip, cues…)" aria-label={`Note for ${e.name}`}
                value={data.exercises.find(x => x.id === e.exerciseId)?.note ?? ''} onChange={x => update(d => { const xe = d.exercises.find(y => y.id === e.exerciseId); if (xe) xe.note = x.target.value; })} />
              {e.kind === 'cardio' ? (
                <div style={{ display: 'flex', gap: 10 }}>
                  <label className="field" style={{ flex: 1 }}>Minutes<input className="input" inputMode="decimal" value={e.minutes} onChange={x => ed(a => { a.exercises[ei].minutes = x.target.value; })} /></label>
                  <label className="field" style={{ flex: 1 }}>Distance (km, optional)<input className="input" inputMode="decimal" value={e.distanceKm} onChange={x => ed(a => { a.exercises[ei].distanceKm = x.target.value; })} /></label>
                </div>
              ) : <>
                <div className="setgrid" style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink3)', textTransform: 'uppercase', letterSpacing: '.05em', paddingBottom: 6 }}>
                  <span>Set</span><span>Previous</span><span>{unit}</span><span>Reps</span><span /><span />
                </div>
                {e.sets.map((s, si) => (
                  <div key={si} className={'setgrid' + (s.done ? ' done' : '')} style={{ padding: '4px 0' }}>
                    <span style={{ fontWeight: 600 }}>{si + 1}</span>
                    <span className="muted" style={{ fontSize: 13 }}>{prevFor.get(e.exerciseId)?.[si] ?? '—'}</span>
                    <input className="cell" inputMode="decimal" aria-label={`Set ${si + 1} weight`} value={s.kg} placeholder="0" onChange={x => ed(a => { a.exercises[ei].sets[si].kg = x.target.value; a.exercises[ei].sets[si].u = unit === 'lb' ? 'lb' : undefined; })} />
                    <input className="cell" inputMode="numeric" aria-label={`Set ${si + 1} reps`} value={s.reps} placeholder="0" onChange={x => ed(a => { a.exercises[ei].sets[si].reps = x.target.value; })}
                      onKeyDown={x => { if (x.key === 'Enter') toggleSet(ei, si); }} />
                    <button className={'check' + (s.done ? ' on' : '')} aria-label={`Mark set ${si + 1} ${s.done ? 'not done' : 'done'}`} aria-pressed={s.done} onClick={() => toggleSet(ei, si)}><Icon name="check" size={16} sw={2.6} /></button>
                    <button className="icon-btn plain" style={{ width: 32, height: 32 }} aria-label={`Delete set ${si + 1}`} onClick={() => ed(a => { a.exercises[ei].sets.splice(si, 1); })}><Icon name="x" size={14} /></button>
                  </div>
                ))}
                <button className="btn ghost" style={{ marginTop: 6, height: 34 }} onClick={() => ed(a => { const last = a.exercises[ei].sets.at(-1); a.exercises[ei].sets.push({ kg: last?.kg ?? '', reps: last?.reps ?? '', done: false, u: unit === 'lb' ? 'lb' : undefined }); })}><Icon name="plus" size={14} />Add set</button>
              </>}
            </div>
          ))}
          <button className="btn lg" style={{ border: '1px dashed var(--ink3)', background: 'transparent' }} onClick={() => setAdding(true)}>+ Add exercise</button>
        </div>

        <aside className="col" style={{ flex: '2 1 300px', gap: 20 }}>
          <div className="card kpi">
            <div><div className="num" style={{ fontSize: 24 }}>{n0(vol)}</div><div className="muted" style={{ fontSize: 13 }}>kg volume</div></div>
            <div><div className="num" style={{ fontSize: 24 }}>{setsDone}</div><div className="muted" style={{ fontSize: 13 }}>sets done</div></div>
            <div><div className="num" style={{ fontSize: 24 }}>≈ {n0(kcal)}</div><div className="muted" style={{ fontSize: 13 }}>kcal so far</div></div>
          </div>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="lbl">This week</div>
            {week.map(d => {
              const ws2 = data.workouts.filter(x => x.date === d);
              const isToday = d === todayStr();
              return (
                <div key={d} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ width: 36, color: 'var(--ink3)', fontWeight: 500 }}>{fmtDow(d)}</span>
                  <span style={{ width: 10, height: 10, borderRadius: 5, background: isToday ? 'var(--blue)' : ws2.length ? 'var(--green)' : 'var(--line)' }} />
                  <span className="ellip" style={{ flex: 1, fontWeight: 500, color: ws2.length || isToday ? 'var(--ink)' : 'var(--ink3)' }}>{[...ws2.map(x => x.name), ...(isToday ? [w.name + ' (now)'] : [])].join(', ') || 'Rest'}</span>
                </div>);
            })}
          </div>
        </aside>
      </section>
      {adding && <ExercisePicker onClose={() => setAdding(false)} onPick={ex => { ed(a => { a.exercises.push(makeWEx(ex, data.workouts, unit)); }); setAdding(false); }} />}
      {plateFor !== null && <PlateCalc initialKg={plateFor} onClose={() => setPlateFor(null)} />}
      {finishing && <FinishModal w={w} kcal={kcal} onClose={() => setFinishing(false)} onFinish={finish} />}
    </div>
  );
}

function FinishModal({ w, kcal, onClose, onFinish }: { w: Workout; kcal: number; onClose: () => void; onFinish: (tpl: boolean, date: string) => void }) {
  const { data } = useStore();
  const [tpl, setTpl] = useState(false);
  const [date, setDate] = useState(w.date);
  const isTpl = data.templates.some(t => t.name === w.name);
  const nothing = w.exercises.every(e => e.kind === 'cardio' ? num(e.minutes) <= 0 : !e.sets.some(s => s.done));
  return (
    <Modal title="Finish workout" onClose={onClose}>
      {nothing ? <div style={{ color: 'var(--orangeInk)' }}>No sets are ticked yet, so nothing would be saved. Tick the sets you did, or add minutes for cardio.</div>
        : <div className="muted">Only ticked sets are saved. Estimated burn: <b style={{ color: 'var(--ink)' }}>≈ {n0(kcal)} kcal</b>.</div>}
      <label className="field">Date<input type="date" className="input" value={date} max={todayStr()} onChange={e => setDate(e.target.value || w.date)} /></label>
      {!isTpl && <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}><input type="checkbox" checked={tpl} onChange={e => setTpl(e.target.checked)} style={{ width: 18, height: 18 }} />Save as a routine I can start again</label>}
      <button className="btn green lg" disabled={nothing} onClick={() => onFinish(tpl, date)}>Save workout</button>
    </Modal>
  );
}

export function ExercisePicker({ onClose, onPick }: { onClose: () => void; onPick: (e: Exercise) => void }) {
  const { data, update } = useStore();
  const [q, setQ] = useState(''); const [group, setGroup] = useState('All');
  const groups = ['All', ...Array.from(new Set(data.exercises.map(e => e.group)))];
  const list = data.exercises.filter(e => (group === 'All' || e.group === group) && e.name.toLowerCase().includes(q.trim().toLowerCase()));
  function create() {
    const name = q.trim(); if (!name) return;
    const ex: Exercise = { id: 'x-' + uid(), name, group: group === 'All' || group === 'Cardio' ? (group === 'Cardio' ? 'Cardio' : 'Other') : group, kind: group === 'Cardio' ? 'cardio' : 'strength', met: group === 'Cardio' ? 6 : undefined, custom: true };
    update(d => { d.exercises.push(ex); }); onPick(ex);
  }
  return (
    <Modal title="Add exercise" onClose={onClose} width={620}>
      <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Search exercises" aria-label="Search exercises" onKeyDown={e => { if (e.key === 'Enter') list[0] ? onPick(list[0]) : create(); }} />
      <div className="chips">{groups.map(g => <button key={g} className={'chip' + (g === group ? ' on' : '')} onClick={() => setGroup(g)}>{g}</button>)}</div>
      <div className="list" style={{ maxHeight: 360, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
        {list.map(e => <button key={e.id} className="li" onClick={() => onPick(e)}><span className="grow" style={{ fontWeight: 500 }}>{e.name}</span><span className="muted" style={{ fontSize: 12 }}>{e.group}</span></button>)}
        {list.length === 0 && <div className="empty">No match.</div>}
      </div>
      {q.trim() && !data.exercises.some(e => e.name.toLowerCase() === q.trim().toLowerCase()) &&
        <button className="btn" onClick={create}><Icon name="plus" size={14} />Create “{q.trim()}”{group === 'Cardio' ? ' (cardio)' : ''}</button>}
    </Modal>
  );
}

function TemplateEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, update } = useStore();
  const t = data.templates.find(x => x.id === id);
  const [picking, setPicking] = useState(false);
  if (!t) return null;
  type T = NonNullable<typeof t>;
  const ed = (fn: (x: T) => void) => update(d => { const x = d.templates.find(y => y.id === id); if (x) fn(x); });
  return (
    <Modal title="Edit routine" onClose={onClose}>
      <label className="field">Name<input className="input" value={t.name} onChange={e => ed(x => { x.name = e.target.value; })} /></label>
      <div className="list" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
        {t.exerciseIds.map((eid, i) => (
          <div key={i} className="li" style={{ padding: '8px 12px' }}>
            <span className="grow">{data.exercises.find(e => e.id === eid)?.name ?? eid}</span>
            <button className="icon-btn plain" aria-label="Move up" disabled={i === 0} onClick={() => ed(x => { [x.exerciseIds[i - 1], x.exerciseIds[i]] = [x.exerciseIds[i], x.exerciseIds[i - 1]]; })}><Icon name="left" size={14} /></button>
            <button className="icon-btn plain" aria-label="Remove" onClick={() => ed(x => { x.exerciseIds.splice(i, 1); })}><Icon name="x" size={14} /></button>
          </div>))}
        {t.exerciseIds.length === 0 && <div className="empty">No exercises yet.</div>}
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
        <button className="btn danger" onClick={() => { if (confirm(`Delete the routine “${t.name}”?`)) { update(d => { d.templates = d.templates.filter(x => x.id !== id); }); onClose(); } }}><Icon name="trash" size={16} />Delete routine</button>
        <div style={{ display: 'flex', gap: 10 }}><button className="btn" onClick={() => setPicking(true)}><Icon name="plus" size={14} />Add exercise</button><button className="btn primary" onClick={onClose}>Done</button></div>
      </div>
      {picking && <ExercisePicker onClose={() => setPicking(false)} onPick={e => { ed(x => { x.exerciseIds.push(e.id); }); setPicking(false); }} />}
    </Modal>
  );
}
