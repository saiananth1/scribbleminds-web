import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImage, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts + image-worker.ts for tiff->avif
// (conversionDefinition('tiff','avif'), definition.ts; processor.ts imageProcessor({from:'tiff',to:'avif'})):
// identify(): PNG/JPG/BMP branches, then TIFF branch (code line ~166): II*\0 or MM\0*; 'CR\x02\x00' at
//   offset 8 => 'cr2'; else reads IFD0 ONLY: tag 50706 => 'dng'; tag 262 value === 2 => 'tiff', else
//   undefined. BitsPerSample is NOT consulted by identify.
// worker: from !== expected('tiff') => throw variantError(bytes, expected, filename) ?? 'invalid'.
// variantError(): surveyTiff walks ALL IFDs (up to 1000): photometric = tag 262 of the LAST page seen,
//   maxBitsPerSample = max of tag 258 across pages; tiff && (photometric !== undefined && !== 2 ||
//   maxBitsPerSample > 8) => 'tiffVariant' ("Only 8-bit RGB or RGBA TIFF files are supported...").
// readImages(bytes,'tiff'): MagickReadSettings{format:Tiff, frameCount:1} (animated=false for tiff);
//   ping; validateFrames: images[0].depth > 8 => 'tiffVariant', dims 1..4096/side and <=12.5MP else
//   'dimensions'; read; validate again; autoOrient(); icc profile? transform to sRGB : non-sRGB set
//   sRGB; resetPage(); strip(); depth=8.
// convert(): single-image branch (images.length===1 after frameCount:1): resizeConversion(images[0])
//   fit-inside Lanczos; encode images[0]; prepareOutput(avif): image.quality = quality ?? 85 ONLY
//   (no speed define, no lossless branch for AVIF). verifyOutput: identify(out)==='avif' (ftyp brand).
// worker reply adds pageCount = countTiffPages(bytes) ?? 1 (survey over all IFDs); process-image.ts
//   adds note "Exported page 1 of N — extra pages were omitted." when from==='tiff' && pageCount>1.
// Equivalence limits: Node uses the repo x86 magick.wasm bytes with initializeImageMagick (same build
//   the browser worker loads via URL). sharp only generates/decodes fixtures and measures outputs in
//   Node; Browser-vs-Node pixel agreement within logged tolerances is asserted by
//   tests/tiff-to-avif-landing.spec.ts, not proven here. AVIF byte counts are probe measurements.

const W = 64, H = 32;
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
await mkdir(here('../../tests/fixtures/examples/tiff-to-avif'), { recursive: true });

// ---------- logical source pictures ----------
const bandsRGB = (x, y) =>
  x < 16 ? [220, 36, 34] :
  x < 32 ? [34, 84, 220] :
  x < 48 ? [36, 180, 90] :
  y < 16 ? [240, 200, 40] : [30, 30, 34];
const bandsRGBA = (x, y) => [...bandsRGB(x, y), x < 16 ? 255 : x < 32 ? 0 : x < 48 ? 128 : 255];
const grayVals = (x, y) => x < 16 ? 40 : x < 32 ? 120 : x < 48 ? 200 : y < 16 ? 240 : 30;

function rawBuf(channels, fn) {
  const b = Buffer.alloc(W * H * channels);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) fn(x, y).forEach((c, i) => { b[(y * W + x) * channels + i] = c; });
  return b;
}

