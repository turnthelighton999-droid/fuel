import type { Food, Nutrients } from './types';
import { plausibleKcal } from './utils';

// Open Food Facts: free, open database of packaged foods. Results are cached per session to respect its rate limits.
const FIELDS = 'code,product_name,product_name_en,brands,nutriments,serving_size,serving_quantity,quantity';
const cache = new Map<string, Food[]>();

function toFood(p: any): Food | null {
  const n = p?.nutriments || {};
  const name = (p.product_name_en || p.product_name || '').trim();
  if (!name) return null;
  const v = (k: string) => { const x = Number(n[k]); return isFinite(x) && x >= 0 ? x : 0; };
  const [kcal, kcalEstimated] = plausibleKcal(Number(n['energy-kcal_100g']), Number(n['energy_100g']), v('proteins_100g'), v('carbohydrates_100g'), v('fat_100g'), v('alcohol_100g'));
  if (!(kcal > 0)) return null;
  const per100: Nutrients = { kcal: Math.round(kcal), p: v('proteins_100g'), c: v('carbohydrates_100g'), f: v('fat_100g'),
    fibre: v('fiber_100g'), sugar: v('sugars_100g'), satFat: v('saturated-fat_100g'), salt: v('salt_100g') };
  const servings = [];
  const sq = Number(p.serving_quantity);
  if (isFinite(sq) && sq > 0) servings.push({ label: `1 serving (${p.serving_size || sq + ' g'})`, grams: sq });
  const brand = String(p.brands || '').split(',')[0].trim() || undefined;
  return { id: 'off-' + p.code, name, brand, per100, servings, source: 'online', barcode: String(p.code || ''), unit: 'g', kcalEstimated };
}

async function getJson(url: string, ms = 9000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}

export async function searchOnline(q: string): Promise<Food[]> {
  const key = q.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  const qs = `search_terms=${encodeURIComponent(key)}&search_simple=1&action=process&json=1&page_size=24&fields=${FIELDS}`;
  let j = await getJson(`https://uk.openfoodfacts.org/cgi/search.pl?${qs}`);
  let foods = (j.products || []).map(toFood).filter(Boolean) as Food[];
  if (foods.length < 3) { j = await getJson(`https://world.openfoodfacts.org/cgi/search.pl?${qs}`); foods = [...foods, ...((j.products || []).map(toFood).filter(Boolean) as Food[])]; }
  const seen = new Set<string>(); foods = foods.filter(f => (seen.has(f.id) ? false : (seen.add(f.id), true)));
  cache.set(key, foods);
  return foods;
}

export async function lookupBarcode(code: string): Promise<Food | null> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 8) return null;
  const j = await getJson(`https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=${FIELDS}`);
  if (j.status !== 1 || !j.product) return null;
  return toFood({ ...j.product, code: clean });
}
