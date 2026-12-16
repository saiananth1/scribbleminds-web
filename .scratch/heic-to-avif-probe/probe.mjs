import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors image-codecs.ts for heic->avif:
// identify isoFormat: ftyp brands; ['avis','hevc','hevx','msf1'] -> 'sequence'; 'avif'->avif;
//   ['heic','heix','heim','heis','hevm','hevs']->'heic'. NOTE: 'mif1' alone NOT accepted as heic.
// readImages: format Heic, frameCount 1 (not animated), ping, validate (4096/12.5MP), read,
//   validate, autoOrient, icc? transform to srgbProfile : non-sRGB set sRGB, resetPage, strip, depth 8.
// convert single: resizeConversion fit-inside Lanczos; prepareOutput avif: quality ?? 85, no lossless/speed.
// verifyOutput: identify(bytes)==='avif'.
// Equivalence: Node x86 magick.wasm (browser variant bytes); sharp only measures in Node.
// Fixture: REAL repo fixture copied, never fabricated: tests/fixtures/image-tools/still.heic
// (514 B, 48x24). Also probe phone-size.heic read-only characteristics (no AVIF bytes asserted there beyond mirror).
const stillSrc = fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url));
const destDir = fileURLToPath(new URL('../../tests/fixtures/examples/heic-to-avif', import.meta.url));
await mkdir(destDir, { recursive: true });
await copyFile(stillSrc, fileURLToPath(new URL('../../tests/fixtures/examples/heic-to-avif/still.heic', import.meta.url)));
const still = new Uint8Array(await readFile(stillSrc));
const copied = new Uint8Array(await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/heic-to-avif/still.heic', import.meta.url))));
console.log('still.heic bytes', still.length, 'sha256', createHash('sha256').update(still).digest('hex'), 'copyEqual', Buffer.from(still).equals(Buffer.from(copied)));
const phone = new Uint8Array(await readFile(fileURLToPath(new URL('../../tests/fixtures/image-tools/phone-size.heic', import.meta.url))));
console.log('phone-size.heic bytes', phone.length, 'sha256', createHash('sha256').update(phone).digest('hex'));

// srgb profile bytes from repo source (same base64 string image-codecs.ts decodes via atob)
const srgbText = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbB64 = srgbText.match(/"([^"]+)"/)[1];
const srgbProfileBytes = new Uint8Array(Buffer.from(srgbB64, 'base64'));
console.log('srgbProfile bytes', srgbProfileBytes.length);

// identify mirror (full relevant logic from image-codecs.ts isoFormat + identify entry)
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // PNG/JPG/etc branches omitted except isoFormat fallthrough relevant here; still call isoFormat logic:
  return isoMirror(ascii, bytes.length, view);
}
function isoMirror(ascii, size, view) {
  if (size < 16 || ascii(4, 4) !== 'ftyp') return undefined;
  const end = view.getUint32(0);
  if (end < 16 || end > Math.min(4096, size)) return undefined;
  const brands = [ascii(8, 4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
  console.log('  brands', JSON.stringify(brands));
  if (brands.some((b) => ['avis', 'hevc', 'hevx', 'msf1'].includes(b))) throw new Error('sequence');
  if (brands.includes('avif')) return 'avif';
  if (brands.some((b) => ['heic', 'heix', 'heim', 'heis', 'hevm', 'hevs'].includes(b))) return 'heic';
  return undefined;
}
console.log('identifyMirror(still) =', identifyMirror(still));
console.log('identifyMirror(phone) =', identifyMirror(phone));
for (const seq of ['avis', 'hevc', 'hevx', 'msf1']) {
  const b = Uint8Array.from(still); const s = Buffer.from(b); s.write(seq, 8, 'ascii');
  try { console.log(`identifyMirror(patched ${seq} major) =`, identifyMirror(new Uint8Array(s))); }
  catch (e) { console.log(`identifyMirror(patched ${seq} major) threw '${e.message}'`); }
}
for (const stillBrand of ['heic', 'heix', 'heim', 'heis', 'hevm', 'hevs']) {
  const buf = Buffer.from(Uint8Array.from(still)); buf.write(stillBrand, 8, 'ascii');
  // note compat still contains 'heic' at end, so major patch alone not isolating; report honestly
  try { console.log(`patched major ${stillBrand} (compat still has heic) =`, identifyMirror(new Uint8Array(buf))); } catch (e) { console.log(`patched major ${stillBrand} threw ${e.message}`); }
}
// mif1-only: patch major AND compat heic word (last brand) to mif1/xxxx
{
  const buf = Buffer.from(Uint8Array.from(still));
  buf.write('mif1', 8, 'ascii');
  // compat brands offsets 16,20,24,28,32: last is 'heic' at 32
  console.log('  ftyp compat before', buf.subarray(16, 36).toString('ascii'));
  buf.write('xxxx', 32, 'ascii');
  try { console.log('identifyMirror(mif1 major, no heic/avif compat) =', identifyMirror(new Uint8Array(buf))); } catch (e) { console.log('mif1-only threw', e.message); }
}
console.log("identifyMirror('not a heic file at all') =", identifyMirror(new Uint8Array(Buffer.from('not a heic file at all'))));

// magick x86
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  let p = images[0];
  console.log(`${label} ping: len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha}`);
  if (p.width < 1 || p.height < 1 || p.width > 4096 || p.height > 4096 || p.width * p.height > 12_500_000) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    const before = `${image.width}x${image.height} orient=${String(image.orientation ?? 'n/a')}`;
    try { image.autoOrient(); } catch {}
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) { console.log(`${label} icc present -> transformColorSpace(sRGB profile)`); image.transformColorSpace(new ColorProfile(srgbProfileBytes)); }
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no icc`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=[${image.profileNames}]`);
  }
  p = images[0];
  return images;
}
function pngTransport(image) { let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); }); return out; }
function convertMirror(images, label, { width, quality } = {}) {
  const image = images[0];
  if (width !== undefined) {
    const scale = width / image.width;
    const tw = Math.round(image.width * scale), th = Math.round(image.height * scale);
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  image.quality = quality ?? 85;
  let out; image.write(MagickFormat.Avif, (b) => { out = Uint8Array.from(b); });
  const brands = (() => { const a = (o, s) => Buffer.from(out.subarray(o, o + s)).toString('ascii'); const v = new DataView(out.buffer, out.byteOffset, out.byteLength); const end = v.getUint32(0); const bs = [a(8, 4)]; for (let off = 16; off + 4 <= end; off += 4) bs.push(a(off, 4)); return bs; })();
  console.log(`${label} AVIF bytes=${out.length} major=${Buffer.from(out.subarray(8, 12)).toString('ascii')} brands=${JSON.stringify(brands)}`);
  return out;
}
async function rawPixels(bytes) {
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  return { info: d.info, px, data: d.data };
}
async function describe(label, avifBytes, heicPx, W, H) {
  const meta = await sharp(avifBytes).metadata();
  console.log(`${label} sharp: mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space}`);
  const r = await rawPixels(avifBytes);
  if (r.info.width === W && r.info.height === H) {
    let max = 0, sum = 0, n = 0, maxA = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = heicPx(x, y), g = r.px(x, y);
      for (let c = 0; c < 3; c++) { const d = Math.abs(s[c] - g[c]); if (d > max) max = d; sum += d; n++; }
      maxA = Math.max(maxA, Math.abs(s[3] - g[3]));
    }
    console.log(`${label} deviation vs HEIC-decoded mirror: maxAbsRGB=${max} meanAbsRGB=${(sum / n).toFixed(3)} maxAbsAlpha=${maxA}`);
  }
  return r;
}

