// Probe (x86 = browser variant per sibling): still.heic -> WebP default (blank quality),
// same replicate of image-codecs.ts. Compare bytes to x64 output.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits } from '@imagemagick/magick-wasm';

const stillPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url));
const bytes = new Uint8Array(await readFile(stillPath));
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('init x86 OK');
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { console.log('limits fail', e.message); }

const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
const images = MagickImageCollection.create();
images.ping(bytes, settings); images.read(bytes, settings);
for (const image of images) {
  console.log('img', image.width, image.height, 'alpha', image.alpha, 'depth', image.depth, 'profiles', image.profileNames, 'colorSpace', image.colorSpace);
  image.autoOrient();
  if (image.profileNames.includes('icc')) {
    const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
    image.transformColorSpace(new ColorProfile(profile));
  } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
  image.resetPage(); image.strip(); image.depth = 8;
}
const img = images[0];
img.quality = 100;
img.settings.setDefine(MagickFormat.WebP, 'lossless', true);
img.settings.setDefine(MagickFormat.WebP, 'method', 3);
let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
console.log('DEFAULT x86 WebP bytes', out.length);
console.log('meta', JSON.stringify(await sharp(out).metadata()));
await writeFile(fileURLToPath(new URL('./still-default-x86.webp', import.meta.url)), out);
try {
  const x64 = await readFile(fileURLToPath(new URL('./still-default-x64.webp', import.meta.url)));
  console.log('Buffer.compare x86 vs x64-default:', Buffer.compare(Buffer.from(out), x64), '(0 = byte-identical)');
  console.log('x64 length', x64.length);
} catch (e) { console.log('x64 compare skipped:', e.message); }
const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const p = (x, y) => { const o = (y * raw.info.width + x) * raw.info.channels; return [...raw.data.subarray(o, o + raw.info.channels)]; };
console.log('pixels (8,12)', p(8, 12), '(40,12)', p(40, 12));
images.dispose?.();