// ---------- minimal TIFF tag reader (for logging + fixture asserts in the spec) ----------
function tiffPages(bytes) {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = buf.readUInt32BE(0) === 0x49492a00;
  const rs = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const rl = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  const pages = [];
  let next = rl(4);
  while (next >= 8 && next + 2 <= buf.length && pages.length < 10) {
    const count = rs(next);
    const tags = {};
    for (let e = next + 2; e < next + 2 + count * 12; e += 12) {
      const tag = rs(e), type = rs(e + 2), total = rl(e + 4);
      let v;
      if (type === 3) v = total <= 2 ? [rs(e + 8), rs(e + 10)].slice(0, total) : Array.from({ length: total }, (_, i) => rs(rl(e + 8) + i * 2));
      else if (type === 4) v = [rl(e + 8)];
      else if (type === 1) v = [buf.readUInt8(e + 8)];
      else v = `type${type}x${total}`;
      (tags[tag] ??= []).push(v);
    }
    pages.push(tags);
    next = rl(next + 2 + count * 12);
    if (!next) break;
  }
  return pages;
}
const t262 = (p) => p[262]?.[0]?.[0], t258 = (p) => p[258]?.[0], t277 = (p) => p[277]?.[0]?.[0], t259 = (p) => p[259]?.[0]?.[0];
function logTags(label, bytes) {
  const pages = tiffPages(bytes);
  pages.forEach((p, i) => console.log(`${label} IFD${i + 1}: W=${p[256]?.[0]?.[0]} H=${p[257]?.[0]?.[0]} Bits=${JSON.stringify(t258(p))} Compression=${t259(p)} Photometric=${t262(p)} Samples=${t277(p)} Planar=${p[284]?.[0]?.[0]} Predictor=${p[317]?.[0]?.[0]} ExtraSamples=${JSON.stringify(p[338]?.[0])} ColormapCount=${p[320]?.[0]?.length}`));
  console.log(`${label} pages=${pages.length} bytes=${bytes.length}`);
  return pages;
}

// ---------- mirrors of the classifier ----------
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset); const type = ascii(offset + 4, 4);
      if (type === 'acTL') throw new Error('sequence');
      if (type === 'IDAT') return 'png';
      offset += 12 + length;
    }
    return undefined;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (ascii(0, 2) === 'BM' && bytes.length > 54) return 'bmp';
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    if (ascii(8, 4) === 'CR\x02\x00') return 'cr2';
    const ifd = view.getUint32(4, littleEndian);
    if (ifd > bytes.length - 2) return undefined;
    const count = view.getUint16(ifd, littleEndian);
    if (ifd + 2 + count * 12 > bytes.length) return undefined;
    let tiffRgb = false;
    for (let index = ifd + 2; index < ifd + 2 + count * 12; index += 12) {
      const tag = view.getUint16(index, littleEndian);
      if (tag === 50706) return 'dng';
      if (tag === 262) tiffRgb = view.getUint16(index + 8, littleEndian) === 2;
    }
    return tiffRgb ? 'tiff' : undefined;
  }
  if (bytes.length < 16 || ascii(4, 4) !== 'ftyp') return undefined;
  const end = view.getUint32(0);
  const brands = [ascii(8, 4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
  if (brands.some((b) => ['avis', 'hevc', 'hevx', 'msf1'].includes(b))) throw new Error('sequence');
  if (brands.includes('avif')) return 'avif';
  return undefined;
}

function surveyTiffMirror(bytes) {
  if (bytes.length < 10) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (!littleEndian && view.getUint32(0) !== 0x4d4d002a) return undefined;
  const readShort = (o) => view.getUint16(o, littleEndian);
  const readLong = (o) => view.getUint32(o, littleEndian);
  let next = readLong(4); let pages = 0; let photometric; let maxBitsPerSample = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 1000) {
    const count = readShort(next); const entriesEnd = next + 2 + count * 12;
    if (entriesEnd + 4 > bytes.length) return undefined;
    pages += 1;
    for (let entry = next + 2; entry < entriesEnd; entry += 12) {
      const tag = readShort(entry);
      if (tag !== 258 && tag !== 262) continue;
      const type = readShort(entry + 2); const total = readLong(entry + 4);
      if (total < 1 || total > 8) continue;
      let values = [];
      if (type === 3 && total <= 2) values = [readShort(entry + 8), readShort(entry + 10)].slice(0, total);
      else if (type === 4 && total === 1) values = [readLong(entry + 8)];
      else if (type === 3) { const at = readLong(entry + 8); if (at + total * 2 > bytes.length) continue; for (let i = 0; i < total; i++) values.push(readShort(at + i * 2)); }
      else continue;
      if (tag === 262) photometric = values[0]; else maxBitsPerSample = Math.max(maxBitsPerSample, ...values);
    }
    next = readLong(entriesEnd);
    if (next === 0) break;
  }
  return pages > 0 ? { pages, photometric, maxBitsPerSample } : undefined;
}

function variantErrorMirror(bytes) {
  const tiff = surveyTiffMirror(bytes);
  if (tiff && ((tiff.photometric !== undefined && tiff.photometric !== 2) || tiff.maxBitsPerSample > 8)) return 'tiffVariant';
  return undefined;
}

