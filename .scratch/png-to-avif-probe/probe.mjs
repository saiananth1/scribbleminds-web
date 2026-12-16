import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for png->avif (conversionDefinition('png','avif')):
// identify(): PNG signature 89 50 4E 47 0D 0A 1A 0A (lines 146-155), then walk chunks from offset 8:
//   length = BE u32, type ascii; 'acTL' BEFORE any IDAT -> throw Error('sequence'); first 'IDAT' -> 'png';
//   end of buffer without IDAT -> undefined (not png). Length < 12 -> undefined.
// worker (image-worker.ts): from !== expected('png') -> variantError(...) ?? 'invalid';
//   variantError has no png branch (only psd/tga/tiff surveys) -> 'invalid' for png mismatches.
// readImages(): MagickReadSettings{format:Png, frameCount:1} (animated only for gif/webp);
//   ping; validateFrames (1..4096 px/side, canvas <=12_500_000 px, <=48 frames implied by length 1);
//   read; validateFrames again; per image: autoOrient(); icc profile present?
//   transformColorSpace(sRGB) : colorSpace!==sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image: resizeConversion (fit-inside Lanczos, fields 1..4096 int or 'settings');
//   encode -> prepareOutput(avif): image.quality = quality ?? 85  (NO speed define, NO lossless branch
//   for AVIF in code; contrast webp lossless/method defined just below it in the same function).
//   write(MagickFormat.Avif) with verifyOutput: identify(bytes) must === 'avif' (ftyp brand check).
// Output name/meta (process-image.ts): base = name minus final extension, [/\\\x00-\x1f] -> '_', trim,
//   empty -> 'image'; filename = base + '.avif' (no suffix for plain conversion).
// Equivalence limits: Node uses the repo x86 magick.wasm bytes with initializeImageMagick (the browser
//   variant, as in image-worker.ts via URL). sharp only builds/measures PNG fixtures and decodes outputs
//   in Node; it is not in the browser path. Browser pixel agreement within the tolerances logged here is
//   asserted by tests/png-to-avif-landing.spec.ts, not proven here. AVIF encode byte counts are probe
//   measurements, not a promise for every runtime/image. Deviation is measured against the pixels sharp
//   decodes from each fixture PNG (for the 8-bit fixtures those equal the authored values).

const W = 64, H = 32;
const FIXDIR = fileURLToPath(new URL('../../tests/fixtures/examples/png-to-avif', import.meta.url));
await mkdir(FIXDIR, { recursive: true });
await mkdir(fileURLToPath(new URL('.', import.meta.url)), { recursive: true });

// ---------- authored pixel functions ----------
// bandsRGBA: four 16px bands, alpha 255 / 0 / 128 / 255 (fully transparent band carries RGB 10,20,30)
const bandsRGBA = (x) =>
  x < 16 ? [220, 36, 34, 255]
  : x < 32 ? [10, 20, 30, 0]
  : x < 48 ? [36, 180, 90, 128]
  : [240, 200, 40, 255];
// paletteBands: opaque version of four distinct colours (palette entries)
const paletteBands = (x) =>
  x < 16 ? [220, 36, 34]
  : x < 32 ? [34, 84, 220]
  : x < 48 ? [36, 180, 90]
  : [240, 200, 40];
// grayBands: four gray levels
const grayBands = (x) => x < 16 ? 40 : x < 32 ? 110 : x < 48 ? 180 : 230;

function rawBuffer(fn, channels) {
  const buf = Buffer.alloc(W * H * channels);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = fn(x, y);
    const o = (y * W + x) * channels;
    for (let c = 0; c < channels; c++) buf[o + c] = Array.isArray(v) ? v[c] : v;
  }
  return buf;
}
function pngChunks(buf) {
  const out = []; let o = 8;
  while (o + 12 <= buf.length) {
    const len = buf.readUInt32BE(o);
    out.push(`${buf.subarray(o + 4, o + 8).toString('ascii')}(${len})`);
    o += 12 + len;
    if (out[out.length - 1].startsWith('IEND')) break;
  }
  return out.join(' ');
}
function ihdrInfo(buf, label) {
  console.log(`${label}: bytes=${buf.length} sig=${buf.subarray(0, 8).toString('hex')} w=${buf.readUInt32BE(16)} h=${buf.readUInt32BE(20)} bitDepth=${buf[24]} colorType=${buf[25]} interlace=${buf[28]} chunks=[${pngChunks(buf)}]`);
}

