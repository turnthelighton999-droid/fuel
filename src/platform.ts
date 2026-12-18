// Everything that differs between the Windows app (Electron) and the web/iPhone app lives here.
import { get, set, del } from 'idb-keyval';
import { useEffect, useState } from 'react';

export const isDesktop = () => !!window.fuel;
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const DATA_KEY = 'fuel-data';
const OLD_LS_KEY = 'fuel-data-browser';

export async function loadData(): Promise<{ data: unknown; recovered: boolean }> {
  if (window.fuel) return window.fuel.load();
  try { navigator.storage?.persist?.(); } catch {}
  let data = await get(DATA_KEY);
  if (!data) { try { const old = localStorage.getItem(OLD_LS_KEY); if (old) data = JSON.parse(old); } catch {} }
  return { data: data ?? null, recovered: false };
}
export async function saveData(d: unknown): Promise<void> {
  if (window.fuel) { await window.fuel.save(JSON.stringify(d)); return; }
  await set(DATA_KEY, d);
}
/** Best-effort save while the page is closing. */
export function saveDataNow(d: unknown) {
  if (window.fuel) { window.fuel.saveSync(JSON.stringify(d)); return; }
  set(DATA_KEY, d).catch(() => {});
}

function pickFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.multiple = multiple;
    inp.onchange = () => resolve([...(inp.files ?? [])]);
    inp.oncancel = () => resolve([]);
    inp.click();
  });
}

// ---- Progress photos: kept on this device only (desktop: app folder, web: browser storage). ----
export async function addPhotos(): Promise<{ file: string; date: string | null }[]> {
  if (window.fuel?.addPhotos) return window.fuel.addPhotos();
  const files = await pickFiles('image/*', true);
  const out = [];
  for (const f of files.slice(0, 30)) {
    const ext = (f.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
    const file = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
    await set('photo:' + file, f);
    const d = new Date(f.lastModified || Date.now());
    out.push({ file, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` });
  }
  return out;
}
export async function deletePhoto(file: string) {
  if (window.fuel?.deletePhoto) return window.fuel.deletePhoto(file);
  await del('photo:' + file);
}
const urlCache = new Map<string, string>();
export function usePhotoUrl(file: string): string | null {
  const [url, setUrl] = useState<string | null>(window.fuel ? `fuelphoto://p/${file}` : urlCache.get(file) ?? null);
  useEffect(() => {
    if (window.fuel || urlCache.has(file)) return;
    let live = true;
    get('photo:' + file).then((b: Blob | undefined) => { if (!b || !live) return; const u = URL.createObjectURL(b); urlCache.set(file, u); setUrl(u); }).catch(() => {});
    return () => { live = false; };
  }, [file]);
  return url;
}

export async function pickBackupText(): Promise<string | null> {
  if (window.fuel) return window.fuel.importFile();
  const [f] = await pickFiles('.json,application/json', false);
  return f ? f.text() : null;
}
