// Two "devices" share one fake server. Each loads its own copy of the sync engine.
import { server } from './fake-supabase';
import { emptyData } from '../../src/store';
import { changedKeys } from '../../src/syncRecords';
import type { Data } from '../../src/types';

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (cond: boolean, msg: string) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails++; };

async function device(name: string, initial: Data) {
  (globalThis as any).__idbName = name;
  const mod = await import('../../src/sync?' + name as any);
  let data = initial;
  let t = 1000;
  const dev = {
    get data() { return data; },
    update(fn: (d: Data) => void) {
      const next = structuredClone(data); fn(next);
      const keys = changedKeys(data, next); next._stamps = { ...(next._stamps ?? {}) };
      t = Math.max(Date.now(), t + 1); for (const k of keys) next._stamps[k] = t;
      data = next; mod.noteLocalChanges(keys);
    },
    mod
  };
  await mod.attachSync({ get: () => data, apply: (fn: (d: Data) => void) => { const n = structuredClone(data); fn(n); data = n; } });
  return dev;
}
export { device, ok, wait, fails, server };
