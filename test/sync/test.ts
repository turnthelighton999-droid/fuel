import { emptyData } from '../../src/store';
import { changedKeys } from '../../src/syncRecords';
import type { Data } from '../../src/types';

declare const require: any;
const g = globalThis as any;
const server = (g.__fuelServer ??= { rows: new Map(), clock: 0, online: true });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
let clock = Date.now();

function loadEngine() {
  const p = require.resolve('/tmp/fuel-engine.cjs'); delete require.cache[p];
  return require(p);
}
async function device(initial: Data) {
  const mod = loadEngine();
  let data = initial;
  const dev = {
    get data() { return data; },
    update(fn: (d: Data) => void) {
      const next = structuredClone(data); fn(next);
      const keys = changedKeys(data, next); next._stamps = { ...(next._stamps ?? {}) };
      clock += 5; for (const k of keys) next._stamps[k] = clock;
      data = next; mod.noteLocalChanges(keys);
    },
    signIn: () => mod.signIn('me@example.com', 'secret1', false),
    sync: async () => { mod.syncNow(); await wait(80); },
    mod
  };
  await mod.attachSync({ get: () => data, apply: (fn: (d: Data) => void) => { const n = structuredClone(data); fn(n); data = n; } });
  return dev;
}
const entry = (id: string, name: string, kcal: number, date = '2026-12-18') => ({ id, date, meal: 'lunch' as const, name, amountLabel: '1', kcal, p: 1, c: 1, f: 1, createdAt: 1 });

(async () => {
  // PC already has data from before sync existed (no stamps).
  const pcStart = emptyData(); pcStart.settings.calorieGoal = 2100; pcStart.settings.onboarded = true;
  pcStart.entries.push(entry('a', 'Porridge', 300)); pcStart.weights.push({ date: '2026-12-17', kg: 80 });
  const pc = await device(pcStart);
  await pc.signIn(); await wait(150);
  ok(server.rows.size > 5, `PC uploads its existing data on first sign-in (${server.rows.size} records)`);

  // Phone is brand new (defaults), signs in: should receive PC data and NOT overwrite PC settings.
  const phone = await device(emptyData());
  await phone.signIn(); await wait(150);
  ok(phone.data.entries.some(e => e.name === 'Porridge'), 'Phone receives the food PC logged');
  ok(phone.data.settings.calorieGoal === 2100, `Phone takes the PC's calorie target, not its own default (${phone.data.settings.calorieGoal})`);
  ok(phone.data.weights.length === 1, 'Phone receives weigh-ins');
  await pc.sync();
  ok(pc.data.settings.calorieGoal === 2100, 'PC settings untouched by the new phone');

  // Phone logs food, PC gets it.
  phone.update(d => { d.entries.push(entry('b', 'Banana', 105)); d.water['2026-12-18'] = 500; });
  await phone.sync(); await pc.sync();
  ok(pc.data.entries.some(e => e.id === 'b'), 'Food logged on phone appears on PC');
  ok(pc.data.water['2026-12-18'] === 500, 'Water syncs');

  // Delete on PC, phone loses it.
  pc.update(d => { d.entries = d.entries.filter(e => e.id !== 'a'); });
  await pc.sync(); await phone.sync();
  ok(!phone.data.entries.some(e => e.id === 'a'), 'Deleting on PC removes it from phone');

  // Both edit offline: different items both survive, same item -> newest wins.
  server.online = false;
  phone.update(d => { d.entries.push(entry('c', 'Toast', 200)); const b = d.entries.find(e => e.id === 'b')!; b.kcal = 120; });
  pc.update(d => { d.entries.push(entry('d', 'Soup', 250)); const b = d.entries.find(e => e.id === 'b')!; b.kcal = 90; });
  await phone.sync(); await pc.sync();
  ok(phone.mod.useSyncStatus !== undefined, 'Offline attempts do not crash');
  server.online = true;
  await phone.sync(); await pc.sync(); await phone.sync();
  const ids = (d: Data) => d.entries.map(e => e.id).sort().join(',');
  ok(ids(phone.data) === 'b,c,d' && ids(pc.data) === 'b,c,d', `Offline edits on both devices merge (phone ${ids(phone.data)}, pc ${ids(pc.data)})`);
  const bk = (d: Data) => d.entries.find(e => e.id === 'b')!.kcal;
  ok(bk(phone.data) === 90 && bk(pc.data) === 90, `Same item edited on both: newest edit wins everywhere (${bk(phone.data)}/${bk(pc.data)})`);

  // Settings changed on phone reach PC; device-only settings (theme) stay local.
  phone.update(d => { d.settings.proteinG = 170; d.settings.theme = 'dark'; });
  await phone.sync(); await pc.sync();
  ok(pc.data.settings.proteinG === 170, 'Settings changes sync');
  ok(pc.data.settings.theme !== 'dark', 'Theme stays per-device');

  // A workout in progress follows you between devices.
  phone.update(d => { d.active = { id: 'w1', date: '2026-12-18', name: 'Upper', startedAt: 1, exercises: [], kcal: 0 }; });
  await phone.sync(); await pc.sync();
  ok(pc.data.active?.id === 'w1', 'Workout in progress appears on the other device');

  console.log(fails ? `\n${fails} FAILED` : '\nAll sync checks passed');
  process.exit(fails ? 1 : 0);
})();
