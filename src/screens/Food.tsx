import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, dayTotals } from '../store';
import { BUILTIN_FOODS } from '../foods';
import { searchOnline, lookupBarcode } from '../off';
import { Icon, Modal, DateNav } from '../components';
import { MEALS, MEAL_LABEL, type Food, type Meal, type FoodEntry } from '../types';
import { addDays, fmtLong, fmtShort, n0, n1, num, todayStr, uid } from '../utils';
import type { RecipeItem } from '../types';

type Tab = 'all' | 'recent' | 'mine' | 'meals';
const defaultMeal = (): Meal => { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snacks' : 'dinner'; };

function score(name: string, q: string) {
  const n = name.toLowerCase(); if (!q) return 1;
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.every(w => n.includes(w))) return 0;
  return (n.startsWith(q) ? 3 : 0) + (n.includes(q) ? 2 : 0) + 1 / (1 + n.length / 40);
}

export default function FoodScreen({ initialMeal }: { initialMeal?: Meal }) {
  const { data, update, date, setDate, toast } = useStore();
  const [meal, setMeal] = useState<Meal>(initialMeal ?? defaultMeal());
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [sel, setSel] = useState<Food | null>(null);
  const [online, setOnline] = useState<Food[]>([]);
  const [onlineState, setOnlineState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [modal, setModal] = useState<null | 'barcode' | 'custom' | 'quick' | 'saveMeal' | 'recipe'>(null);
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  const [recipeFood, setRecipeFood] = useState<Food | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (initialMeal) setMeal(initialMeal); }, [initialMeal]);
  useEffect(() => { searchRef.current?.focus(); }, []);

  const query = q.trim().toLowerCase();
  const allLocal = useMemo(() => [...data.foods.filter(f => f.source !== 'online' || data.recentFoodIds.includes(f.id)), ...BUILTIN_FOODS], [data.foods, data.recentFoodIds]);
  const byId = (id: string) => data.foods.find(f => f.id === id) ?? BUILTIN_FOODS.find(f => f.id === id);

  useEffect(() => {
    if (tab !== 'all' || query.length < 3) { setOnline([]); setOnlineState('idle'); return; }
    let live = true; setOnlineState('loading');
    const t = setTimeout(async () => {
      try { const r = await searchOnline(query); if (live) { setOnline(r); setOnlineState('idle'); } }
      catch { if (live) { setOnline([]); setOnlineState('error'); } }
    }, 700);
    return () => { live = false; clearTimeout(t); };
  }, [query, tab]);

  const results: Food[] = useMemo(() => {
    let pool: Food[];
    if (tab === 'recent') pool = data.recentFoodIds.map(byId).filter(Boolean) as Food[];
    else if (tab === 'mine') pool = data.foods.filter(f => f.source === 'custom');
    else pool = allLocal;
    const recent = new Set(data.recentFoodIds.slice(0, 20));
    const scored = pool.map(f => ({ f, s: score(`${f.name} ${f.brand ?? ''}`, query) * (recent.has(f.id) ? 1.6 : 1) })).filter(x => x.s > 0);
    if (tab === 'all' && query) scored.sort((a, b) => b.s - a.s);
    const local = scored.map(x => x.f).slice(0, query ? 40 : 30);
    if (tab !== 'all') return local;
    const ids = new Set(local.map(f => f.id));
    return [...local, ...online.filter(f => !ids.has(f.id))];
  }, [tab, query, allLocal, online, data.recentFoodIds, data.foods]);

  const entries = data.entries.filter(e => e.date === date && e.meal === meal).sort((a, b) => a.createdAt - b.createdAt);
  const yday = addDays(date, -1);
  const ydayEntries = data.entries.filter(e => e.date === yday && e.meal === meal);
  function copyFrom(src: FoodEntry[]) {
    const now = Date.now();
    update(d => { src.forEach((e, i) => d.entries.push({ ...e, id: uid(), date, meal, createdAt: now + i })); });
    toast(`Copied ${src.length} item${src.length === 1 ? '' : 's'} from ${fmtShort(yday)}`);
  }
  const mealKcal = entries.reduce((a, e) => a + e.kcal, 0);
  const totals = dayTotals(data.entries, date);

  function addEntry(e: Omit<FoodEntry, 'id' | 'date' | 'meal' | 'createdAt'>, food?: Food) {
    update(d => {
      d.entries.push({ ...e, id: uid(), date, meal, createdAt: Date.now() });
      if (food) {
        if (food.source === 'online' && !d.foods.some(f => f.id === food.id)) d.foods.push(food);
        d.recentFoodIds = [food.id, ...d.recentFoodIds.filter(id => id !== food.id)].slice(0, 60);
      }
    });
    toast(`Added ${e.name} to ${MEAL_LABEL[meal].toLowerCase()}`);
  }
  function removeEntry(e: FoodEntry) {
    update(d => { d.entries = d.entries.filter(x => x.id !== e.id); });
    toast(`Removed ${e.name}`, () => update(d => { d.entries.push(e); }));
  }
  function quickAdd(f: Food) {
    const s = f.servings[0] ?? { label: '100 ' + (f.unit ?? 'g'), grams: 100 };
    addEntry(entryFor(f, s.grams, `1 × ${s.label}`), f);
  }
  function addSavedMeal(id: string) {
    const sm = data.savedMeals.find(m => m.id === id); if (!sm) return;
    update(d => { for (const it of sm.items) d.entries.push({ ...it, id: uid(), date, meal, createdAt: Date.now() }); });
    toast(`Added ${sm.name}`);
  }

  return (
    <div className="page">
      <header className="head">
        <div>
          <div className="lbl">Food log · {fmtLong(date)}</div>
          <h1>{MEAL_LABEL[meal]} <span className="muted" style={{ fontSize: 20, fontWeight: 500 }}>{n0(mealKcal)} kcal · day {n0(totals.kcal)} / {n0(data.settings.calorieGoal)}</span></h1>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <DateNav date={date} setDate={setDate} today={todayStr()} />
          <div className="seg" role="tablist" aria-label="Meal">
            {MEALS.map(m => <button key={m} role="tab" aria-selected={meal === m} className={meal === m ? 'on' : ''} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</button>)}
          </div>
        </div>
      </header>

      <section className="row">
        <div className="col" style={{ flex: '3 1 480px' }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <label className="search">
              <Icon name="search" />
              <input ref={searchRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Search foods, e.g. porridge, Tesco chicken, Huel"
                aria-label="Search foods" onKeyDown={e => { if (e.key === 'Enter' && results[0]) setSel(results[0]); if (e.key === 'Escape') setQ(''); }} />
              {onlineState === 'loading' && <div className="spin" aria-label="Searching online" />}
              {q && <button className="icon-btn plain" aria-label="Clear search" onClick={() => { setQ(''); searchRef.current?.focus(); }}><Icon name="x" size={16} /></button>}
            </label>
            <button className="icon-btn" style={{ width: 52, height: 52, borderRadius: 12 }} aria-label="Look up a barcode" title="Look up a barcode" onClick={() => setModal('barcode')}><Icon name="barcode" size={20} /></button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div className="chips">
              {([['all', 'All foods'], ['recent', 'Recent'], ['mine', 'My foods'], ['meals', 'Saved meals']] as [Tab, string][]).map(([k, l]) =>
                <button key={k} className={'chip' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" style={{ height: 34 }} onClick={() => setModal('quick')}>Quick calories</button>
              <button className="btn" style={{ height: 34 }} onClick={() => setModal('custom')}><Icon name="plus" size={14} />New food</button>
              <button className="btn" style={{ height: 34 }} onClick={() => { setRecipeFood(null); setModal('recipe'); }}><Icon name="plus" size={14} />New recipe</button>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {tab === 'meals' ? (
              data.savedMeals.length === 0 ? <div className="empty">No saved meals yet. Log a meal, then use “Save as meal” to reuse it in one click.</div> :
              <div className="list">{data.savedMeals.map(sm => (
                <div key={sm.id} className="li">
                  <div className="grow"><div style={{ fontWeight: 600 }}>{sm.name}</div><div className="muted ellip" style={{ fontSize: 13 }}>{sm.items.map(i => i.name).join(' · ')}</div></div>
                  <div className="num" style={{ fontSize: 16 }}>{n0(sm.items.reduce((a, i) => a + i.kcal, 0))}</div>
                  <button className="icon-btn" aria-label={`Add ${sm.name}`} onClick={() => addSavedMeal(sm.id)}><Icon name="plus" size={16} sw={2.4} /></button>
                  <button className="icon-btn plain" aria-label={`Delete ${sm.name}`} onClick={() => update(d => { d.savedMeals = d.savedMeals.filter(m => m.id !== sm.id); })}><Icon name="trash" size={16} /></button>
                </div>))}</div>
            ) : results.length === 0 ? (
              <div className="empty">{tab === 'recent' ? 'Foods you log will show up here.' : tab === 'mine' ? 'Foods you create will show up here.' :
                onlineState === 'loading' ? 'Searching online…' : onlineState === 'error' ? 'No matches here, and the online database could not be reached. Check your connection, or create the food yourself.' : 'No matches. Try another word, or create the food yourself.'}</div>
            ) : (
              <div className="list scroll-list" style={{ maxHeight: 520, overflow: 'auto' }}>
                {results.map(f => {
                  const s = f.servings[0]; const k = s ? f.per100.kcal * s.grams / 100 : f.per100.kcal;
                  return (
                    <div key={f.id} className={'li' + (sel?.id === f.id ? ' sel' : '')} style={{ cursor: 'pointer' }} onClick={() => setSel(f)}>
                      <div className="grow">
                        <div style={{ fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center' }}><span className="ellip">{f.name}</span>
                          {f.source === 'online' && <span className="badge" title="From Open Food Facts"><Icon name="globe" size={11} />online</span>}
                          {f.source === 'custom' && <span className="badge">{f.recipe ? 'recipe' : 'mine'}</span>}</div>
                        <div className="muted ellip" style={{ fontSize: 13 }}>{[f.brand, s ? s.label : `100 ${f.unit ?? 'g'}`].filter(Boolean).join(' · ')}</div>
                      </div>
                      <div className="hide-sm" style={{ fontSize: 12, color: 'var(--ink2)', whiteSpace: 'nowrap' }}>P {n0(f.per100.p * (s?.grams ?? 100) / 100)} · C {n0(f.per100.c * (s?.grams ?? 100) / 100)} · F {n0(f.per100.f * (s?.grams ?? 100) / 100)}</div>
                      <div className="num" style={{ fontSize: 16, width: 56, textAlign: 'right' }}>{n0(k)}</div>
                      <button className="icon-btn" aria-label={`Quick add ${f.name}`} title="Add one serving" onClick={e => { e.stopPropagation(); quickAdd(f); }}><Icon name="plus" size={16} sw={2.4} /></button>
                    </div>
                  );
                })}
                {tab === 'all' && query.length > 0 && query.length < 3 && <div className="empty" style={{ fontSize: 13 }}>Type 3+ letters to also search the online database of packaged foods.</div>}
              </div>
            )}
          </div>
        </div>

        <div className="col" style={{ flex: '2 1 340px', gap: 20 }}>
          {sel ? <FoodDetail key={sel.id + (sel.per100.kcal)} food={sel} meal={meal} dayKcal={totals.kcal} dayP={totals.p} onAdd={(e) => { addEntry(e, sel); setSel(null); searchRef.current?.focus(); }} onClose={() => setSel(null)}
              onEditRecipe={sel.recipe ? () => { setRecipeFood(sel); setModal('recipe'); } : undefined}
              onDelete={sel.source === 'custom' ? () => { const f = sel; update(d => { d.foods = d.foods.filter(x => x.id !== f.id); d.recentFoodIds = d.recentFoodIds.filter(x => x !== f.id); }); setSel(null); toast(`Deleted ${f.name}`, () => update(d => { d.foods.push(f); })); } : undefined} />
            : <div className="card muted" style={{ textAlign: 'center', padding: 28 }}>Pick a food to set the amount, or press <b>+</b> to add one serving straight away.</div>}

          <div className="card" style={{ padding: '8px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px' }}>
              <h2>Logged for {MEAL_LABEL[meal].toLowerCase()}</h2>
              <div style={{ display: 'flex', gap: 4 }}>
                {ydayEntries.length > 0 && <button className="btn ghost" style={{ height: 30, fontSize: 13 }} title={ydayEntries.map(e => e.name).join(', ')} onClick={() => copyFrom(ydayEntries)}><Icon name="copy" size={14} />Copy yesterday's</button>}
                {entries.length > 1 && <button className="btn ghost" style={{ height: 30, fontSize: 13 }} onClick={() => setModal('saveMeal')}><Icon name="star" size={14} />Save as meal</button>}
              </div>
            </div>
            {entries.length === 0 ? <div className="empty" style={{ paddingTop: 8 }}>Nothing yet.</div> : (
              <div className="list" style={{ borderTop: '1px solid var(--line2)' }}>
                {entries.map(e => (
                  <div key={e.id} className="li" style={{ padding: '10px 20px', cursor: 'pointer' }} title="Click to edit" onClick={() => setEditing(e)}>
                    <div className="grow"><div className="ellip" style={{ fontWeight: 500 }}>{e.name}</div><div className="muted" style={{ fontSize: 12 }}>{e.amountLabel} · P {n0(e.p)} C {n0(e.c)} F {n0(e.f)}</div></div>
                    <div className="num">{n0(e.kcal)}</div>
                    <button className="icon-btn plain" aria-label={`Remove ${e.name}`} onClick={ev => { ev.stopPropagation(); removeEntry(e); }}><Icon name="trash" size={16} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {editing && <EntryEditor entry={editing} onClose={() => setEditing(null)} />}
      {modal === 'recipe' && <RecipeModal initial={recipeFood} onClose={() => setModal(null)} onSave={f => {
        update(d => { const i = d.foods.findIndex(x => x.id === f.id); if (i >= 0) d.foods[i] = f; else d.foods.push(f); });
        setModal(null); setTab('mine'); setSel(f); toast(`Saved recipe “${f.name}”`);
      }} />}
      {modal === 'barcode' && <BarcodeModal onClose={() => setModal(null)} onFound={f => { setModal(null); setSel(f); }} />}
      {modal === 'custom' && <CustomFoodModal initialName={q} onClose={() => setModal(null)} onSave={f => { update(d => { d.foods.push(f); }); setModal(null); setTab('mine'); setSel(f); toast(`Created ${f.name}`); }} />}
      {modal === 'quick' && <QuickModal onClose={() => setModal(null)} onSave={e => { addEntry(e); setModal(null); }} />}
      {modal === 'saveMeal' && <SaveMealModal onClose={() => setModal(null)} onSave={name => {
        update(d => { d.savedMeals.push({ id: uid(), name, items: entries.map(({ id, date, meal, createdAt, ...rest }) => rest) }); });
        setModal(null); toast(`Saved “${name}”`);
      }} />}
    </div>
  );
}

function entryFor(f: Food, grams: number, label: string): Omit<FoodEntry, 'id' | 'date' | 'meal' | 'createdAt'> {
  const k = grams / 100;
  const n = f.per100;
  return { foodId: f.id, name: f.name, brand: f.brand, grams, amountLabel: label, kcal: n.kcal * k, p: n.p * k, c: n.c * k, f: n.f * k,
    ...(n.fibre != null ? { fibre: n.fibre * k } : {}), ...(n.sugar != null ? { sugar: n.sugar * k } : {}), ...(n.salt != null ? { salt: n.salt * k } : {}) };
}

function FoodDetail({ food, meal, dayKcal, dayP, onAdd, onClose, onEditRecipe, onDelete }: { food: Food; meal: Meal; dayKcal: number; dayP: number; onAdd: (e: ReturnType<typeof entryFor>) => void; onClose: () => void; onEditRecipe?: () => void; onDelete?: () => void }) {
  const { data } = useStore();
  const unit = food.unit ?? 'g';
  const options = [...food.servings, { label: `${unit === 'ml' ? 'ml' : 'grams'}`, grams: 1 }];
  const [si, setSi] = useState(0);
  const [amt, setAmt] = useState(food.servings.length ? '1' : '100');
  const opt = options[si];
  const grams = num(amt) * opt.grams;
  const k = grams / 100;
  const n = food.per100;
  const label = opt.grams === 1 ? `${n1(num(amt))} ${unit}` : `${n1(num(amt))} × ${opt.label}`;
  const leftAfter = data.settings.calorieGoal - dayKcal - n.kcal * k;
  const valid = grams > 0 && grams < 10000;
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div className="lbl">Selected</div>
          <h2 style={{ fontSize: 20, margin: '6px 0 2px' }}>{food.name}</h2>
          <div className="muted" style={{ fontSize: 13 }}>{food.brand ? food.brand + ' · ' : ''}{food.source === 'online' ? 'Open Food Facts' : food.recipe ? `Your recipe · ${food.recipe.items.length} ingredients` : food.source === 'custom' ? 'Your food' : 'Typical values'} · {n0(n.kcal)} kcal per 100 {unit}</div>
        </div>
        <button className="icon-btn plain" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
      </div>
      {food.kcalEstimated && <div style={{ fontSize: 13, padding: '10px 12px', borderRadius: 10, background: 'var(--soft)', color: 'var(--orangeInk)' }}>
        This product's calorie figure in the online database looked wrong, so Fuel worked it out from its protein, carbs and fat. Check the packet if you can.</div>}
      <form style={{ display: 'flex', flexDirection: 'column', gap: 16 }} onSubmit={e => { e.preventDefault(); if (valid) onAdd(entryFor(food, grams, label)); }}>
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="field" style={{ flex: 1 }}>Amount<input className="input" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} autoFocus onFocus={e => e.target.select()} /></label>
          <label className="field" style={{ flex: 2 }}>Unit<select className="input" value={si} onChange={e => { const i = Number(e.target.value); setSi(i); if (options[i].grams === 1) setAmt(String(Math.round(grams || 100))); else if (opt.grams === 1) setAmt('1'); }}>
            {options.map((o, i) => <option key={i} value={i}>{o.grams === 1 ? o.label : `${o.label} (${o.grams} ${unit})`}</option>)}</select></label>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: 16, borderRadius: 12, background: 'var(--bg)' }}>
          <div><div className="num" style={{ fontSize: 32 }}>{n0(n.kcal * k)}</div><div className="muted" style={{ fontSize: 12 }}>kcal</div></div>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8, textAlign: 'center' }}>
            <div><div style={{ fontWeight: 600 }}>{n1(n.p * k)} g</div><div style={{ fontSize: 12, color: 'var(--green)', fontWeight: 500 }}>Protein</div></div>
            <div><div style={{ fontWeight: 600 }}>{n1(n.c * k)} g</div><div style={{ fontSize: 12, color: 'var(--orangeInk)', fontWeight: 500 }}>Carbs</div></div>
            <div><div style={{ fontWeight: 600 }}>{n1(n.f * k)} g</div><div style={{ fontSize: 12, color: 'var(--blue)', fontWeight: 500 }}>Fat</div></div>
          </div>
        </div>
        <div style={{ fontSize: 13, color: 'var(--ink2)' }}>After adding: <b style={{ color: 'var(--ink)' }}>{leftAfter >= 0 ? `${n0(leftAfter)} kcal left` : `${n0(-leftAfter)} kcal over`}</b> · protein {n0(((dayP + n.p * k) / data.settings.proteinG) * 100)}% of goal</div>
        {(n.sugar || n.satFat || n.fibre || n.salt) ? (
          <table className="tbl"><tbody>
            {n.satFat ? <tr><td>Saturated fat</td><td style={{ textAlign: 'right' }}>{n1(n.satFat * k)} g</td></tr> : null}
            {n.sugar ? <tr><td>Sugars</td><td style={{ textAlign: 'right' }}>{n1(n.sugar * k)} g</td></tr> : null}
            {n.fibre ? <tr><td>Fibre</td><td style={{ textAlign: 'right' }}>{n1(n.fibre * k)} g</td></tr> : null}
            {n.salt ? <tr><td>Salt</td><td style={{ textAlign: 'right' }}>{n1(n.salt * k)} g</td></tr> : null}
          </tbody></table>) : null}
        <button type="submit" className="btn green lg" disabled={!valid}>Add to {MEAL_LABEL[meal].toLowerCase()}</button>
      </form>
      {(onEditRecipe || onDelete) && <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        {onEditRecipe && <button className="btn ghost" style={{ height: 32 }} onClick={onEditRecipe}><Icon name="edit" size={14} />Edit recipe</button>}
        {onDelete && <button className="btn ghost danger" style={{ height: 32 }} onClick={onDelete}><Icon name="trash" size={14} />Delete {food.recipe ? 'recipe' : 'food'}</button>}
      </div>}
    </div>
  );
}

function BarcodeModal({ onClose, onFound }: { onClose: () => void; onFound: (f: Food) => void }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'reading' | 'noread' | 'badfile' | 'loading' | 'none' | 'error'>('idle');
  const [preview, setPreview] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function lookup(c: string) {
    setState('loading');
    try { const f = await lookupBarcode(c); if (f) onFound(f); else setState('none'); } catch { setState('error'); }
  }
  async function fromImage(file: File | Blob | null | undefined) {
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) { setState('badfile'); return; }
    setPreview(old => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(file); });
    setState('reading'); setCode('');
    try {
      const { readBarcodeFromImage } = await import('../barcode');
      const found = await readBarcodeFromImage(file);
      if (!found) { setState('noread'); return; }
      setCode(found);
      await lookup(found);
    } catch { setState('badfile'); }
  }
  // Ctrl+V a screenshot or copied photo straight into the box.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find(i => i.type.startsWith('image/'));
      if (item) { e.preventDefault(); fromImage(item.getAsFile()); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const busy = state === 'reading' || state === 'loading';
  return (
    <Modal title="Look up a barcode" onClose={onClose}>
      <div
        onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); fromImage(e.dataTransfer.files[0]); }}
        style={{ border: `2px dashed ${drag ? 'var(--green)' : 'var(--line)'}`, background: drag ? 'var(--greenSoft)' : 'var(--bg)', borderRadius: 14, padding: 20,
          display: 'flex', alignItems: 'center', gap: 16, minHeight: 120 }}>
        {preview ? <img src={preview} alt="Your barcode photo" style={{ width: 120, height: 90, objectFit: 'cover', borderRadius: 8, flex: 'none' }} />
          : <div style={{ width: 56, height: 56, borderRadius: 12, background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', color: 'var(--ink2)' }}><Icon name="barcode" size={26} /></div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{state === 'reading' ? 'Reading the barcode…' : state === 'loading' ? `Found ${code} — looking it up…` : 'Use a photo of the barcode'}</div>
          <div className="muted" style={{ fontSize: 13 }}>Choose a photo, drag one here, or paste a screenshot with Ctrl+V.</div>
          <div><button className="btn primary" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="upload" size={16} />Choose photo</button></div>
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" hidden onChange={e => { fromImage(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {state === 'noread' && <div style={{ color: 'var(--orangeInk)', fontSize: 14 }}>Couldn't find a barcode in that photo. Try a closer, sharper shot with the whole barcode in frame and no glare — or type the number below.</div>}
      {state === 'badfile' && <div style={{ color: 'var(--red)', fontSize: 14 }}>Fuel couldn't open that file. Use a JPG or PNG photo (iPhone HEIC photos need converting first — or just take a screenshot of them).</div>}

      <div className="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ flex: 1, height: 1, background: 'var(--line)' }} />or type the number<span style={{ flex: 1, height: 1, background: 'var(--line)' }} /></div>
      <form onSubmit={e => { e.preventDefault(); lookup(code); }} style={{ display: 'flex', gap: 10 }}>
        <input className="input" inputMode="numeric" value={code} onChange={e => setCode(e.target.value)} placeholder="e.g. 5000159484695" aria-label="Barcode number" />
        <button className="btn primary" disabled={code.replace(/\D/g, '').length < 8 || busy}>{state === 'loading' ? 'Looking…' : 'Look up'}</button>
      </form>
      {state === 'none' && <div style={{ color: 'var(--orangeInk)' }}>Barcode {code} isn't in the online database yet. You can create the food yourself with “New food”.</div>}
      {state === 'error' && <div style={{ color: 'var(--red)' }}>Couldn't reach the online database. Check your internet connection.</div>}
    </Modal>
  );
}

function CustomFoodModal({ initialName, onClose, onSave }: { initialName: string; onClose: () => void; onSave: (f: Food) => void }) {
  const [v, setV] = useState({ name: initialName, brand: '', basis: '100', kcal: '', p: '', c: '', f: '', serving: '', unit: 'g' as 'g' | 'ml' });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const basis = num(v.basis) || 100;
  const ok = v.name.trim() && num(v.kcal) >= 0 && v.kcal !== '';
  function save() {
    const m = 100 / basis;
    const servings = num(v.serving) > 0 ? [{ label: `1 serving`, grams: num(v.serving) }] : basis !== 100 ? [{ label: '1 serving', grams: basis }] : [];
    onSave({ id: 'c-' + uid(), name: v.name.trim(), brand: v.brand.trim() || undefined, source: 'custom', unit: v.unit, servings,
      per100: { kcal: num(v.kcal) * m, p: num(v.p) * m, c: num(v.c) * m, f: num(v.f) * m } });
  }
  return (
    <Modal title="New food" onClose={onClose}>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={e => { e.preventDefault(); if (ok) save(); }}>
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="field" style={{ flex: 2 }}>Name<input className="input" value={v.name} onChange={set('name')} required /></label>
          <label className="field" style={{ flex: 1 }}>Brand (optional)<input className="input" value={v.brand} onChange={set('brand')} /></label>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: 1 }}>Nutrition is per<input className="input" inputMode="decimal" value={v.basis} onChange={set('basis')} /></label>
          <label className="field" style={{ width: 90 }}>Unit<select className="input" value={v.unit} onChange={set('unit')}><option value="g">g</option><option value="ml">ml</option></select></label>
          <label className="field" style={{ flex: 1 }}>Serving size (optional)<input className="input" inputMode="decimal" value={v.serving} onChange={set('serving')} placeholder={v.unit} /></label>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10 }}>
          <label className="field">Calories (kcal)<input className="input" inputMode="decimal" value={v.kcal} onChange={set('kcal')} required /></label>
          <label className="field">Protein (g)<input className="input" inputMode="decimal" value={v.p} onChange={set('p')} /></label>
          <label className="field">Carbs (g)<input className="input" inputMode="decimal" value={v.c} onChange={set('c')} /></label>
          <label className="field">Fat (g)<input className="input" inputMode="decimal" value={v.f} onChange={set('f')} /></label>
        </div>
        <button className="btn green lg" disabled={!ok}>Create food</button>
      </form>
    </Modal>
  );
}

function QuickModal({ onClose, onSave }: { onClose: () => void; onSave: (e: Omit<FoodEntry, 'id' | 'date' | 'meal' | 'createdAt'>) => void }) {
  const [name, setName] = useState(''); const [kcal, setKcal] = useState(''); const [p, setP] = useState(''); const [c, setC] = useState(''); const [f, setF] = useState('');
  return (
    <Modal title="Quick calories" onClose={onClose}>
      <div className="muted">For when you know the numbers but don't want to create a food.</div>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={e => { e.preventDefault(); if (num(kcal) > 0) onSave({ name: name.trim() || 'Quick add', amountLabel: 'Quick add', kcal: num(kcal), p: num(p), c: num(c), f: num(f) }); }}>
        <label className="field">Description (optional)<input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Restaurant pasta" /></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10 }}>
          <label className="field">Calories<input className="input" inputMode="decimal" value={kcal} onChange={e => setKcal(e.target.value)} required /></label>
          <label className="field">Protein (g)<input className="input" inputMode="decimal" value={p} onChange={e => setP(e.target.value)} /></label>
          <label className="field">Carbs (g)<input className="input" inputMode="decimal" value={c} onChange={e => setC(e.target.value)} /></label>
          <label className="field">Fat (g)<input className="input" inputMode="decimal" value={f} onChange={e => setF(e.target.value)} /></label>
        </div>
        <button className="btn green lg" disabled={!(num(kcal) > 0)}>Add</button>
      </form>
    </Modal>
  );
}

function SaveMealModal({ onClose, onSave }: { onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <Modal title="Save as meal" onClose={onClose}>
      <form style={{ display: 'flex', gap: 10 }} onSubmit={e => { e.preventDefault(); if (name.trim()) onSave(name.trim()); }}>
        <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. My usual breakfast" aria-label="Meal name" />
        <button className="btn primary" disabled={!name.trim()}>Save</button>
      </form>
    </Modal>
  );
}

function EntryEditor({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const { update, toast } = useStore();
  const scalable = !!entry.grams && entry.grams > 0;
  const [grams, setGrams] = useState(String(Math.round((entry.grams ?? 0) * 10) / 10));
  const [meal, setMeal] = useState<Meal>(entry.meal);
  const [date, setDate] = useState(entry.date);
  const [name, setName] = useState(entry.name);
  const [kcal, setKcal] = useState(String(Math.round(entry.kcal)));
  const [p, setP] = useState(String(Math.round(entry.p * 10) / 10)); const [c, setC] = useState(String(Math.round(entry.c * 10) / 10)); const [f, setF] = useState(String(Math.round(entry.f * 10) / 10));
  const k = scalable ? num(grams) / entry.grams! : 1;
  const unit = /ml/.test(entry.amountLabel) ? 'ml' : 'g';
  const ok = scalable ? num(grams) > 0 : num(kcal) >= 0 && name.trim() !== '';
  function save() {
    update(d => {
      const e = d.entries.find(x => x.id === entry.id); if (!e) return;
      e.meal = meal; e.date = date;
      if (scalable) {
        e.grams = num(grams); e.amountLabel = `${n1(num(grams))} ${unit}`;
        e.kcal = entry.kcal * k; e.p = entry.p * k; e.c = entry.c * k; e.f = entry.f * k;
        if (entry.fibre != null) e.fibre = entry.fibre * k; if (entry.sugar != null) e.sugar = entry.sugar * k; if (entry.salt != null) e.salt = entry.salt * k;
      } else { e.name = name.trim(); e.kcal = num(kcal); e.p = num(p); e.c = num(c); e.f = num(f); }
    });
    toast('Entry updated'); onClose();
  }
  return (
    <Modal title={`Edit ${entry.name}`} onClose={onClose}>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={e => { e.preventDefault(); if (ok) save(); }}>
        {scalable ? (
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            <label className="field" style={{ flex: 1 }}>Amount ({unit})<input className="input" inputMode="decimal" value={grams} onChange={e => setGrams(e.target.value)} autoFocus onFocus={e => e.target.select()} /></label>
            <div style={{ flex: 1, padding: '0 4px 10px', fontSize: 14 }}><b className="num" style={{ fontSize: 22 }}>{n0(entry.kcal * k)}</b> kcal · P {n0(entry.p * k)} C {n0(entry.c * k)} F {n0(entry.f * k)}</div>
          </div>
        ) : <>
          <label className="field">Description<input className="input" value={name} onChange={e => setName(e.target.value)} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10 }}>
            <label className="field">Calories<input className="input" inputMode="decimal" value={kcal} onChange={e => setKcal(e.target.value)} /></label>
            <label className="field">Protein (g)<input className="input" inputMode="decimal" value={p} onChange={e => setP(e.target.value)} /></label>
            <label className="field">Carbs (g)<input className="input" inputMode="decimal" value={c} onChange={e => setC(e.target.value)} /></label>
            <label className="field">Fat (g)<input className="input" inputMode="decimal" value={f} onChange={e => setF(e.target.value)} /></label>
          </div></>}
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="field" style={{ flex: 1 }}>Meal<select className="input" value={meal} onChange={e => setMeal(e.target.value as Meal)}>{MEALS.map(m => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}</select></label>
          <label className="field" style={{ flex: 1 }}>Date<input type="date" className="input" value={date} max={todayStr()} onChange={e => setDate(e.target.value || entry.date)} /></label>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
          <button type="button" className="btn danger" onClick={() => { update(d => { d.entries = d.entries.filter(x => x.id !== entry.id); }); toast(`Removed ${entry.name}`, () => update(d => { d.entries.push(entry); })); onClose(); }}><Icon name="trash" size={16} />Remove</button>
          <button className="btn green" disabled={!ok}>Save changes</button>
        </div>
      </form>
    </Modal>
  );
}

function RecipeModal({ initial, onClose, onSave }: { initial: Food | null; onClose: () => void; onSave: (f: Food) => void }) {
  const { data } = useStore();
  const [name, setName] = useState(initial?.name ?? '');
  const [servings, setServings] = useState(String(initial?.recipe?.servings ?? 4));
  const [items, setItems] = useState<RecipeItem[]>(initial?.recipe?.items ?? []);
  const [q, setQ] = useState('');
  const [online, setOnline] = useState<Food[]>([]);
  const [busy, setBusy] = useState(false);
  const pool = useMemo(() => [...data.foods.filter(f => !f.recipe), ...BUILTIN_FOODS], [data.foods]);
  const query = q.trim().toLowerCase();
  const matches = query ? [...pool.map(f => ({ f, s: score(`${f.name} ${f.brand ?? ''}`, query) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.f).slice(0, 8), ...online].slice(0, 12) : [];
  useEffect(() => { setOnline([]); }, [query]);
  const totalG = items.reduce((a, i) => a + i.grams, 0);
  const tot = items.reduce((a, i) => ({ kcal: a.kcal + i.per100.kcal * i.grams / 100, p: a.p + i.per100.p * i.grams / 100, c: a.c + i.per100.c * i.grams / 100, f: a.f + i.per100.f * i.grams / 100 }), { kcal: 0, p: 0, c: 0, f: 0 });
  const sv = Math.max(1, Math.round(num(servings)) || 1);
  const ok = name.trim() && items.length > 0 && totalG > 0;
  function add(f: Food) { const g = f.servings[0]?.grams ?? 100; setItems([...items, { foodId: f.id, name: f.name, grams: g, per100: f.per100 }]); setQ(''); }
  async function searchOnlineNow() { setBusy(true); try { setOnline(await searchOnline(query)); } catch { setOnline([]); } setBusy(false); }
  function save() {
    const m = 100 / totalG;
    onSave({ id: initial?.id ?? 'r-' + uid(), name: name.trim(), source: 'custom', unit: 'g',
      per100: { kcal: tot.kcal * m, p: tot.p * m, c: tot.c * m, f: tot.f * m },
      servings: [{ label: '1 portion', grams: Math.round(totalG / sv) }], recipe: { servings: sv, items } });
  }
  return (
    <Modal title={initial ? 'Edit recipe' : 'New recipe'} onClose={onClose} width={680}>
      <div style={{ display: 'flex', gap: 10 }}>
        <label className="field" style={{ flex: 3 }}>Recipe name<input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Beef chilli" /></label>
        <label className="field" style={{ flex: 1 }}>Makes (portions)<input className="input" inputMode="numeric" value={servings} onChange={e => setServings(e.target.value)} /></label>
      </div>
      <div style={{ position: 'relative' }}>
        <label className="search" style={{ height: 44 }}><Icon name="search" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Add an ingredient" aria-label="Add an ingredient" /></label>
        {query && <div className="card list" style={{ position: 'absolute', left: 0, right: 0, top: 50, zIndex: 5, padding: 0, maxHeight: 280, overflow: 'auto', boxShadow: '0 10px 30px rgba(0,0,0,.15)' }}>
          {matches.map(f => <button key={f.id} className="li" onClick={() => add(f)}><span className="grow ellip">{f.name}{f.brand ? <span className="muted"> · {f.brand}</span> : null}</span><span className="muted" style={{ fontSize: 12 }}>{n0(f.per100.kcal)} kcal/100 g</span></button>)}
          <button className="li" onClick={searchOnlineNow} disabled={busy || query.length < 3}><Icon name="globe" size={14} /><span className="grow">{busy ? 'Searching online…' : 'Search packaged foods online'}</span></button>
        </div>}
      </div>
      <div className="list" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
        {items.length === 0 && <div className="empty">Add each ingredient with the amount used in the whole recipe.</div>}
        {items.map((it, i) => (
          <div key={i} className="li" style={{ padding: '8px 12px' }}>
            <span className="grow ellip">{it.name}</span>
            <input className="input" style={{ width: 90, height: 36 }} inputMode="decimal" aria-label={`${it.name} grams`} value={it.grams || ''} onChange={e => { const v = [...items]; v[i] = { ...it, grams: num(e.target.value) }; setItems(v); }} />
            <span className="muted" style={{ width: 16 }}>g</span>
            <span className="num" style={{ width: 54, textAlign: 'right' }}>{n0(it.per100.kcal * it.grams / 100)}</span>
            <button className="icon-btn plain" aria-label={`Remove ${it.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
          </div>))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, background: 'var(--bg)' }}>
        <div><div className="num" style={{ fontSize: 24 }}>{n0(tot.kcal / sv)} <span style={{ fontSize: 13, fontWeight: 500 }}>kcal per portion</span></div>
          <div className="muted" style={{ fontSize: 13 }}>P {n0(tot.p / sv)} · C {n0(tot.c / sv)} · F {n0(tot.f / sv)} g · portion ≈ {n0(totalG / sv)} g · whole recipe {n0(tot.kcal)} kcal</div></div>
        <button className="btn green" disabled={!ok} onClick={save}>Save recipe</button>
      </div>
    </Modal>
  );
}
