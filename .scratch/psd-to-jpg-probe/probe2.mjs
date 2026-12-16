// Follow-up: identify unbounded-read frames vs tool-path (frameCount:1) composite.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ResourceLimits } from '@imagemagick/magick-wasm';

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; } catch (e) { console.log('limits fail', e.message); }

const bytes = new Uint8Array(await readFile(fileURLToPath(new URL('../../tests/fixtures/image-tools/layers.psd', import.meta.url))));
async function sample(images, i, label) {
  let out; images[i].write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
  const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const p = (x, y) => { const o = (y * raw.info.width + x) * 4; return [...raw.data.subarray(o, o + 4)]; };
  console.log(`${label} frame${i} label=${images[i].label} pngBytes=${out.length} (8,12)=${p(8,12)} (24,12)=${p(24,12)} (40,12)=${p(40,12)} (0,0)=${p(0,0)} (47,23)=${p(47,23)}`);
  // distinct colors count
  const colors = new Set();
  for (let k = 0; k < raw.data.length; k += 4) colors.add([...raw.data.subarray(k, k + 4)].join(','));
  console.log(`  distinct RGBA=${colors.size} ${[...colors].join(' | ')}`);
  return raw.data;
}
{
  const s = new MagickReadSettings({ format: MagickFormat.Psd });
  const images = MagickImageCollection.create();
  images.read(bytes, s);
  console.log('unbounded count', images.length);
  const d0 = await sample(images, 0, 'unbounded');
  const d1 = await sample(images, 1, 'unbounded');
  let diff = 0; for (let k = 0; k < d0.length; k++) if (d0[k] !== d1[k]) diff++;
  console.log(`frame0 vs frame1 differing channels/bytes=${diff} of ${d0.length}`);
  images.dispose?.();
}
{
  const s = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.read(bytes, s);
  console.log('tool-path count', images.length);
  await sample(images, 0, 'toolpath');
  images.dispose?.();
}
console.log('done2');
