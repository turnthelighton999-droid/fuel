import React, { useEffect, useRef, useState } from 'react';
import { addDays, LB, n1, num } from './utils';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const paths: Record<string, React.ReactNode> = {
  today: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  food: <path d="M7 3v8a3 3 0 0 0 3 3v7M10 3v6M4 3v6a3 3 0 0 0 3 3M17 3c-2 2-3 4-3 7h3v11" />,
  workout: <path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12" />,
  progress: <path d="M3 20h18M6 16l4-5 4 3 5-7" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>,
  plus: <path d="M12 5v14M5 12h14" />, minus: <path d="M5 12h14" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  barcode: <path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M14 8v8M17 8v8" />,
  left: <path d="M15 6l-6 6 6 6" />, right: <path d="M9 6l6 6-6 6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />, check: <path d="M5 12l5 5L20 7" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  timer: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />, upload: <path d="M12 20V9M7 14l5-5 5 5M5 4h14" />,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  play: <path d="M7 5l12 7-12 7z" />, flame: <path d="M12 3c3 4 5 6.5 5 10a5 5 0 0 1-10 0c0-3.5 2-6 5-10z" />,
  scale: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M8 9a5 5 0 0 1 8 0l-3 3" /></>,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>
};
export function Icon({ name, size = 18, sw = 2 }: { name: keyof typeof paths | string; size?: number; sw?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...P} strokeWidth={sw}>{paths[name]}</svg>;
}

export function Ring({ value, goal, size = 148, color = 'var(--green)', label, sub }: { value: number; goal: number; size?: number; color?: string; label: string; sub: string }) {
  const r = 70, c = 2 * Math.PI * r, frac = goal > 0 ? Math.min(value / goal, 1) : 0;
  const over = value > goal;
  return (
    <svg role="img" aria-label={`${Math.round(value)} of ${Math.round(goal)}`} width={size} height={size} viewBox="0 0 160 160" style={{ flex: 'none' }}>
      <circle cx="80" cy="80" r={r} fill="none" stroke="var(--track)" strokeWidth="14" />
      {frac > 0 && <circle cx="80" cy="80" r={r} fill="none" stroke={over ? 'var(--orange)' : color} strokeWidth="14" strokeLinecap="round"
        strokeDasharray={`${frac * c} ${c}`} transform="rotate(-90 80 80)" style={{ transition: 'stroke-dasharray .5s' }} />}
      <text x="80" y="80" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="30" fontWeight="600" fill="var(--ink)">{label}</text>
      <text x="80" y="102" textAnchor="middle" fontSize="12" fill="var(--ink3)">{sub}</text>
    </svg>
  );
}

export function MacroBar({ name, value, goal, color }: { name: string; value: number; goal: number; color: string }) {
  const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontWeight: 500 }}>{name}</span><span style={{ color: 'var(--ink2)' }}>{Math.round(value)} / {goal} g</span></div>
      <div className="bar" role="progressbar" aria-label={name} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: pct + '%', background: color }} /></div>
    </div>
  );
}

export interface BarDatum { label: string; value: number; highlight?: boolean; title?: string }
export function Bars({ data, goal, height = 180, goalLabel }: { data: BarDatum[]; goal?: number; height?: number; goalLabel?: string }) {
  const max = Math.max(goal ?? 0, ...data.map(d => d.value), 1) * 1.08;
  const gy = goal ? height - (goal / max) * height : 0;
  return (
    <div>
      <div style={{ position: 'relative', height, display: 'flex', alignItems: 'flex-end', gap: data.length > 14 ? 3 : 10, borderBottom: '1px solid var(--line)' }}>
        {goal ? <><div style={{ position: 'absolute', left: 0, right: 0, top: gy, borderTop: '1px dashed var(--ink3)', opacity: .5 }} />
          <div style={{ position: 'absolute', right: 0, top: gy - 18, fontSize: 11, color: 'var(--ink3)', background: 'var(--card)', paddingLeft: 4 }}>{goalLabel}</div></> : null}
        {data.map((d, i) => (
          <div key={i} title={d.title} style={{ flex: 1, height: Math.max(d.value > 0 ? 3 : 0, (d.value / max) * height), borderRadius: '5px 5px 2px 2px',
            background: d.highlight ? 'var(--green)' : goal && d.value > goal ? 'var(--orange)' : 'var(--barMuted)', transition: 'height .4s' }} />
        ))}
      </div>
      {data.length > 14
        ? <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink3)', marginTop: 6 }}>{data.filter(d => d.label).map((d, i) => <span key={i}>{d.label}</span>)}</div>
        : <div style={{ display: 'flex', gap: 10, fontSize: 11, color: 'var(--ink3)', marginTop: 6 }}>
            {data.map((d, i) => <div key={i} style={{ flex: 1, textAlign: 'center', overflow: 'hidden' }}>{d.label}</div>)}
          </div>}
    </div>
  );
}