function classify(label, bytes) {
  let id; try { id = identifyMirror(bytes); } catch (e) { id = `throw:${e.message}`; }
  const survey = surveyTiffMirror(bytes);
  console.log(`${label}: identify=${id} survey=${JSON.stringify(survey)} variantError=${variantErrorMirror(bytes)} (worker: from!==expected('tiff') -> variantError ?? 'invalid')`);
  return id;
}

// ---------- fixtures via sharp ----------
console.log('--- sharp fixture generation ---');
const bandsTiff = await sharp(rawBuf(3, bandsRGB), { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'deflate' }).toBuffer();
const alphaTiff = await sharp(rawBuf(4, bandsRGBA), { raw: { width: W, height: H, channels: 4 } }).tiff({ compression: 'deflate' }).toBuffer();
const grayTiff = await sharp(rawBuf(3, bandsRGB), { raw: { width: W, height: H, channels: 3 } }).toColourspace('b-w').tiff({ compression: 'deflate' }).toBuffer();
console.log('sharp note: sharp tiff compression options are deflate/lzw/none/... (no "zip" string); deflate writes Compression=8.');
console.log('sharp note: toColourspace("b-w") is the sharp path that yields a 1-sample Photometric=1 TIFF; plain grayscale() still writes RGB.');
logTags('bands.tiff(sharp deflate RGB)', bandsTiff);
logTags('alpha.tiff(sharp deflate RGBA)', alphaTiff);
logTags('gray.tiff(sharp deflate b-w)', grayTiff);
classify('bands.tiff', bandsTiff); classify('alpha.tiff', alphaTiff); classify('gray.tiff', grayTiff);
console.log('gray.tiff sharp meta', JSON.stringify(await sharp(grayTiff).metadata()));
console.log('alpha.tiff sharp meta hasAlpha/channels', (await sharp(alphaTiff).metadata()).hasAlpha, (await sharp(alphaTiff).metadata()).channels);

// raw16 sharp bound check: bitsPerSample:16 with 8-bit input earlier produced identical 8-bit file; re-verify here off-log.
{
  const out16attempt = await sharp(rawBuf(3, bandsRGB), { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'deflate', bitsPerSample: 16 }).toBuffer();
  console.log(`sharp bitsPerSample:16 attempt with 8-bit input: bytes=${out16attempt.length} identicalToBands=${Buffer.compare(out16attempt, bandsTiff) === 0} bits=${JSON.stringify(t258(tiffPages(out16attempt)[0]))} -> sharp cannot emit the 16-bit fixture here; Magick depth-16 write used below instead.`);
}

// ---------- hand-built palette TIFF (sharp cannot write palette TIFF; this is a genuine uncompressed Class P file) ----------
const paletteColors = [[220, 36, 34], [34, 84, 220], [36, 180, 90], [240, 200, 40], [30, 30, 34]];
const paletteIndex = (x, y) => x < 16 ? 0 : x < 32 ? 1 : x < 48 ? 2 : y < 16 ? 3 : 4;
function buildPaletteTiff() {
  const tags = [
    // [tag, type (3=SHORT,4=LONG), values]
    [256, 4, [W]], [257, 4, [H]], [258, 3, [8]], [259, 3, [1]], [262, 3, [3]],
    [273, 4, [0]], [277, 3, [1]], [278, 4, [H]], [279, 4, [W * H]], [320, 3, Array(768).fill(0)],
  ];
  const headerBytes = 8, ifdBytes = 2 + tags.length * 12 + 4;
  const colormapAt = headerBytes + ifdBytes;
  const stripAt = colormapAt + 768 * 2;
  for (const [tag, , vals] of tags) {
    if (tag === 273) vals[0] = stripAt;
    if (tag === 320) { paletteColors.forEach((c, i) => { vals[i] = c[0] * 257; vals[256 + i] = c[1] * 257; vals[512 + i] = c[2] * 257; }); }
  }
  const buf = Buffer.alloc(stripAt + W * H);
  buf.write('II', 0, 'ascii'); buf.writeUInt16LE(42, 2); buf.writeUInt32LE(headerBytes, 4);
  buf.writeUInt16LE(tags.length, headerBytes);
  tags.forEach(([tag, type, vals], i) => {
    const e = headerBytes + 2 + i * 12;
    buf.writeUInt16LE(tag, e); buf.writeUInt16LE(type, e + 2); buf.writeUInt32LE(vals.length, e + 4);
    if (type === 3 && vals.length <= 2) { buf.writeUInt16LE(vals[0], e + 8); if (vals.length > 1) buf.writeUInt16LE(vals[1], e + 10); }
    else if (type === 4 && vals.length === 1) buf.writeUInt32LE(vals[0], e + 8);
    else if (type === 3) { const at = colormapAt; buf.writeUInt32LE(at, e + 8); vals.forEach((v, j) => buf.writeUInt16LE(v, at + j * 2)); }
  });
  buf.writeUInt32LE(0, headerBytes + 2 + tags.length * 12);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) buf[stripAt + y * W + x] = paletteIndex(x, y);
  return buf;
}
const paletteTiff = buildPaletteTiff();
logTags('palette.tiff(hand-built Class P, Photometric=3, ColorMap 768 SHORTs)', paletteTiff);
classify('palette.tiff', paletteTiff);
console.log('palette.tiff sharp meta (genuineness sanity, not the tool path)', JSON.stringify(await sharp(paletteTiff).metadata()));
{
  const d = await sharp(paletteTiff).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  console.log(`palette.tiff sharp-decoded pixels (8,16)=[${px(8, 16)}] (24,16)=[${px(24, 16)}] (40,16)=[${px(40, 16)}] (56,8)=[${px(56, 8)}] (56,24)=[${px(56, 24)}]`);
}

