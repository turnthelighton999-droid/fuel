import { useStore, dayTotals, burnedOn } from '../store';
import { Ring, MacroBar, Bars, DateNav, Icon } from '../components';
import { MEALS, MEAL_LABEL } from '../types';
import { addDays, fmtDow, fmtLong, greeting, n0, n1, todayStr, weekStart, fmtShort, fmtWeight, parseDate } from '../utils';
import { trendSeries } from '../insights';
import type { Screen } from '../App';

export default function Today({ go }: { go: (s: Screen, opts?: { meal?: string }) => void }) {
  const { data, date, setDate, update } = useStore();
  const s = data.settings;
  const today = todayStr();
  const t = dayTotals(data.entries, date);
  const burned = burnedOn(data.workouts, date);
  const budget = s.calorieGoal + (s.addExerciseCalories ? burned : 0);
  const left = budget - t.kcal;

  const ws = weekStart(date);
  const weekWorkouts = data.workouts.filter(w => w.date >= ws && w.date <= addDays(ws, 6));
  const weekBurn = weekWorkouts.reduce((a, w) => a + w.kcal, 0);

  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const week = days.map(d => ({ label: fmtDow(d), value: dayTotals(data.entries, d).kcal, highlight: d === date, title: `${fmtShort(d)}: ${n0(dayTotals(data.entries, d).kcal)} kcal` }));
  const logged = week.filter(w => w.value > 0);
  const avg = logged.length ? logged.reduce((a, w) => a + w.value, 0) / logged.length : 0;

  const tr = trendSeries(data, addDays(today, -7), today);
  const lastW = tr.at(-1) ? { kg: tr.at(-1)!.trend } : null;
  const delta = tr.length > 1 ? tr.at(-1)!.trend - tr[0].trend : null;
  // Fibre / sugar / salt only count foods whose label lists them.
  const dayEntries = data.entries.filter(e => e.date === date);
  const extra = { fibre: 0, sugar: 0, salt: 0, known: 0 };
  for (const e of dayEntries) { if (e.fibre != null || e.sugar != null || e.salt != null) extra.known++; extra.fibre += e.fibre ?? 0; extra.sugar += e.sugar ?? 0; extra.salt += e.salt ?? 0; }
  const water = data.water[date] ?? 0;
  const addWater = (ml: number) => update(d => { d.water[date] = Math.max(0, (d.water[date] ?? 0) + ml); });
  // Weekly plan: the next planned routine from today.
  const dow = (parseDate(today).getDay() + 6) % 7;
  const nextPlan = (() => { for (let i = 0; i < 7; i++) { const id = s.plan[(dow + i) % 7]; const t = id && data.templates.find(x => x.id === id); if (t) return { name: t.name, when: i === 0 ? 'today' : i === 1 ? 'tomorrow' : fmtDow(addDays(today, i)) }; } return null; })();

  const streak = (() => { let n = 0, d = today; if (!data.entries.some(e => e.date === d)) d = addDays(d, -1); while (data.entries.some(e => e.date === d)) { n++; d = addDays(d, -1); } return n; })();
  const headline = date !== today ? fmtLong(date) : t.kcal === 0 ? `${greeting()}. Let's log your first meal.` : left >= 0 ? `${greeting()}. ${n0(left)} kcal to go.` : `${greeting()}. ${n0(-left)} kcal over today.`;

  return (
    <div className="page">
      <header className="head">
        <div>
          <div className="lbl">{date === today ? fmtLong(date) : 'Looking back'}</div>
          <h1>{headline}</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <DateNav date={date} setDate={setDate} today={today} />
          <button className="btn" onClick={() => go('workouts')}>Log workout</button>
          <button className="btn primary" onClick={() => go('food')}><Icon name="plus" size={16} sw={2.4} />Log food <span className="hide-sm" style={{ fontWeight: 500, opacity: .6, fontSize: 12 }}>Ctrl K</span></button>
        </div>
      </header>

      <section className="grid3">
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          <Ring value={t.kcal} goal={budget} label={n0(Math.abs(left))} sub={left >= 0 ? 'kcal left' : 'kcal over'} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="lbl">Calories</div>
            <div><div className="num" style={{ fontSize: 26, lineHeight: 1.1 }}>{n0(t.kcal)}</div><div className="muted" style={{ fontSize: 13 }}>of {n0(budget)} kcal eaten</div></div>
            <div style={{ fontSize: 13, color: 'var(--ink2)' }}>
              {burned > 0 ? <>+{n0(burned)} burned in workouts<br />Net {n0(t.kcal - burned)} kcal</> : 'No workouts logged for this day'}
            </div>
          </div>
        </div>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="lbl">Macros</div>
          <MacroBar name="Protein" value={t.p} goal={s.proteinG} color="var(--green)" />
          <MacroBar name="Carbs" value={t.c} goal={s.carbsG} color="var(--orange)" />
          <MacroBar name="Fat" value={t.f} goal={s.fatG} color="var(--blue)" />
        </div>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="lbl">Activity this week</div>
          <div className="kpi">
            <div><div className="num" style={{ fontSize: 26 }}>{weekWorkouts.length} / {s.workoutsPerWeek}</div><div className="muted" style={{ fontSize: 13 }}>workouts</div></div>
            <div><div className="num" style={{ fontSize: 26 }}>{n0(weekBurn)}</div><div className="muted" style={{ fontSize: 13 }}>kcal burned</div></div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {Array.from({ length: Math.max(s.workoutsPerWeek, weekWorkouts.length) }, (_, i) => <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i < weekWorkouts.length ? 'var(--blue)' : 'var(--line)' }} />)}
          </div>
          <div style={{ fontSize: 13, color: 'var(--ink2)' }}>
            {data.active ? <button className="btn ghost" style={{ padding: 0, height: 'auto', color: 'var(--blueInk)' }} onClick={() => go('workouts')}>Workout in progress: {data.active.name} →</button>
              : nextPlan ? `Next: ${nextPlan.name} — ${nextPlan.when}` : streak > 0 ? `${streak}-day logging streak` : 'Log a meal today to start a streak'}
          </div>
        </div>
      </section>

      <section className="row">
        <div className="card" style={{ flex: '3 1 480px', padding: '8px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px 8px' }}>
            <h2>{date === today ? "Today's meals" : 'Meals'}</h2>
            <button className="btn ghost" style={{ color: 'var(--green)', height: 32 }} onClick={() => go('food')}>Open food log →</button>
          </div>
          <div className="list" style={{ borderTop: '1px solid var(--line2)' }}>
            {MEALS.map(m => {
              const es = data.entries.filter(e => e.date === date && e.meal === m);
              const kcal = es.reduce((a, e) => a + e.kcal, 0);
              return (
                <button key={m} className="li" style={{ padding: '14px 24px' }} onClick={() => go('food', { meal: m })}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '600 13px var(--display)', color: 'var(--greenInk)', flex: 'none' }}>{MEAL_LABEL[m][0]}</div>
                  <div className="grow">
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{MEAL_LABEL[m]}</div>
                    <div className="muted ellip" style={{ fontSize: 13 }}>{es.length ? es.map(e => e.name).join(' · ') : 'Not logged yet — click to add'}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}><div className="num" style={{ fontSize: 17 }}>{es.length ? n0(kcal) : '—'}</div><div className="muted" style={{ fontSize: 12 }}>kcal</div></div>
                </button>
              );
            })}
          </div>
        </div>
        <div className="col" style={{ flex: '2 1 320px', gap: 20 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div><div className="lbl">Water</div><div style={{ marginTop: 4 }}><span className="num" style={{ fontSize: 24 }}>{n1(water / 1000)}</span><span className="muted"> / {n1(s.waterGoalMl / 1000)} L</span></div></div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="icon-btn" aria-label="Remove 250 ml water" disabled={water <= 0} onClick={() => addWater(-250)}><Icon name="minus" size={16} /></button>
              <button className="btn" style={{ height: 36 }} onClick={() => addWater(250)}>+ Glass</button>
              <button className="btn" style={{ height: 36 }} onClick={() => addWater(500)}>+ Bottle</button>
            </div>
          </div>
          <div className="bar"><div style={{ width: `${Math.min(100, water / s.waterGoalMl * 100)}%`, background: 'var(--blue)' }} /></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 12, paddingTop: 4, borderTop: '1px solid var(--line2)' }}>
            {([['Fibre', extra.fibre, s.fibreG, 'g', true], ['Sugar', extra.sugar, s.sugarG, 'g', false], ['Salt', extra.salt, s.saltG, 'g', false]] as [string, number, number, string, boolean][]).map(([l, v, g, u, more]) => (
              <div key={l} title={more ? 'Aim to reach this' : 'Aim to stay under this'}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><span style={{ fontWeight: 600 }}>{l}</span><span className="muted">{n1(v)}/{g}{u}</span></div>
                <div className="bar" style={{ height: 6, marginTop: 4 }}><div style={{ width: `${Math.min(100, v / g * 100)}%`, background: more ? 'var(--green)' : v > g ? 'var(--red)' : 'var(--orange)' }} /></div>
              </div>))}
          </div>
          {dayEntries.length > 0 && extra.known < dayEntries.length && <div className="muted" style={{ fontSize: 11 }}>Fibre, sugar and salt count only foods that list them ({extra.known} of {dayEntries.length} today).</div>}
        </div>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2>Last 7 days</h2>
            <span className="muted" style={{ fontSize: 13 }}>{avg ? `avg ${n0(avg)} kcal` : 'No days logged yet'}</span>
          </div>
          <Bars data={week} goal={s.calorieGoal} goalLabel={`Goal ${n0(s.calorieGoal)}`} />
          <button className="li" style={{ padding: '12px 0 0', borderTop: '1px solid var(--line2)', justifyContent: 'space-between' }} onClick={() => go('progress')}>
            <span style={{ color: 'var(--ink2)' }}>Trend weight</span>
            {lastW ? <span style={{ fontWeight: 600 }}>{fmtWeight(lastW.kg, s.weightUnit)} {delta !== null && <span style={{ color: delta <= 0 ? 'var(--green)' : 'var(--orangeInk)', fontWeight: 500 }}>{fmtWeight(delta, s.weightUnit, true)} this week</span>}</span>
              : <span style={{ color: 'var(--green)', fontWeight: 500 }}>Log your weight →</span>}
          </button>
        </div>
        </div>
      </section>
    </div>
  );
}