// ---------- fixtures via sharp ----------
const bandsPng = await sharp(rawBuffer(bandsRGBA, 4), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
ihdrInfo(bandsPng, 'bands.png (RGBA authored)');
await writeFile(`${FIXDIR}/bands.png`, bandsPng);

let palettePng;
try {
  palettePng = await sharp(rawBuffer(paletteBands, 3), { raw: { width: W, height: H, channels: 3 } })
    .png({ palette: true, colors: 16, compressionLevel: 9 }).toBuffer();
} catch (e) { console.log('palette build threw', String(e).slice(0, 200)); }
if (palettePng) {
  ihdrInfo(palettePng, 'palette.png (palette:true)');
  await writeFile(`${FIXDIR}/palette.png`, palettePng);
}

const grayPng = await sharp(rawBuffer(grayBands, 1), { raw: { width: W, height: H, channels: 1 } })
  .toColourspace('b-w').png().toBuffer(); // IHDR colour type 0 (true grayscale); plain/greyscale() came out colour type 2
ihdrInfo(grayPng, 'gray.png (greyscale)');
await writeFile(`${FIXDIR}/gray.png`, grayPng);

// interlaced attempt (sharp png option may or may not exist; log resulting IHDR interlace byte)
let interlacedPng;
for (const opts of [{ interlaced: true }, { progressive: true }]) {
  try {
    const b = await sharp(rawBuffer(bandsRGBA, 4), { raw: { width: W, height: H, channels: 4 } }).png(opts).toBuffer();
    ihdrInfo(b, `interlace-attempt ${JSON.stringify(opts)}`);
    if (b[28] === 1) { interlacedPng = b; break; }
  } catch (e) { console.log(`interlace-attempt ${JSON.stringify(opts)} threw`, String(e?.message ?? e).slice(0, 200)); }
}
console.log('interlacedPNG obtained:', !!interlacedPng);
if (interlacedPng) await writeFile(fileURLToPath(new URL('./bands-interlaced.png', import.meta.url)), interlacedPng);

// ---------- CRC32 + chunk injection helpers (eXIf orientation, acTL) ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function insertBefore(buf, targetType, chunk, afterFirst = false) {
  let o = 8;
  while (o + 12 <= buf.length) {
    const len = buf.readUInt32BE(o);
    const type = buf.subarray(o + 4, o + 8).toString('ascii');
    if (type === targetType && (!afterFirst || o > 8)) return Buffer.concat([buf.subarray(0, o), chunk, buf.subarray(o)]);
    o += 12 + len;
  }
  throw new Error(`chunk ${targetType} not found`);
}
// eXIf payload: TIFF header + IFD0 with Orientation (tag 0x0112, SHORT, count 1, value)
function exifPayload(orientation) {
  const b = Buffer.alloc(26);
  b.write('II', 0, 'ascii'); b.writeUInt16LE(42, 2); b.writeUInt32LE(8, 4);
  b.writeUInt16LE(1, 8); // entry count
  b.writeUInt16LE(0x0112, 10); b.writeUInt16LE(3, 12); b.writeUInt32LE(1, 14); b.writeUInt16LE(orientation, 18);
  b.writeUInt32LE(0, 22); // next IFD
  return b;
}
const exifPng = insertBefore(bandsPng, 'IDAT', makeChunk('eXIf', exifPayload(6)));
ihdrInfo(exifPng, 'bands-eXIf6.png (probe only)');
await writeFile(fileURLToPath(new URL('./bands-exif6.png', import.meta.url)), exifPng);

// acTL-only APNG-like bytes (for identify mirror + possible browser refusal recipe)
const actlData = Buffer.alloc(8); actlData.writeUInt32BE(2, 0); actlData.writeUInt32BE(0, 4);
const apngLike = insertBefore(bandsPng, 'IDAT', makeChunk('acTL', actlData));
ihdrInfo(apngLike, 'bands-acTL.png (probe only)');
await writeFile(fileURLToPath(new URL('./bands-actl.png', import.meta.url)), apngLike);