// Case A default
{
  const images = readMirror(still, 'A-still');
  const png = pngTransport(images[0]);
  const pd = await rawPixels(png);
  console.log(`A decoded(via PNG, after strip/depth8) ${pd.info.width}x${pd.info.height} (8,12)=[${pd.px(8, 12)}] (40,12)=[${pd.px(40, 12)}] (0,0)=[${pd.px(0, 0)}] (24,12)=[${pd.px(24, 12)}]`);
  // note png write AFTER readMirror mutations but before encode; resetPage/strip already applied - pixels same
  const avif = convertMirror(images, 'A-default85');
  await writeFile(fileURLToPath(new URL('./still-default85.avif', import.meta.url)), avif);
  const r = await describe('A-default85', avif, pd.px, 48, 24);
  for (const [x, y] of [[0, 0], [8, 12], [24, 12], [40, 12], [47, 23]]) console.log(`A pixel ${x},${y} heic=[${pd.px(x, y)}] avif=[${r.px(x, y)}]`);
  images.dispose();
}
// Case B width 24
{
  const images = readMirror(still, 'B-still');
  const avif = convertMirror(images, 'B-w24-q85', { width: 24 });
  await writeFile(fileURLToPath(new URL('./still-w24.avif', import.meta.url)), avif);
  const r = await describe('B-w24', avif, () => [0, 0, 0, 255], 48, 24); // dims differ, deviation skipped
  console.log(`B pixels (4,6)=[${r.px(4, 6)}] (20,6)=[${r.px(20, 6)}]`);
  images.dispose();
}
// Case C/D quality 100, 50
for (const q of [100, 50]) {
  const images = readMirror(still, `Q${q}`);
  const png = pngTransport(images[0]); const pd = await rawPixels(png);
  const avif = convertMirror(images, `Q${q}`, { quality: q });
  await writeFile(fileURLToPath(new URL(`./still-q${q}.avif`, import.meta.url)), avif);
  const r = await describe(`Q${q}`, avif, pd.px, 48, 24);
  console.log(`Q${q} pixel (8,12) heic=[${pd.px(8, 12)}] avif=[${r.px(8, 12)}]`);
  images.dispose();
}
// Case phone-size mirror read (characteristics only; do not encode huge? encode default to measure too)
{
  try {
    const images = readMirror(phone, 'P-phone');
    const img = images[0];
    console.log(`P after mirror: ${img.width}x${img.height} depth=${img.depth} hasAlpha=${img.hasAlpha}`);
    const avif = convertMirror(images, 'P-phone-default85');
    const meta = await sharp(avif).metadata();
    console.log(`P-phone AVIF bytes=${avif.length} meta ${meta.width}x${meta.height} mediaType=${meta.mediaType} hasAlpha=${meta.hasAlpha} exif=${meta.exif ? 'present' : 'absent'} icc=${meta.icc ? 'present' : 'absent'}`);
    await writeFile(fileURLToPath(new URL('./phone-default85.avif', import.meta.url)), avif);
    images.dispose();
  } catch (e) { console.log('P-phone threw:', String(e?.message ?? e).slice(0, 400)); }
}
// corrupt
{
  const corrupt = Buffer.from('not a heic file at all........');
  try { const im = readMirror(new Uint8Array(corrupt), 'G-corrupt'); im.dispose(); console.log('G unexpectedly ok'); }
  catch (e) { console.log('G-corrupt threw:', String(e?.message ?? e).slice(0, 300)); }
}
console.log('done');
