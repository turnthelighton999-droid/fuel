// Reads retail barcodes (EAN/UPC) from a photo, entirely offline, using ZXing compiled to WebAssembly.
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

let ready: Promise<unknown> | null = null;
function init() {
  if (!ready) {
    ready = prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) }, fireImmediately: true });
  }
  return ready;
}

const FORMATS = ['EAN13', 'EAN8', 'UPCA', 'UPCE'] as const;

async function scaled(file: Blob, max: number): Promise<ImageData> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return ctx.getImageData(0, 0, c.width, c.height);
}

/** Returns the barcode number, or null if none could be read. Throws if the file isn't an image Fuel can open. */
export async function readBarcodeFromImage(file: Blob): Promise<string | null> {
  await init();
  const opts = { formats: [...FORMATS], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 1 };
  // Try the photo at a few sizes: big phone photos sometimes read better smaller, small crops better as-is.
  for (const max of [1800, 3200, 1000]) {
    const img = await scaled(file, max);
    const res = await readBarcodes(img, opts);
    const hit = res.find(r => r.isValid && /^\d{8,14}$/.test(r.text));
    if (hit) return hit.text;
  }
  return null;
}