// ---------- code mirrors ----------
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset);
      const type = ascii(offset + 4, 4);
      if (type === 'acTL') throw new Error('sequence');
      if (type === 'IDAT') return 'png';
      offset += 12 + length;
    }
    return undefined;
  }
  return undefined;
}
function isoBrandMirror(bytes) {
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  if (bytes.length < 16 || ascii(4, 4) !== 'ftyp') return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = view.getUint32(0);
  const brands = [ascii(8, 4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
  return brands;
}
for (const [label, bytes] of [
  ['bands', bandsPng], ['palette', palettePng], ['gray', grayPng],
  ['text', Buffer.from('not a png file at all')],
  ['png-sig-no-IDAT', Buffer.concat([bandsPng.subarray(0, 8), Buffer.from([0, 0, 0, 0]), Buffer.from('IHDR'), Buffer.alloc(13), Buffer.alloc(4)])],
]) {
  try { console.log(`identifyMirror(${label}) =`, identifyMirror(new Uint8Array(bytes))); }
  catch (e) { console.log(`identifyMirror(${label}) threw`, e.message); }
}
try { console.log('identifyMirror(acTL-like) =', identifyMirror(new Uint8Array(apngLike))); }
catch (e) { console.log('identifyMirror(acTL-like) threw', e.message); }
try { console.log('identifyMirror(eXIf6) =', identifyMirror(new Uint8Array(exifPng))); }
catch (e) { console.log('identifyMirror(eXIf6) threw', e.message); }

// ---------- decoded-PNG reference pixels via sharp ----------
async function decodedPixels(pngBuf) {
  const d = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  return { info: d.info, px };
}
const bandsRef = await decodedPixels(bandsPng);
console.log(`bands decoded via sharp: ${bandsRef.info.width}x${bandsRef.info.height} ch=${bandsRef.info.channels} (8,16)=[${bandsRef.px(8, 16)}] (24,16)=[${bandsRef.px(24, 16)}] (40,16)=[${bandsRef.px(40, 16)}] (56,16)=[${bandsRef.px(56, 16)}]`);
const paletteRef = palettePng ? await decodedPixels(palettePng) : null;
if (paletteRef) console.log(`palette decoded via sharp: (8,16)=[${paletteRef.px(8, 16)}] (24,16)=[${paletteRef.px(24, 16)}] (40,16)=[${paletteRef.px(40, 16)}] (56,16)=[${paletteRef.px(56, 16)}] paletteMeta=${JSON.stringify(await sharp(palettePng).metadata().then(m => ({ space: m.space, depth: m.depth })))}`);
const grayRef = await decodedPixels(grayPng);
console.log(`gray decoded via sharp: (8,16)=[${grayRef.px(8, 16)}] (24,16)=[${grayRef.px(24, 16)}] (40,16)=[${grayRef.px(40, 16)}] (56,16)=[${grayRef.px(56, 16)}]`);
if (interlacedPng) {
  const r = await decodedPixels(interlacedPng);
  console.log(`interlaced decoded via sharp: (8,16)=[${r.px(8, 16)}] (40,16)=[${r.px(40, 16)}] equals-authored=${[8, 24, 40, 56].every(x => JSON.stringify(r.px(x, 16)) === JSON.stringify(bandsRGBA(x)))}`);
}

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping: len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha} format=${String(p.format)}`);
  if (p.width < 1 || p.height < 1 || p.width > 4096 || p.height > 4096 || p.width * p.height > 12_500_000) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    const before = `${image.width}x${image.height}`;
    console.log(`${label} pre-autoOrient profiles=[${image.profileNames}] orientation=${String(image.orientation)}`);
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height} orientation=${String(image.orientation)}`);
    if (image.profileNames.includes('icc')) console.log(`${label} icc present: code transforms to sRGB profile`);
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no icc profile`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=[${image.profileNames}]`);
  }
  return images;
}
function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  image.quality = quality ?? 85;
  console.log(`${label} quality set to ${image.quality}`);
  let out;
  image.write(MagickFormat.Avif, (b) => { out = Uint8Array.from(b); });
  console.log(`${label} verifyOutput brand check: ftyp brands=${JSON.stringify(isoBrandMirror(out))} -> identify 'avif' = ${isoBrandMirror(out)?.includes('avif')}`);
  return out;
}
function pngTransport(image) {
  let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); }); return out;
}
async function describeAvif(bytes, label, ref, srcW = W, srcH = H) {
  console.log(`${label} AVIF bytes=${bytes.length} brand@8=${Buffer.from(bytes.subarray(8, 12)).toString('ascii')}`);
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space} depth=${meta.depth}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  if (d.info.width === srcW && d.info.height === srcH && ref) {
    let maxRgb = 0, sumRgb = 0, n = 0, maxAlpha = 0, maxRgbOpaque = 0, sumOpaque = 0, nOpaque = 0, maxRgbTransp = 0;
    for (let y = 0; y < srcH; y++) for (let x = 0; x < srcW; x++) {
      const src = ref.px(x, y), got = px(x, y);
      for (let c = 0; c < 3; c++) {
        const diff = Math.abs(src[c] - got[c]);
        if (diff > maxRgb) maxRgb = diff; sumRgb += diff; n++;
        if (src[3] === 0) { if (diff > maxRgbTransp) maxRgbTransp = diff; }
        else { if (diff > maxRgbOpaque) maxRgbOpaque = diff; if (src[3] === 255) { sumOpaque += diff; nOpaque++; } }
      }
      maxAlpha = Math.max(maxAlpha, Math.abs(src[3] - got[3]));
    }
    console.log(`${label} deviation vs decoded PNG: maxAbsRGB=${maxRgb} meanAbsRGB=${(sumRgb / n).toFixed(3)} maxAbsRGB(alpha=255)=${maxRgbOpaque} meanAbsRGB(alpha=255)=${nOpaque ? (sumOpaque / nOpaque).toFixed(3) : 'n/a'} maxAbsRGB(alpha=0)=${maxRgbTransp} maxAbsAlpha=${maxAlpha}`);
  }
  return { meta, px, raw: d };
}
async function decodedViaMagick(bytes, label) {
  const images = readMirror(new Uint8Array(bytes), label);
  const png = pngTransport(images[0]);
  const r = await decodedPixels(Buffer.from(png));
  console.log(`${label} decoded(via Magick PNG transport): (8,16)=[${r.px(8, 16)}] (24,16)=[${r.px(24, 16)}] (40,16)=[${r.px(40, 16)}] (56,16)=[${r.px(56, 16)}]`);
  return images;
}