export function LineChart({ points, height = 160, color = 'var(--blue)', unit = '', ariaLabel }: { points: { x: string; y: number }[]; height?: number; color?: string; unit?: string; ariaLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  const H = height, pad = 12;
  if (points.length === 0) return <div className="empty">No data yet</div>;
  const ys = points.map(p => p.y); let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const span = hi - lo; lo -= span * .1; hi += span * .1;
  const px = (i: number) => points.length === 1 ? W / 2 : pad + (i / (points.length - 1)) * (W - pad * 2);
  const py = (y: number) => 14 + (1 - (y - lo) / (hi - lo)) * (H - 34);
  const d = points.map((p, i) => `${px(i)},${py(p.y)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <div ref={box} style={{ width: '100%', minWidth: 0, overflow: 'hidden' }}>
    <svg role="img" aria-label={ariaLabel} width={W} height={H - 14} viewBox={`0 0 ${W} ${H - 14}`} style={{ display: 'block' }}>
      {[0, .5, 1].map(t => <line key={t} x1="0" x2={W} y1={14 + t * (H - 34)} y2={14 + t * (H - 34)} stroke="var(--line2)" strokeDasharray={t === 1 ? undefined : '3 4'} />)}
      <polyline fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={d} />
      {points.map((p, i) => <circle key={i} cx={px(i)} cy={py(p.y)} r={points.length > 40 ? 0 : 3.5} fill={color}><title>{`${p.x}: ${p.y}${unit}`}</title></circle>)}
      <circle cx={px(points.length - 1)} cy={py(last.y)} r="5" fill={color} />
    </svg>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--ink3)', marginTop: 4 }}><span>{points[0].x}</span><span>{last.y}{unit} · {last.x}</span></div>
    </div>
  );
}

const modalStack: number[] = [];
let modalSeq = 0;
export function Modal({ title, onClose, children, width }: { title: string; onClose: () => void; children: React.ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const me = ++modalSeq; modalStack.push(me);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && modalStack[modalStack.length - 1] === me) { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    setTimeout(() => { if (!ref.current?.contains(document.activeElement)) ref.current?.querySelector<HTMLElement>('input,select,button:not(.icon-btn)')?.focus(); }, 30);
    return () => { window.removeEventListener('keydown', onKey, true); modalStack.splice(modalStack.indexOf(me), 1); prev?.focus?.(); };
  }, []);
  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref} style={width ? { width: `min(${width}px,100%)` } : undefined}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: 19 }}>{title}</h2>
          <button className="icon-btn plain" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function DateNav({ date, setDate, today }: { date: string; setDate: (d: string) => void; today: string }) {
  const shift = (n: number) => setDate(addDays(date, n));
  return (
    <div className="datenav">
      <button className="icon-btn" aria-label="Previous day" onClick={() => shift(-1)}><Icon name="left" /></button>
      <button className="btn" onClick={() => setDate(today)} disabled={date === today}>Today</button>
      <button className="icon-btn" aria-label="Next day" onClick={() => shift(1)} disabled={date >= today}><Icon name="right" /></button>
    </div>
  );
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="page"><div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
        <h2>Something went wrong on this screen</h2>
        <div className="muted">Your data is safe — it's saved separately. Try again, or switch to another screen.</div>
        <code style={{ fontSize: 12, color: 'var(--ink3)' }}>{this.state.err.message}</code>
        <button className="btn primary" onClick={() => this.setState({ err: null })}>Try again</button>
      </div></div>
    );
  }
}

/** Body-weight input in kg, stone + lb, or lb. Calls onChange with kg (or NaN when empty). */
export function WeightField({ unit, kg, onChange, label = 'Weight', autoFocus }: { unit: 'kg' | 'st' | 'lb'; kg: number; onChange: (kg: number) => void; label?: string; autoFocus?: boolean }) {
  const toParts = (k: number) => { if (!isFinite(k) || k <= 0) return ['', '']; const lb = k / LB; return [String(Math.floor(lb / 14)), n1(lb - Math.floor(lb / 14) * 14)]; };
  const [a, setA] = useState(() => !isFinite(kg) || kg <= 0 ? '' : unit === 'kg' ? n1(kg) : unit === 'lb' ? n1(kg / LB) : toParts(kg)[0]);
  const [b, setB] = useState(() => unit === 'st' ? toParts(kg)[1] : '');
  const emit = (x: string, y: string) => {
    if (!x.trim() && !y.trim()) return onChange(NaN);
    onChange(unit === 'kg' ? num(x) : unit === 'lb' ? num(x) * LB : (num(x) * 14 + num(y)) * LB);
  };
  if (unit === 'st') return (
    <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 500, color: 'var(--ink3)' }}>{label}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input className="input" inputMode="numeric" aria-label={`${label} stone`} value={a} autoFocus={autoFocus} onChange={e => { setA(e.target.value); emit(e.target.value, b); }} style={{ width: 70 }} /><span>st</span>
        <input className="input" inputMode="decimal" aria-label={`${label} pounds`} value={b} onChange={e => { setB(e.target.value); emit(a, e.target.value); }} style={{ width: 70 }} /><span>lb</span>
      </div>
    </div>);
  return (
    <label className="field">{label} ({unit})
      <input className="input" inputMode="decimal" value={a} autoFocus={autoFocus} onChange={e => { setA(e.target.value); emit(e.target.value, ''); }} /></label>);
}

/** Several series over the same x positions: lines and/or dots. Values may be missing. */
export function MultiChart({ labels, series, height = 180, ariaLabel, fmt = (v: number) => String(Math.round(v * 10) / 10) }:
  { labels: string[]; series: { values: (number | undefined)[]; color: string; mode: 'line' | 'dots'; name: string }[]; height?: number; ariaLabel: string; fmt?: (v: number) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  const all = series.flatMap(s => s.values.filter((v): v is number => v != null && isFinite(v)));
  if (!all.length) return <div className="empty">No data yet</div>;
  let lo = Math.min(...all), hi = Math.max(...all); if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
  const span = hi - lo; lo -= span * .12; hi += span * .12;
  const H = height, padX = 10, top = 10, bot = 10;
  const n = labels.length;
  const px = (i: number) => n <= 1 ? W / 2 : padX + (i / (n - 1)) * (W - padX * 2);
  const py = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bot);
  return (
    <div ref={box} style={{ width: '100%', minWidth: 0, overflow: 'hidden' }}>
      <svg role="img" aria-label={ariaLabel} width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
        {[0, .5, 1].map(t => <line key={t} x1="0" x2={W} y1={top + t * (H - top - bot)} y2={top + t * (H - top - bot)} stroke="var(--line2)" strokeDasharray={t === 1 ? undefined : '3 4'} />)}
        {[hi - span * .12, lo + span * .12].map((v, i) => <text key={i} x={W - 2} y={py(v) - 4} textAnchor="end" fontSize="11" fill="var(--ink3)">{fmt(v)}</text>)}
        {series.map((s, si) => s.mode === 'line'
          ? <polyline key={si} fill="none" stroke={s.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
              points={s.values.map((v, i) => v != null ? `${px(i)},${py(v)}` : '').filter(Boolean).join(' ')} />
          : <g key={si}>{s.values.map((v, i) => v != null ? <circle key={i} cx={px(i)} cy={py(v)} r={n > 120 ? 2 : 3.5} fill={s.color} opacity=".55"><title>{`${labels[i]}: ${fmt(v)}`}</title></circle> : null)}</g>)}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--ink3)', marginTop: 4, gap: 12 }}>
        <span>{labels[0]}</span>
        <span style={{ display: 'flex', gap: 12 }}>{series.map(s => <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: s.mode === 'line' ? 3 : 8, borderRadius: 4, background: s.color, opacity: s.mode === 'dots' ? .6 : 1 }} />{s.name}</span>)}</span>
        <span>{labels[n - 1]}</span>
      </div>
    </div>
  );
}
