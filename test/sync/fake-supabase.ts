// In-memory stand-in for the Supabase table + trigger, shared by two simulated devices.
type Row = { user_id: string; key: string; data: unknown; u: number; deleted: boolean; server_at: string };
export const server: { rows: Map<string, Row>; clock: number; online: boolean } = ((globalThis as any).__fuelServer ??= { rows: new Map(), clock: 0, online: true });
const ts = () => new Date(Date.UTC(2026, 0, 1) + (++server.clock)).toISOString();
let currentUser = 'user-1';
export function createClient() {
  let session: any = null;
  const listeners: any[] = [];
  return {
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: (cb: any) => { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithPassword: async ({ email }: any) => { session = { user: { id: currentUser, email } }; listeners.forEach(l => l('SIGNED_IN', session)); return { data: { session }, error: null }; },
      signUp: async ({ email }: any) => { session = { user: { id: currentUser, email } }; listeners.forEach(l => l('SIGNED_IN', session)); return { data: { session }, error: null }; },
      signOut: async () => { session = null; listeners.forEach(l => l('SIGNED_OUT', null)); return { error: null }; },
    },
    from() {
      return {
        select() {
          let cursor: string | null = null, lim = 1000;
          const q: any = {
            order: () => q, limit: (n: number) => { lim = n; return q; }, gt: (_c: string, v: string) => { cursor = v; return q; },
            then: (res: any, rej: any) => {
              if (!server.online) return Promise.reject(new TypeError('Failed to fetch')).then(res, rej);
              const rows = [...server.rows.values()].filter(r => !cursor || r.server_at > cursor).sort((a, b) => a.server_at.localeCompare(b.server_at) || a.key.localeCompare(b.key)).slice(0, lim);
              return Promise.resolve({ data: rows.map(r => ({ ...r, data: structuredClone(r.data) })), error: null }).then(res, rej);
            }
          };
          return q;
        },
        upsert: async (rows: any[]) => {
          if (!server.online) throw new TypeError('Failed to fetch');
          for (const r of rows) {
            const id = r.user_id + '|' + r.key, old = server.rows.get(id);
            if (old && r.u < old.u) continue; // trigger: keep newest
            server.rows.set(id, { ...r, data: structuredClone(r.data), server_at: ts() });
          }
          return { error: null };
        }
      };
    }
  };
}