// ---------- case A: bands RGBA default (blank quality = 85) ----------
{
  const images = await decodedViaMagick(bandsPng, 'A-bands');
  const avif = convertMirror(images, 'A-default85');
  await writeFile(fileURLToPath(new URL('./bands.avif', import.meta.url)), avif);
  const r = await describeAvif(avif, 'A-default85', bandsRef);
  for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 16], [15, 16], [16, 16], [31, 16], [32, 16], [47, 16], [48, 16]]) {
    console.log(`A-default85 pixel ${x},${y} decodedPNG=[${bandsRef.px(x, y)}] got=[${r.px(x, y)}]`);
  }
  images.dispose();
}
// ---------- case B: width 32 fit ----------
{
  const images = readMirror(new Uint8Array(bandsPng), 'B-bands');
  const avif = convertMirror(images, 'B-w32-q85', { width: 32 });
  const r = await describeAvif(avif, 'B-w32-q85', null);
  for (const [x, y] of [[4, 8], [12, 8], [20, 8], [28, 8]]) console.log(`B-w32 pixel ${x},${y} got=[${r.px(x, y)}]`);
  images.dispose();
}
// ---------- case C/D: quality 100 and 50 ----------
for (const q of [100, 50]) {
  const images = readMirror(new Uint8Array(bandsPng), `Q${q}`);
  const avif = convertMirror(images, `Q${q}`, { quality: q });
  await writeFile(fileURLToPath(new URL(`./bands-q${q}.avif`, import.meta.url)), avif);
  const r = await describeAvif(avif, `Q${q}`, bandsRef);
  for (const [x, y] of [[8, 16], [40, 16], [56, 16]]) console.log(`Q${q} pixel ${x},${y} decodedPNG=[${bandsRef.px(x, y)}] got=[${r.px(x, y)}]`);
  images.dispose();
}
// ---------- case E: palette PNG ----------
if (palettePng) {
  const images = await decodedViaMagick(palettePng, 'E-palette');
  const avif = convertMirror(images, 'E-palette-default85');
  await writeFile(fileURLToPath(new URL('./palette.avif', import.meta.url)), avif);
  await describeAvif(avif, 'E-palette-default85', paletteRef);
  images.dispose();
}
// ---------- case F: grayscale PNG ----------
{
  const images = await decodedViaMagick(grayPng, 'F-gray');
  const avif = convertMirror(images, 'F-gray-default85');
  await writeFile(fileURLToPath(new URL('./gray.avif', import.meta.url)), avif);
  const r = await describeAvif(avif, 'F-gray-default85', grayRef);
  for (const x of [8, 24, 40, 56]) console.log(`F-gray pixel ${x},16 decodedPNG=[${grayRef.px(x, 16)}] got=[${r.px(x, 16)}]`);
  images.dispose();
}
// ---------- case G: interlaced PNG (only if sharp produced one) ----------
if (interlacedPng) {
  const images = await decodedViaMagick(interlacedPng, 'G-interlaced');
  const avif = convertMirror(images, 'G-interlaced-default85');
  await describeAvif(avif, 'G-interlaced-default85', bandsRef);
  images.dispose();
} else console.log('G-interlaced skipped: sharp did not produce an interlaced PNG');
// ---------- case H: eXIf orientation 6 ----------
{
  const images = readMirror(new Uint8Array(exifPng), 'H-exif6');
  const png = pngTransport(images[0]);
  const r = await decodedPixels(Buffer.from(png));
  console.log(`H-exif6 decoded(via PNG transport) dims=${r.info.width}x${r.info.height}`);
  images.dispose();
}
// ---------- case I: corrupt IDAT (valid signature + IDAT chunk, garbage payload) ----------
{
  const corrupt = Buffer.from(bandsPng);
  // flip bytes inside the IDAT data region
  let o = 8; let idatOff = -1, idatLen = 0;
  while (o + 12 <= corrupt.length) {
    const len = corrupt.readUInt32BE(o);
    if (corrupt.subarray(o + 4, o + 8).toString('ascii') === 'IDAT') { idatOff = o + 8; idatLen = len; break; }
    o += 12 + len;
  }
  for (let i = 0; i < Math.min(idatLen, 24); i++) corrupt[idatOff + i] ^= 0xff;
  try { console.log('I-corrupt identifyMirror =', identifyMirror(new Uint8Array(corrupt))); }
  catch (e) { console.log('I-corrupt identifyMirror threw', e.message); }
  try {
    const images = readMirror(new Uint8Array(corrupt), 'I-corrupt');
    images.dispose();
    console.log('I-corrupt readMirror unexpectedly succeeded');
  } catch (e) { console.log('I-corrupt readMirror threw:', String(e?.message ?? e).slice(0, 300)); }
}
// ---------- case J: APNG-like through readMirror (identify would throw 'sequence' first in worker) ----------
{
  try {
    const images = readMirror(new Uint8Array(apngLike), 'J-actl');
    const avif = convertMirror(images, 'J-actl-sync');
    console.log('J-actl bytes', avif?.length);
    images.dispose();
  } catch (e) { console.log('J-actl readMirror threw:', String(e?.message ?? e).slice(0, 300)); }
}
// ---------- output-name mirror (process-image.ts line 125) ----------
for (const name of ['photo.png', 'my.photo.PNG', '.png', 'a/b\\c.png', '  spaced .png']) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[/\\\x00-\x1f]/g, '_').trim() || 'image';
  console.log(`outputName(${JSON.stringify(name)}) = ${base}.avif`);
}

console.log('done');
