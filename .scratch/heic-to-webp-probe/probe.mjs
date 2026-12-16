// Probe (x64): replicate image-codecs.ts readImages + prepareOutput('webp') in JS.
// Default = quality field blank => quality undefined => quality=100, lossless=true, method=3.
// Also probe explicit quality 92 (lossless=false) for comparison.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagickx64, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const stillPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url));
const bytes = new Uint8Array(await readFile(stillPath));
log('still.heic bytes', bytes.length, 'major brand', String.fromCharCode(...bytes.subarray(8, 12)));
try { log('sharp heic meta', JSON.stringify(await sharp(bytes).metadata())); } catch (e) { log('sharp heic fail', e.message); }

const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];

const wasmBytes = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x64/magick.wasm', import.meta.url))));
await initializeImageMagickx64(wasmBytes);
log('init x64 OK');
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { log('limits fail', e.message); }

function load(buf) {
  const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(buf, settings);
  log(' ping', images.length, images[0]?.width + 'x' + images[0]?.height, 'depth', images[0]?.depth, 'alpha', images[0]?.alpha, 'colorSpace', images[0]?.colorSpace, 'profiles', images[0]?.profileNames);
  images.read(buf, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      log(' transformed icc->sRGB');
    } else if (image.colorSpace !== ColorSpace.sRGB) { log(' set sRGB from', image.colorSpace); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
    log(' after strip/depth8 alpha=', image.alpha);
  }
  return images;
}

async function px(buf, label) {
  const meta = await sharp(buf).metadata();
  log(label, 'sharp meta', JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, hasAlpha: meta.hasAlpha, channels: meta.channels, hasProfile: meta.hasProfile, exif: !!meta.exif, icc: !!meta.icc }));
  const raw = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const p = (x, y) => { const o = (y * raw.info.width + x) * raw.info.channels; return [...raw.data.subarray(o, o + raw.info.channels)]; };
  log(label, 'pixels (8,12)', p(8, 12), '(40,12)', p(40, 12), '(0,0)', p(0, 0), '(47,23)', p(47, 23));
  return meta;
}

// --- default (blank quality): lossless=true, quality=100, method=3 ---
{
  const images = load(bytes);
  const img = images[0];
  img.quality = 100;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', true);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  log('DEFAULT (blank/lossless) WebP bytes', out.length, 'RIFF/WEBP', String.fromCharCode(...out.subarray(0, 4)), String.fromCharCode(...out.subarray(8, 12)));
  await writeFile(fileURLToPath(new URL('./still-default-x64.webp', import.meta.url)), out);
  await px(out, 'default');
  images.dispose?.();
}
// --- explicit quality 92: lossless=false (setDefine lossless = quality===undefined => false), quality=92, method=3 ---
{
  const images = load(bytes);
  const img = images[0];
  img.quality = 92;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', false);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  log('Q92 lossy WebP bytes', out.length);
  await writeFile(fileURLToPath(new URL('./still-q92-x64.webp', import.meta.url)), out);
  await px(out, 'q92');
  images.dispose?.();
}
// --- explicit quality 80 ---
{
  const images = load(bytes);
  const img = images[0];
  img.quality = 80;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', false);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  log('Q80 lossy WebP bytes', out.length);
  await px(out, 'q80');
  images.dispose?.();
}
