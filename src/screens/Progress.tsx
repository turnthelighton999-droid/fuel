import { useEffect, useMemo, useState } from 'react';
import { useStore, dayTotals } from '../store';
import { Bars, Icon, MultiChart, Modal, WeightField } from '../components';
import { adaptiveTdee, personalBests, trendSeries, lastWeekStart } from '../insights';
import WeeklyCheckIn, { suggestedTarget } from './CheckIn';
import { macrosFor } from './Settings';
import { addDays, e1Show, epley1RM, fmtShort, fmtWeight, liftShow, n0, n1, num, setKg, todayStr, weightIn, uid } from '../utils';
import type { Measurement } from '../types';
import { addPhotos, deletePhoto, usePhotoUrl } from '../platform';

function PhotoImg({ file, alt = '', style }: { file: string; alt?: string; style: React.CSSProperties }) {
  const url = usePhotoUrl(file);
  return url ? <img src={url} alt={alt} style={style} /> : <div style={{ ...style, background: 'var(--track)' }} />;
}

const MEAS: [keyof Omit<Measurement, 'date'>, string][] = [['waist', 'Waist'], ['chest', 'Chest'], ['hips', 'Hips'], ['arm', 'Arm'], ['thigh', 'Thigh'], ['neck', 'Neck']];