// ---------- magick ----------
const wasm = new Uint8Array(await readFile(here('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm')));
await initializeImageMagick(wasm);
console.log(`magick x86 init OK (${wasm.length} B)`);

// 16-bit RGB TIFF: genuine Magick depth-16 write from bands.tiff (sharp path proven incapable above)
const rgb16Tiff = (() => {
  const img = MagickImage.create(new Uint8Array(bandsTiff));
  img.depth = 16;
  let out; img.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
  return out;
})();
logTags('rgb16.tiff(magick depth=16 write)', rgb16Tiff);
classify('rgb16.tiff', rgb16Tiff);
console.log('rgb16.tiff sharp meta', JSON.stringify(await sharp(rgb16Tiff).metadata()));

// multi-page TIFF: page1 = bands 64x32, page2 = solid 32x16 magenta-ish, via Magick collection write
const page2Tiff = await sharp({ create: { width: 32, height: 16, channels: 3, background: { r: 200, g: 30, b: 200 } } }).tiff({ compression: 'deflate' }).toBuffer();
const multipageTiff = (() => {
  const coll = MagickImageCollection.create();
  coll.push(MagickImage.create(new Uint8Array(bandsTiff)));
  coll.push(MagickImage.create(new Uint8Array(page2Tiff)));
  let out; coll.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
  return out;
})();
logTags('multipage.tiff(magick collection: bands 64x32 + solid 32x16)', multipageTiff);
classify('multipage.tiff', multipageTiff);
console.log('multipage.tiff sharp meta', JSON.stringify(await sharp(multipageTiff).metadata()));
{ // prove both pages really are in the file: read WITHOUT the tool's frameCount:1 pin
  const settings = new MagickReadSettings({ format: MagickFormat.Tiff });
  const all = MagickImageCollection.create();
  all.read(new Uint8Array(multipageTiff), settings);
  console.log(`multipage all-frames read (no frameCount pin): length=${all.length} [0]=${all[0].width}x${all[0].height} depth=${all[0].depth} [1]=${all[1].width}x${all[1].height} depth=${all[1].depth}`);
  const p2 = await sharp((() => { let o; all[1].write(MagickFormat.Png, (b) => { o = Buffer.from(b); }); return o; })()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(`multipage page2 decoded pixel (0,0)=[${[...p2.data.subarray(0, 4)]}] (${p2.info.width}x${p2.info.height})`);
  all.dispose();
}

// orientation attempt (guarded): tag 6 (RightTop) on a swapped-dims copy; mirror read calls autoOrient()
try {
  const { Orientation } = await import('@imagemagick/magick-wasm');
  const rotated = (() => {
    const img = MagickImage.create(new Uint8Array(bandsTiff));
    img.orientation = Orientation.RightTop; // value 6
    let out; img.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
    return out;
  })();
  const rp = tiffPages(rotated)[0];
  console.log(`orientation probe: written TIFF Orientation tag=${JSON.stringify(rp[274]?.[0])} dims=${rp[256]?.[0]?.[0]}x${rp[257]?.[0]?.[0]} identify=${identifyMirror(rotated)}`);
  const images = readMirror(new Uint8Array(rotated), 'O-orientation6');
  const avif = convertMirror(images, 'O-orientation6-default85');
  await writeFile(here('./orientation6.avif'), avif);
  const meta = await sharp(avif).metadata();
  console.log(`O-orientation6 AVIF sharp meta: ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} (stored 64x32 + tag 6 -> autoOrient display size)`);
  images.dispose();
} catch (e) { console.log('orientation probe failed:', e.message); }

// ---------- classification-only refusals (worker never reaches readImages for the first two) ----------
classify('text bytes', new Uint8Array(Buffer.from('not a tiff file at all')));
const pngBytes = await sharp(rawBuf(3, bandsRGB), { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
classify('PNG bytes (misnamed .tiff)', new Uint8Array(pngBytes));

// ---------- read mirror ----------
function validateMirror(images, label) {
  if (!images.length) throw new Error('invalid');
  if (images[0].depth > 8) throw new Error('tiffVariant');
  for (const image of images) {
    if (image.width < 1 || image.height < 1 || image.width > 4096 || image.height > 4096 || image.width * image.height > 12_500_000) throw new Error('dimensions');
  }
}
function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(`${label} ping(frameCount:1): len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${String(images[0].colorSpace)} profiles=[${images[0].profileNames}] hasAlpha=${images[0].hasAlpha}`);
  validateMirror(images, label);
  images.read(bytes, settings);
  validateMirror(images, label);
  for (const image of images) {
    const before = `${image.width}x${image.height}`;
    image.autoOrient();
    if (image.width !== +before.split('x')[0] || image.height !== +before.split('x')[1]) console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    else console.log(`${label} autoOrient: ${before} unchanged`);
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(`${label} icc branch: transformed to bundled sRGB profile`);
    } else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no icc profile`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=[${image.profileNames}]`);
  }
  return images;
}
function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    console.log(`${label} resizeConversion fit-inside -> ${tw}x${th}`);
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
  }
  image.quality = quality ?? 85;
  let out; image.write(MagickFormat.Avif, (b) => { out = Uint8Array.from(b); });
  console.log(`${label} quality=${image.quality} AVIF bytes=${out.length} brand@8='${Buffer.from(out.subarray(8, 12)).toString('ascii')}' identifyMirror(out)=${identifyMirror(out)}`);
  return out;
}
async function describeAvif(bytes, label, sourceFn, srcW = W, srcH = H) {
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space} depth=${meta.depth}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  if (d.info.width === srcW && d.info.height === srcH) {
    let maxRgb = 0, maxA = 0, sumRgb = 0, sumA = 0, n = 0, na = 0;
    for (let y = 0; y < srcH; y++) for (let x = 0; x < srcW; x++) {
      const src = sourceFn(x, y), got = px(x, y);
      const src4 = src.length === 3 ? [...src, 255] : src;
      for (let c = 0; c < 3; c++) { const diff = Math.abs(src4[c] - got[c]); maxRgb = Math.max(maxRgb, diff); sumRgb += diff; n++; }
      const da = Math.abs(src4[3] - got[3]); maxA = Math.max(maxA, da); sumA += da; na++;
    }
    console.log(`${label} deviation vs source: maxAbsRGB=${maxRgb} meanAbsRGB=${(sumRgb / n).toFixed(3)} maxAbsAlpha=${maxA} meanAbsAlpha=${(sumA / na).toFixed(3)}`);
  }
  return { meta, px };
}
const POINTS = [[8, 16], [24, 16], [40, 16], [56, 8], [56, 24]];
function logPoints(label, r, fn) { for (const [x, y] of POINTS) console.log(`${label} pixel ${x},${y} source=[${fn(x, y)}] got=[${r.px(x, y)}]`); }

