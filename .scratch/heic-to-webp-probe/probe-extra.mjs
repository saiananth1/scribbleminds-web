// Extra checks (x86): explicit quality 100 (lossy flag per code: lossless = quality===undefined => false)
// vs blank default; and Width=24 resize fit (convert() resizeConversion) for still.heic at default.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

const bytes = new Uint8Array(await readFile(fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url))));
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) {}

function load() {
  const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings); images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) { image.transformColorSpace(new ColorProfile(Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0)))); }
    else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}
function webp(img, quality, lossless) {
  img.quality = quality;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', lossless);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  return out;
}
// explicit 100
{
  const images = load(); const out = webp(images[0], 100, false);
  console.log('explicit Q100 (lossy per code) bytes', out.length, 'meta', JSON.stringify(await sharp(out).metadata().then(m => ({ format: m.format, width: m.width, height: m.height }))));
  const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const p = (x, y) => { const o = (y * raw.info.width + x) * raw.info.channels; return [...raw.data.subarray(o, o + raw.info.channels)]; };
  console.log(' q100 pixels (8,12)', p(8, 12), '(40,12)', p(40, 12));
  images.dispose?.();
}
// resize width 24 (repo resizeConversion: scale=min(24/48)=0.5 -> 24x12, Lanczos)
{
  const images = load(); const img = images[0];
  img.resize(new MagickGeometry(24, 12), FilterType.Lanczos); img.resetPage();
  const out = webp(img, 100, true);
  console.log('width24 default bytes', out.length, 'meta', JSON.stringify(await sharp(out).metadata().then(m => ({ format: m.format, width: m.width, height: m.height, hasAlpha: m.hasAlpha }))));
  images.dispose?.();
}
// alpha probe attempts
{
  const images = load(); const img = images[0];
  for (const k of ['alpha','hasAlpha','alphaChannel','channels','channelCount']) { try { console.log('prop', k, typeof img[k], typeof img[k] === 'function' ? img[k]() : img[k]); } catch (e) { console.log('prop', k, 'ERR', e.message); } }
  images.dispose?.();
}