export default function Progress() {
  const { data, update, toast, latestWeight } = useStore();
  const s = data.settings, unit = s.weightUnit;
  const today = todayStr();
  const [range, setRange] = useState(90);
  const [wDate, setWDate] = useState(today);
  const [wKg, setWKg] = useState(NaN);
  const [formKey, setFormKey] = useState(0);
  const [checkIn, setCheckIn] = useState(false);

  const from = addDays(today, -range);
  const series = trendSeries(data, from, today);
  const latest = series.at(-1);
  const firstT = series[0];
  const fmtU = (v: number) => unit === 'st' ? `${n1(v)} st` : `${n1(v)} ${unit}`;

  function saveWeight() {
    if (!(wKg >= 20 && wKg <= 400)) { toast('Enter a realistic weight'); return; }
    update(d => { d.weights = d.weights.filter(w => w.date !== wDate); d.weights.push({ date: wDate, kg: wKg }); });
    setWKg(NaN); setFormKey(k => k + 1); toast(`Logged ${fmtWeight(wKg, unit)} for ${fmtShort(wDate)}`);
  }

  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const intake = days.map((d, i) => ({ label: [0, 10, 20, 29].includes(i) ? fmtShort(d) : '', value: dayTotals(data.entries, d).kcal, title: `${fmtShort(d)}: ${n0(dayTotals(data.entries, d).kcal)} kcal` }));
  const loggedDays = intake.filter(x => x.value > 0);
  const avg = loggedDays.length ? loggedDays.reduce((a, x) => a + x.value, 0) / loggedDays.length : 0;

  const ad = adaptiveTdee(data, today);
  const target = ad.ok ? suggestedTarget(ad.tdee, s.goalDeltaKcal) : null;

  const pbs = useMemo(() => [...personalBests(data).values()].sort((a, b) => b.date.localeCompare(a.date)), [data.workouts]);
  const [exId, setExId] = useState('');
  const ex = exId || pbs[0]?.exerciseId || '';
  const exPoints = useMemo(() => [...data.workouts].sort((a, b) => a.startedAt - b.startedAt).flatMap(w => {
    const e = w.exercises.find(x => x.exerciseId === ex); if (!e) return [];
    const best = Math.max(0, ...e.sets.filter(x => x.done).map(x => epley1RM(setKg(x), num(x.reps))));
    return best > 0 ? [{ x: fmtShort(w.date), y: best }] : [];
  }), [data.workouts, ex]);
  const lift = (kg: number) => `${liftShow(kg, s.liftUnit)} ${s.liftUnit}`;
  const est = (kg: number) => `${e1Show(kg, s.liftUnit)} ${s.liftUnit}`;

  return (
    <div className="page">
      <header className="head">
        <div><div className="lbl">Progress</div><h1>How you're trending</h1></div>
        <button className="btn" onClick={() => setCheckIn(true)}><Icon name="today" size={16} />Last week's check-in</button>
      </header>

      <section className="row">
        <div className="card" style={{ flex: '3 1 480px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h2>Body weight</h2>
            <div className="seg">{[30, 90, 365].map(r => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r === 365 ? '1 year' : `${r} days`}</button>)}</div>
          </div>
          <div className="kpi">
            <div><div className="num" style={{ fontSize: 26 }}>{latest ? fmtWeight(latest.trend, unit) : '—'}</div><div className="muted" style={{ fontSize: 13 }}>trend weight</div></div>
            <div><div className="num" style={{ fontSize: 26, color: latest && firstT && latest.trend - firstT.trend <= 0 ? 'var(--green)' : undefined }}>{latest && firstT && series.length > 7 ? fmtWeight(latest.trend - firstT.trend, unit, true) : '—'}</div><div className="muted" style={{ fontSize: 13 }}>change in range</div></div>
            {s.goalWeightKg ? <div><div className="num" style={{ fontSize: 26 }}>{latest ? fmtWeight(Math.abs(latest.trend - s.goalWeightKg), unit) : '—'}</div><div className="muted" style={{ fontSize: 13 }}>to goal ({fmtWeight(s.goalWeightKg, unit)})</div></div> : null}
          </div>
          {series.length ? <MultiChart ariaLabel="Body weight and trend" labels={series.map(p => fmtShort(p.date))} fmt={fmtU}
              series={[{ name: 'Weigh-ins', mode: 'dots', color: 'var(--ink3)', values: series.map(p => p.actual != null ? weightIn(p.actual, unit) : undefined) },
                       { name: 'Trend', mode: 'line', color: 'var(--green)', values: series.map(p => weightIn(p.trend, unit)) }]} />
            : <div className="empty">Log your weight below to see a trend. Weigh in at the same time each morning; the trend line smooths out daily water swings.</div>}
          <form key={formKey} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }} onSubmit={e => { e.preventDefault(); saveWeight(); }}>
            <label className="field">Date<input type="date" className="input" style={{ width: 170 }} value={wDate} max={today} onChange={e => setWDate(e.target.value || today)} /></label>
            <div style={{ width: unit === 'st' ? 200 : 140 }}><WeightField unit={unit} kg={NaN} onChange={setWKg} /></div>
            <button className="btn green" style={{ height: 42 }} disabled={!(wKg > 0)}><Icon name="scale" size={16} />Log weight</button>
          </form>
          {data.weights.length > 0 && <details><summary className="muted" style={{ cursor: 'pointer', fontSize: 13 }}>All weigh-ins ({data.weights.length})</summary>
            <table className="tbl" style={{ marginTop: 8 }}><tbody>{[...data.weights].sort((a, b) => b.date.localeCompare(a.date)).map(w => (
              <tr key={w.date}><td>{fmtShort(w.date)}</td><td>{fmtWeight(w.kg, unit)}</td><td style={{ textAlign: 'right' }}>
                <button className="icon-btn plain" aria-label={`Delete ${fmtShort(w.date)}`} onClick={() => update(d => { d.weights = d.weights.filter(x => x.date !== w.date); })}><Icon name="trash" size={14} /></button></td></tr>))}
            </tbody></table></details>}
        </div>

        <div className="col" style={{ flex: '2 1 340px', gap: 20 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2>Your real maintenance</h2>
            {ad.ok ? <>
              <div className="num" style={{ fontSize: 30 }}>{n0(ad.tdee)} <span style={{ fontSize: 14, fontWeight: 500 }}>kcal/day</span></div>
              <div className="muted" style={{ fontSize: 13 }}>From {ad.loggedDays} logged days averaging {n0(ad.avgIntake)} kcal while your trend weight moved {fmtWeight(ad.trendChange, unit, true)} over 3 weeks.</div>
              {target !== s.calorieGoal ? <button className="btn green" onClick={() => { update(d => { d.settings = { ...d.settings, calorieGoal: target!, ...macrosFor(target!, latestWeight) }; }); toast(`Target updated to ${n0(target!)} kcal`); }}>Set my target to {n0(target!)} kcal</button>
                : <div style={{ fontSize: 13, color: 'var(--green)', fontWeight: 600 }}>Your target of {n0(s.calorieGoal)} kcal already matches your goal.</div>}
            </> : <>
              <div className="muted" style={{ fontSize: 14 }}>Fuel learns your true maintenance calories from what you eat and how your weight actually moves. It needs about 3 weeks:</div>
              <ProgressLine label="Fully logged days" have={ad.loggedDays} need={ad.needDays} />
              <ProgressLine label="Weigh-ins" have={ad.weighIns} need={ad.needWeighIns} />
            </>}
          </div>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2>Calories, last 30 days</h2>
            <div className="kpi">
              <div><div className="num" style={{ fontSize: 22 }}>{avg ? n0(avg) : '—'}</div><div className="muted" style={{ fontSize: 13 }}>daily average</div></div>
              <div><div className="num" style={{ fontSize: 22 }}>{loggedDays.length}</div><div className="muted" style={{ fontSize: 13 }}>days logged</div></div>
            </div>
            <Bars data={intake} goal={s.calorieGoal} height={130} goalLabel={`Goal ${n0(s.calorieGoal)}`} />
          </div>
        </div>
      </section>

      <section className="row">
        <div className="card" style={{ flex: '3 1 480px', padding: '8px 0' }}>
          <h2 style={{ padding: '14px 24px 6px' }}>Personal bests</h2>
          {pbs.length === 0 ? <div className="empty">Finish a strength workout and your records appear here.</div> :
            <div style={{ overflowX: 'auto', padding: '0 24px 12px' }}><table className="tbl"><thead><tr><th>Exercise</th><th>Heaviest set</th><th>Est. 1-rep max</th><th>Set on</th></tr></thead><tbody>
              {pbs.map(p => <tr key={p.exerciseId} style={{ cursor: 'pointer', background: p.exerciseId === ex ? 'var(--soft)' : undefined }} onClick={() => setExId(p.exerciseId)}>
                <td style={{ fontWeight: 600, paddingLeft: 6 }}>{p.name}</td><td>{lift(p.bestKg)} × {p.bestKgReps}</td><td>{est(p.bestE1rm)}</td><td className="muted">{fmtShort(p.date)}</td></tr>)}
            </tbody></table></div>}
        </div>
        <div className="card" style={{ flex: '2 1 340px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>Strength · {pbs.find(p => p.exerciseId === ex)?.name ?? 'est. 1-rep max'}</h2>
          {exPoints.length ? <>
            <MultiChart ariaLabel="Estimated one-rep max over time" height={150} labels={exPoints.map(p => p.x)} fmt={v => est(v)} series={[{ name: 'Est. 1RM', mode: 'line', color: 'var(--blue)', values: exPoints.map(p => p.y) }]} />
            {exPoints.length > 1 && <div className="muted" style={{ fontSize: 13 }}>{est(exPoints[0].y)} → <b style={{ color: 'var(--ink)' }}>{est(exPoints.at(-1)!.y)}</b> over {exPoints.length} sessions. Click a row to switch lift.</div>}
          </> : <div className="empty">No strength data yet.</div>}
        </div>
      </section>

      <section className="row">
        <Measurements />
        <Photos />
      </section>
      {checkIn && <WeeklyCheckIn ws={lastWeekStart(today)} onClose={() => setCheckIn(false)} />}
    </div>
  );
}

function ProgressLine({ label, have, need }: { label: string; have: number; need: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{label}</span><span className="muted">{Math.min(have, need)} / {need}</span></div>
      <div className="bar"><div style={{ width: `${Math.min(100, have / need * 100)}%`, background: 'var(--green)' }} /></div>
    </div>
  );
}

function Measurements() {
  const { data, update, toast } = useStore();
  const today = todayStr();
  const [open, setOpen] = useState(false);
  const [which, setWhich] = useState<keyof Omit<Measurement, 'date'>>('waist');
  const ms = [...data.measurements].sort((a, b) => a.date.localeCompare(b.date));
  const pts = ms.filter(m => m[which] != null);
  const last = (k: keyof Omit<Measurement, 'date'>) => [...ms].reverse().find(m => m[k] != null)?.[k];
  const firstV = pts[0]?.[which], lastV = pts.at(-1)?.[which];
  return (
    <div className="card" style={{ flex: '3 1 480px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2>Measurements</h2><button className="btn" onClick={() => setOpen(true)}><Icon name="plus" size={14} />Add measurements</button></div>
      <div className="chips">{MEAS.map(([k, l]) => <button key={k} className={'chip' + (k === which ? ' on' : '')} onClick={() => setWhich(k)}>{l}{last(k) != null ? ` · ${n1(last(k)!)} cm` : ''}</button>)}</div>
      {pts.length ? <>
        <MultiChart ariaLabel={`${which} over time`} height={140} labels={pts.map(m => fmtShort(m.date))} fmt={v => `${n1(v)} cm`} series={[{ name: MEAS.find(m => m[0] === which)![1], mode: 'line', color: 'var(--orange)', values: pts.map(m => m[which]) }]} />
        {pts.length > 1 && firstV != null && lastV != null && <div className="muted" style={{ fontSize: 13 }}>{n1(firstV)} → <b style={{ color: 'var(--ink)' }}>{n1(lastV)} cm</b> ({lastV - firstV > 0 ? '+' : ''}{n1(lastV - firstV)} cm)</div>}
      </> : <div className="empty">Measure every 2–4 weeks, same time of day. The tape often moves when the scale doesn't.</div>}
      {open && <MeasureModal onClose={() => setOpen(false)} onSave={m => { update(d => { d.measurements = d.measurements.filter(x => x.date !== m.date); d.measurements.push(m); }); setOpen(false); toast('Measurements saved'); }} today={today} prev={ms.at(-1)} />}
    </div>
  );
}

function MeasureModal({ onClose, onSave, today, prev }: { onClose: () => void; onSave: (m: Measurement) => void; today: string; prev?: Measurement }) {
  const [date, setDate] = useState(today);
  const [v, setV] = useState<Record<string, string>>({});
  const any = Object.values(v).some(x => num(x) > 0);
  return (
    <Modal title="Add measurements" onClose={onClose}>
      <label className="field">Date<input type="date" className="input" value={date} max={today} onChange={e => setDate(e.target.value || today)} /></label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 10 }}>
        {MEAS.map(([k, l]) => <label key={k} className="field">{l} (cm)<input className="input" inputMode="decimal" placeholder={prev?.[k] != null ? `last ${n1(prev[k]!)}` : ''} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} /></label>)}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>Fill in whichever you measure; blanks are skipped.</div>
      <button className="btn green lg" disabled={!any} onClick={() => { const m: Measurement = { date }; for (const [k] of MEAS) if (num(v[k]) > 0) (m as any)[k] = num(v[k]); onSave(m); }}>Save</button>
    </Modal>
  );
}

function Photos() {
  const { data, update, toast } = useStore();
  const [view, setView] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);
  const photos = [...data.photos].sort((a, b) => b.date.localeCompare(a.date));
  async function add() {
    const added = await addPhotos();
    if (!added?.length) return;
    update(d => { for (const a of added) d.photos.push({ id: uid(), date: a.date || todayStr(), file: a.file }); });
    toast(`Added ${added.length} photo${added.length === 1 ? '' : 's'}`);
  }
  const shown = photos.find(p => p.id === view);
  return (
    <div className="card" style={{ flex: '2 1 340px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2>Progress photos</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {photos.length > 1 && <button className="btn" onClick={() => setCompare(true)}>Compare</button>}
          <button className="btn" onClick={add}><Icon name="plus" size={14} />Add</button>
        </div>
      </div>
      {photos.length === 0 ? <div className="empty">Photos stay private on this device and aren't synced. Same spot, same lighting, every few weeks works best.</div> :
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(96px,1fr))', gap: 8 }}>
          {photos.slice(0, 12).map(p => <button key={p.id} onClick={() => setView(p.id)} style={{ border: 0, padding: 0, background: 'none', position: 'relative' }} aria-label={`Photo from ${fmtShort(p.date)}`}>
            <PhotoImg file={p.file} style={{ width: '100%', aspectRatio: '3 / 4', objectFit: 'cover', borderRadius: 10, display: 'block' }} />
            <span style={{ position: 'absolute', left: 6, bottom: 6, fontSize: 11, fontWeight: 600, color: '#fff', background: 'rgba(0,0,0,.55)', borderRadius: 6, padding: '1px 6px' }}>{fmtShort(p.date)}</span>
          </button>)}
        </div>}
      {shown && <Modal title={`Photo · ${fmtShort(shown.date)}`} onClose={() => setView(null)} width={720}>
        <PhotoImg file={shown.file} alt={`Progress photo from ${fmtShort(shown.date)}`} style={{ width: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: 12, background: 'var(--bg)' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-end' }}>
          <label className="field">Date<input type="date" className="input" value={shown.date} max={todayStr()} onChange={e => e.target.value && update(d => { const p = d.photos.find(x => x.id === shown.id); if (p) p.date = e.target.value; })} /></label>
          <button className="btn danger" onClick={() => { if (!confirm('Delete this photo? It will be removed from this computer.')) return; deletePhoto(shown.file); update(d => { d.photos = d.photos.filter(x => x.id !== shown.id); }); setView(null); }}><Icon name="trash" size={16} />Delete</button>
        </div>
      </Modal>}
      {compare && <CompareModal onClose={() => setCompare(false)} />}
    </div>
  );
}

function CompareModal({ onClose }: { onClose: () => void }) {
  const { data } = useStore();
  const photos = [...data.photos].sort((a, b) => a.date.localeCompare(b.date));
  const [a, setA] = useState(photos[0]?.id); const [b, setB] = useState(photos.at(-1)?.id);
  useEffect(() => {}, []);
  const pick = (id: string | undefined, set: (v: string) => void) => (
    <select className="input" value={id} onChange={e => set(e.target.value)}>{photos.map(p => <option key={p.id} value={p.id}>{fmtShort(p.date)}</option>)}</select>);
  const pa = photos.find(p => p.id === a), pb = photos.find(p => p.id === b);
  return (
    <Modal title="Compare photos" onClose={onClose} width={900}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {[[pa, a, setA], [pb, b, setB]].map(([p, id, set], i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pick(id as string, set as (v: string) => void)}
            {p && <PhotoImg file={(p as any).file} style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', borderRadius: 12, background: 'var(--bg)' }} />}
          </div>))}
      </div>
    </Modal>
  );
}