// ---------- case A: bands default (blank size/quality = 85) ----------
{
  const images = readMirror(new Uint8Array(bandsTiff), 'A-bands');
  const avif = convertMirror(images, 'A-bands-default85');
  await writeFile(here('./bands.avif'), avif);
  const r = await describeAvif(avif, 'A-bands-default85', bandsRGB);
  logPoints('A-bands-default85', r, bandsRGB);
  images.dispose();
}
// ---------- case B: bands width 32 ----------
{
  const images = readMirror(new Uint8Array(bandsTiff), 'B-bands');
  const avif = convertMirror(images, 'B-bands-w32', { width: 32 });
  await writeFile(here('./bands-w32.avif'), avif);
  const r = await describeAvif(avif, 'B-bands-w32', bandsRGB, 32, 16);
  for (const [x, y] of [[4, 8], [12, 8], [20, 8], [28, 4], [28, 12]]) console.log(`B-bands-w32 pixel ${x},${y} got=[${r.px(x, y)}]`);
  images.dispose();
}
// ---------- case C/D: quality 100 / 50 ----------
for (const q of [100, 50]) {
  const images = readMirror(new Uint8Array(bandsTiff), `Q${q}`);
  const avif = convertMirror(images, `Q${q}`, { quality: q });
  await writeFile(here(`./bands-q${q}.avif`), avif);
  const r = await describeAvif(avif, `Q${q}`, bandsRGB);
  logPoints(`Q${q}`, r, bandsRGB);
  images.dispose();
}
// ---------- case E: RGBA alpha ----------
{
  const images = readMirror(new Uint8Array(alphaTiff), 'E-alpha');
  const avif = convertMirror(images, 'E-alpha-default85');
  await writeFile(here('./alpha.avif'), avif);
  const r = await describeAvif(avif, 'E-alpha-default85', bandsRGBA);
  logPoints('E-alpha-default85', r, bandsRGBA);
  images.dispose();
}
// ---------- case F: multipage through the tool path (frameCount:1) ----------
{
  const images = readMirror(new Uint8Array(multipageTiff), 'F-multipage');
  console.log(`F-multipage countTiffPages mirror=${surveyTiffMirror(multipageTiff)?.pages} (worker pageCount; process-image note when >1)`);
  const avif = convertMirror(images, 'F-multipage-default85');
  await writeFile(here('./multipage.avif'), avif);
  const r = await describeAvif(avif, 'F-multipage-default85', bandsRGB);
  logPoints('F-multipage-default85', r, bandsRGB);
  images.dispose();
}
// ---------- case G: 16-bit RGB through the tool path (identify='tiff', ping depth check) ----------
try {
  const images = readMirror(new Uint8Array(rgb16Tiff), 'G-rgb16');
  console.log('G-rgb16 UNEXPECTEDLY READ OK len=', images.length);
  images.dispose();
} catch (e) { console.log(`G-rgb16 readMirror threw '${e.message}' (validateFrames depth>8 branch after ping)`); }
// ---------- case H: over-cap width probe (4097x4 RGB TIFF; mirror validateFrames only) ----------
{
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: { r: 255, g: 255, b: 255 } } }).tiff({ compression: 'deflate' }).toBuffer();
  console.log(`H-wide 4097x4 TIFF bytes=${wide.length} identify=${identifyMirror(wide)}`);
  try {
    const settings = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
    const images = MagickImageCollection.create();
    images.ping(new Uint8Array(wide), settings);
    console.log(`H-wide ping: ${images[0].width}x${images[0].height} depth=${images[0].depth}`);
    validateMirror(images, 'H-wide');
    console.log('H-wide UNEXPECTEDLY PASSED validateMirror');
    images.dispose();
  } catch (e) { console.log(`H-wide mirror validate threw '${e.message}' (width 4097 > maxDimension 4096; browser worker also caps ResourceLimits.width at 4096)`); }
}

// ---------- write test fixtures ----------
await writeFile(here('../../tests/fixtures/examples/tiff-to-avif/bands.tiff'), bandsTiff);
await writeFile(here('../../tests/fixtures/examples/tiff-to-avif/alpha.tiff'), alphaTiff);
await writeFile(here('../../tests/fixtures/examples/tiff-to-avif/gray.tiff'), grayTiff);
await writeFile(here('../../tests/fixtures/examples/tiff-to-avif/palette.tiff'), paletteTiff);
await writeFile(here('../../tests/fixtures/examples/tiff-to-avif/rgb16.tiff'), rgb16Tiff);
await writeFile(here('../../tests/fixtures/examples/tiff-to-avif/multipage.tiff'), multipageTiff);
console.log('wrote fixtures: bands.tiff alpha.tiff gray.tiff palette.tiff rgb16.tiff multipage.tiff');
console.log('done');
