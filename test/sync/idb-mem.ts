const stores = new Map<string, Map<string, unknown>>();
let current = 'default';
export const useStore = (name: string) => { current = name; if (!stores.has(name)) stores.set(name, new Map()); };
const s = () => { if (!stores.has(current)) stores.set(current, new Map()); return stores.get(current)!; };
export const get = async (k: string) => structuredClone(s().get(k));
export const set = async (k: string, v: unknown) => { s().set(k, structuredClone(v)); };
export const del = async (k: string) => { s().delete(k); };
