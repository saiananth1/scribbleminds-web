// Probe: psd-to-png via code-equivalent path (mirrors src/tools/image/image-codecs.ts).
// readImages: MagickReadSettings{format:Psd, frameCount:1}, ping+read, validateFrames caps
// assumed (4096/12.5MP), per-image autoOrient, icc->sRGB transform else set sRGB,
// resetPage, strip, depth=8. convert(to=png): resizeConversion (blank=no-op; width=24 below
// mirrors Lanczos fit), encode writes Png; prepareOutput for png does nothing (alpha kept,
// no quality). Fixture: tests/fixtures/examples/psd-to-png/layers.psd (byte-identical copy of
// tests/fixtures/image-tools/layers.psd: 48x24, 8BPS v1, 4ch, depth 8, RGB mode 3).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { log('limits fail', e.message); }
log('init x86 (browser variant) OK');

function header(bytes, label) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  log(`${label}: sig=${ascii(0, 4)} version=${view.getUint16(4)} channels=${view.getUint16(12)} height=${view.getUint32(14)} width=${view.getUint32(18)} depth=${view.getUint16(22)} colorMode=${view.getUint16(24)} identify=${ascii(0, 4) === '8BPS' && view.getUint16(4) === 1 && view.getUint16(22) === 8 && view.getUint16(24) === 3 ? 'psd' : 'undefined'} bytes=${bytes.length}`);
}
function normalize(images) {
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
}
async function report(label, out, points) {
  const meta = await sharp(out).metadata();
  log(`${label}: bytes=${out.length} format=${meta.format} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} channels=${meta.channels} space=${meta.space} hasProfile=${meta.hasProfile} exif=${!!meta.exif} icc=${!!meta.icc}`);
  const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const p = (x, y) => { const o = (y * raw.info.width + x) * 4; return [...raw.data.subarray(o, o + 4)]; };
  for (const [x, y] of points) log(`  pixel (${x},${y})`, p(x, y));
  return { meta, raw, p };
}
function freshToolRead(bytes) {
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  log(` ping count=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} profiles=${JSON.stringify(images[0].profileNames)}`);
  images.read(bytes, settings);
  log(` read count=${images.length}`);
  normalize(images);
  return images;
}
function toPng(images, width) {
  const img = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / img.width, Infinity);
    const tw = Math.max(1, Math.round(img.width * scale)), th = Math.max(1, Math.round(img.height * scale));
    img.resize(new MagickGeometry(tw, th), FilterType.Lanczos); img.resetPage();
    log(` resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  let out; img.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
  return out;
}

const psdPath = fileURLToPath(new URL('../../tests/fixtures/examples/psd-to-png/layers.psd', import.meta.url));
const bytes = new Uint8Array(await readFile(psdPath));
log('fixture bytes', bytes.length);
header(bytes, 'fixture');

// Blank size: tool-path composite -> PNG (alpha kept, no prepareOutput change).
{
  const images = freshToolRead(bytes);
  const out = toPng(images, undefined);
  await writeFile(fileURLToPath(new URL('./layers-magick.png', import.meta.url)), out);
  await report('PNG BLANK', out, [[8, 12], [23, 12], [24, 12], [40, 12], [0, 0], [47, 23]]);
  const sharpPng = await sharp(out).png().toBuffer();
  log(` sharp re-encode of same pixels bytes=${sharpPng.length} (encoder-specific)`);
  images.dispose?.();
}
// Width 24 fit: 24x12.
{
  const images = freshToolRead(bytes);
  const out = toPng(images, 24);
  await writeFile(fileURLToPath(new URL('./layers-magick-w24.png', import.meta.url)), out);
  await report('PNG WIDTH24', out, [[4, 6], [11, 6], [12, 6], [23, 6]]);
  images.dispose?.();
}
// Unbounded read: composite frame 0 vs layer L1 frame 1 (proves frameCount:1 picks composite).
{
  const settings = new MagickReadSettings({ format: MagickFormat.Psd });
  const images = MagickImageCollection.create();
  images.read(bytes, settings);
  log(`unbounded count=${images.length}`);
  for (let i = 0; i < images.length; i++) {
    let out; images[i].write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
    const meta = await sharp(out).metadata();
    log(` frame${i} label=${String(images[i].label)} pngBytes(raw,no-strip)=${out.length} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha}`);
    const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const p = (x, y) => { const o = (y * raw.info.width + x) * 4; return [...raw.data.subarray(o, o + 4)]; };
    log(`   (8,12)=${p(8, 12)} (40,12)=${p(40, 12)}`);
  }
  images.dispose?.();
}
// Header variants + over-cap ping.
function variant(label, mutate) {
  const copy = Uint8Array.from(bytes);
  mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
  header(copy, label);
}
variant('depth16', (v) => v.setUint16(22, 16));
variant('cmyk-mode4', (v) => v.setUint16(24, 4));
variantrayscale: {
  const copy = Uint8Array.from(bytes); new DataView(copy.buffer).setUint16(24, 1); header(copy, 'gray-mode1');
}
variant('psb-version2', (v) => v.setUint16(4, 2));
{
  const copy = Uint8Array.from(bytes);
  new DataView(copy.buffer).setUint32(18, 4097);
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  try { images.ping(copy, settings); log(`width4097 ping OK ${images[0]?.width}x${images[0]?.height}`); }
  catch (e) { log('width4097 ping THREW:', e.message); }
  images.dispose?.();
}
log('done');
