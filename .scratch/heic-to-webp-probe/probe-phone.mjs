// Probe phone-size.heic (4032x3024) -> WebP, repo-exact replicate (ICC transform included),
// x86 wasm (browser variant). Default blank quality (lossless) + explicit 92 + 80 for the table.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits } from '@imagemagick/magick-wasm';

const p = fileURLToPath(new URL('../../tests/fixtures/image-tools/phone-size.heic', import.meta.url));
const bytes = new Uint8Array(await readFile(p));
console.log('phone-size.heic bytes', bytes.length);
try { const m = await sharp(bytes).metadata(); console.log('sharp heic', JSON.stringify({ format: m.format, width: m.width, height: m.height, hasAlpha: m.hasAlpha, hasProfile: m.hasProfile, channels: m.channels })); } catch (e) { console.log('sharp heic fail', e.message); }
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('init x86 OK');
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { console.log('limits fail', e.message); }

function load(label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping', images.length, images[0]?.width, images[0]?.height, 'alpha', images[0]?.alpha, 'profiles', images[0]?.profileNames, 'colorSpace', images[0]?.colorSpace, 'orientation', images[0]?.orientation);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(label, 'icc->sRGB transform done');
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}

for (const [label, quality, lossless] of [['DEFAULT blank (lossless,q100)', 100, true], ['Q92 lossy', 92, false], ['Q80 lossy', 80, false]]) {
  const t0 = Date.now();
  const images = load(label);
  const img = images[0];
  img.quality = quality;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', lossless);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  const m = await sharp(out).metadata();
  console.log(label, '=> WebP bytes', out.length, 'elapsed_ms', Date.now() - t0, 'meta', JSON.stringify({ format: m.format, width: m.width, height: m.height, hasAlpha: m.hasAlpha, channels: m.channels, hasProfile: m.hasProfile, exif: !!m.exif, icc: !!m.icc }));
  images.dispose?.();
}
