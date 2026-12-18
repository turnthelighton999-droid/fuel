import { useStore } from '../store';
import { Modal, Icon } from '../components';
import { adaptiveTdee, weekSummary } from '../insights';
import { macrosFor } from './Settings';
import { addDays, e1Show, fmtShort, fmtWeight, n0, todayStr } from '../utils';

export function suggestedTarget(tdee: number, delta: number) { return Math.max(1200, Math.round((tdee + delta) / 10) * 10); }

export default function WeeklyCheckIn({ ws, onClose }: { ws: string; onClose: () => void }) {
  const { data, update, toast, latestWeight } = useStore();
  const s = data.settings;
  const w = weekSummary(data, ws);
  const ad = adaptiveTdee(data, addDays(ws, 6));
  const target = ad.ok ? suggestedTarget(ad.tdee, s.goalDeltaKcal) : null;
  const tiles: [string, string, string?][] = [
    ['Average intake', w.loggedDays ? `${n0(w.avg)} kcal` : '—', w.loggedDays ? `${w.loggedDays} of 7 days logged` : 'No food logged'],
    ['Days on target', w.loggedDays ? `${w.onTarget} / ${w.loggedDays}` : '—', `within ${n0(s.calorieGoal * 0.8)}–${n0(s.calorieGoal * 1.05)} kcal`],
    ['Protein', w.loggedDays ? `${n0(w.avgProtein)} g` : '—', `daily average · goal ${s.proteinG} g`],
    ['Trend weight', w.trendChange != null ? fmtWeight(w.trendChange, s.weightUnit, true) : '—', w.trendEnd != null ? `now ${fmtWeight(w.trendEnd, s.weightUnit)}` : 'Log weigh-ins to see this'],
    ['Workouts', `${w.workouts} / ${s.workoutsPerWeek}`, w.burned ? `≈ ${n0(w.burned)} kcal burned` : undefined],
  ];
  return (
    <Modal title={`Weekly check-in · ${fmtShort(w.ws)} – ${fmtShort(w.we)}`} onClose={onClose} width={680}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
        {tiles.map(([l, v, sub]) => (
          <div key={l} style={{ padding: 14, borderRadius: 12, background: 'var(--bg)' }}>
            <div className="lbl">{l}</div><div className="num" style={{ fontSize: 24, marginTop: 4 }}>{v}</div>{sub && <div className="muted" style={{ fontSize: 12 }}>{sub}</div>}
          </div>))}
      </div>
      {w.prs.length > 0 && <div style={{ padding: 14, borderRadius: 12, background: 'var(--greenSoft)', color: 'var(--greenInk)' }}>
        <b>New personal bests:</b> {w.prs.map(p => `${p.name} (est. ${e1Show(p.bestE1rm, s.liftUnit)} ${s.liftUnit})`).join(', ')}</div>}
      <div style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontWeight: 600 }}>Your calorie target</div>
        {ad.ok ? <>
          <div style={{ fontSize: 14, color: 'var(--ink2)' }}>Based on the last 3 weeks of logging and weigh-ins, your real maintenance is about <b style={{ color: 'var(--ink)' }}>{n0(ad.tdee)} kcal/day</b>.
            {target !== s.calorieGoal ? <> For your goal, that suggests <b style={{ color: 'var(--ink)' }}>{n0(target!)} kcal</b> (you're on {n0(s.calorieGoal)}).</> : <> Your current target of {n0(s.calorieGoal)} kcal is spot on.</>}</div>
          {target !== s.calorieGoal && <div><button className="btn green" onClick={() => { update(d => { d.settings = { ...d.settings, calorieGoal: target!, ...macrosFor(target!, latestWeight) }; }); toast(`Target updated to ${n0(target!)} kcal`); }}>Use {n0(target!)} kcal</button></div>}
        </> : <div style={{ fontSize: 14, color: 'var(--ink2)' }}>Fuel will work out your real maintenance calories once it has 3 weeks of data: {ad.loggedDays}/{ad.needDays} fully logged days and {ad.weighIns}/{ad.needWeighIns} weigh-ins so far.</div>}
      </div>
      <button className="btn primary lg" onClick={onClose}><Icon name="check" size={16} />Done</button>
    </Modal>
  );
}
export const isCheckInDue = (lastWeek: string | undefined, currentWeekStart: string) => lastWeek !== currentWeekStart;
export { todayStr };
