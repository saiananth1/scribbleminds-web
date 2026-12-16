import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for tiff->gif:
//  mirror identify() TIFF branch (first IFD only): TIFF iff IFD0 tag 262 (PhotometricInterpretation) == 2 (RGB);
//    DNG tag 50706 in IFD0 -> 'dng'; IFD bounds out of range -> undefined.
//  mirror surveyTiff(): walks the whole IFD chain (cap 1000 pages), keeps the LAST tag-262 value seen and the
//    MAX tag-258 (BitsPerSample) across pages; mirror variantError(): tiffVariant iff survey exists and
//    (photometric !== undefined && !== 2) || maxBitsPerSample > 8.
//  mirror readImages(): settings {format:Tiff, frameCount:1}; ping; validateFrames (throws 'tiffVariant' when
//    images[0].depth > 8; dims caps re-checked); read; validate again; per image autoOrient(); icc? transform
//    (fixtures have none, checked) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
//  mirror convert(): images.length===1 branch -> resizeConversion(images[0]); encode -> prepareOutput(gif) is a
//    NO-OP in code (no jpg/avif/webp/tiff branch for gif), then image.write(MagickFormat.Gif).
//  mirror process-image.ts note: pageCount = survey pages; note shown when > 1.
// Equivalence limits: Node loads the repo x86 magick.wasm bytes with initializeImageMagick (the browser worker
//  in image-worker.ts loads a wasm URL instead); sharp only CREATES fixtures and MEASURES outputs in Node and
//  is not in the browser path. Palette/multipage/16-bit creation details are logged inline. Live browser
//  equality is asserted by tests/tiff-to-gif-landing.spec.ts, not proven here.

const here = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url));
const pxFrom = (data, info, x, y) => { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; };
async function sharpPx(bytes, coords) {
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { info: d.info, pixels: coords.map(([x, y]) => pxFrom(d.data, d.info, x, y)) };
}

// ---- JS mirrors of the code gates (image-codecs.ts:57-124, 166-180) ----
function surveyTiff(bytes) {
  if (bytes.length < 10) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (!littleEndian && view.getUint32(0) !== 0x4d4d002a) return undefined;
  const readShort = (o) => view.getUint16(o, littleEndian);
  const readLong = (o) => view.getUint32(o, littleEndian);
  let next = readLong(4); let pages = 0; let photometric; let maxBitsPerSample = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 1000) {
    const count = readShort(next);
    const entriesEnd = next + 2 + count * 12;
    if (entriesEnd + 4 > bytes.length) return undefined;
    pages += 1;
    for (let e = next + 2; e < entriesEnd; e += 12) {
      const tag = readShort(e);
      if (tag !== 258 && tag !== 262) continue;
      const type = readShort(e + 2);
      const total = readLong(e + 4);
      if (total < 1 || total > 8) continue;
      let values = [];
      if (type === 3 && total <= 2) values = [readShort(e + 8), readShort(e + 10)].slice(0, total);
      else if (type === 4 && total === 1) values = [readLong(e + 8)];
      else if (type === 3) {
        const at = readLong(e + 8);
        if (at + total * 2 > bytes.length) continue;
        for (let i = 0; i < total; i++) values.push(readShort(at + i * 2));
      } else continue;
      if (tag === 262) photometric = values[0];
      else maxBitsPerSample = Math.max(maxBitsPerSample, ...values);
    }
    next = readLong(entriesEnd);
    if (next === 0) break;
  }
  return pages > 0 ? { pages, photometric, maxBitsPerSample } : undefined;
}
function identifyTiff(bytes) { // mirror of the TIFF branch of identify() only
  if (bytes.length < 12) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (!littleEndian && view.getUint32(0) !== 0x4d4d002a) return undefined;
  if (Buffer.from(bytes.subarray(8, 12)).toString('ascii') === 'CR\x02\x00') return 'cr2';
  const ifd = view.getUint32(4, littleEndian);
  if (ifd > bytes.length - 2) return undefined;
  const count = view.getUint16(ifd, littleEndian);
  if (ifd + 2 + count * 12 > bytes.length) return undefined;
  let tiffRgb = false;
  for (let i = ifd + 2; i < ifd + 2 + count * 12; i += 12) {
    const tag = view.getUint16(i, littleEndian);
    if (tag === 50706) return 'dng';
    if (tag === 262) tiffRgb = view.getUint16(i + 8, littleEndian) === 2;
  }
  return tiffRgb ? 'tiff' : undefined;
}
function variantFor(bytes) {
  const t = surveyTiff(bytes);
  return t && ((t.photometric !== undefined && t.photometric !== 2) || t.maxBitsPerSample > 8) ? 'tiffVariant' : undefined;
}

// ---- 1) RGBA fixture via sharp (lzw keeps alpha; sharp's default tiff() drops it - probed in session) ----
const W = 64, H = 32;
const raw = Buffer.alloc(W * H * 4);
const setPx = (x, y, r, g, b, a) => { const o = (y * W + x) * 4; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (x < 32) setPx(x, y, 24, 132, 96, 255);            // left half opaque
  else if (y < 16) setPx(x, y, 0, 0, 0, 0);             // top-right fully transparent
  else setPx(x, y, 196, 84, 32, 128);                   // bottom-right alpha 128
}
const rgbaTiff = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).tiff({ compression: 'lzw' }).toBuffer();
await writeFile(here('rgba.tiff'), rgbaTiff);
console.log('RGBA sharp tiff(lzw) bytes', rgbaTiff.length, 'meta', JSON.stringify(await sharp(rgbaTiff).metadata()));
console.log('RGBA sharp pixels', JSON.stringify(await sharpPx(rgbaTiff, [[8, 16], [40, 8], [48, 24]])));
console.log('RGBA gates: identifyTiff=', identifyTiff(rgbaTiff), 'survey=', JSON.stringify(surveyTiff(rgbaTiff)), 'variant=', variantFor(rgbaTiff));

// RGB no-alpha via sharp (direct 3-channel raw; value pattern mirrors the zones, fully opaque)
const rgbRaw = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 3;
  if (x < 32) { rgbRaw[o] = 24; rgbRaw[o + 1] = 132; rgbRaw[o + 2] = 96; }
  else { rgbRaw[o] = 196; rgbRaw[o + 1] = 84; rgbRaw[o + 2] = 32; }
}
const rgbTiff = await sharp(rgbRaw, { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'lzw' }).toBuffer().catch(() => undefined);
if (rgbTiff) {
  await writeFile(here('rgb.tiff'), rgbTiff);
  console.log('RGB sharp tiff bytes', rgbTiff.length, 'meta', JSON.stringify(await sharp(rgbTiff).metadata()));
  console.log('RGB gates: identifyTiff=', identifyTiff(rgbTiff), 'survey=', JSON.stringify(surveyTiff(rgbTiff)));
}

// Grayscale via sharp: raw 1-channel alone is promoted to sRGB 3-channel by sharp's tiff writer
// (probed in session: space srgb, channels 3, photometric 2), so force b-w for a true grayscale TIFF.
const grayRaw = Buffer.alloc(W * H);
for (let i = 0; i < W * H; i++) grayRaw[i] = (Math.floor(i / W) < 16) ? 90 : 200;
const grayTiff = await sharp(grayRaw, { raw: { width: W, height: H, channels: 1 } }).toColourspace('b-w').tiff({ compression: 'lzw' }).toBuffer();
await writeFile(here('gray.tiff'), grayTiff);
console.log('GRAY sharp tiff bytes', grayTiff.length, 'meta', JSON.stringify(await sharp(grayTiff).metadata()));
console.log('GRAY gates: identifyTiff=', identifyTiff(grayTiff), 'survey=', JSON.stringify(surveyTiff(grayTiff)), 'variant=', variantFor(grayTiff));

// Palette attempt via sharp first (expected unsupported), then hand-built classic TIFF below.
try {
  const p = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).tiff({ compression: 'lzw', palette: true }).toBuffer();
  const m = await sharp(p).metadata();
  console.log('PALETTE sharp attempt bytes', p.length, 'isPalette', m.isPalette, 'space', m.space, 'photometric survey', JSON.stringify(surveyTiff(p)));
} catch (e) { console.log('PALETTE sharp attempt FAILED', e.message); }

// Hand-built minimal uncompressed palette TIFF: photometric 3, 8-bit indices, 768-entry 16-bit ColorMap (tag 320).
function buildPaletteTiff(width, height, indices, colorMap16) {
  const SHORT = 3, LONG = 4;
  const entries = []; // [tag, type, values[]]
  entries.push([256, LONG, [width]]);
  entries.push([257, LONG, [height]]);
  entries.push([258, SHORT, [8]]);
  entries.push([259, SHORT, [1]]);
  entries.push([262, SHORT, [3]]);
  entries.push([273, LONG, [0]]);            // StripOffsets patched later
  entries.push([277, SHORT, [1]]);
  entries.push([278, LONG, [height]]);
  entries.push([279, LONG, [indices.length]]);
  entries.push([284, SHORT, [1]]);
  entries.push([320, SHORT, colorMap16]);
  entries.sort((a, b) => a[0] - b[0]);
  const sizeOf = (type, n) => type === SHORT ? n * 2 : n * 4;
  const ifdAt = 8;
  let cursor = ifdAt + 2 + entries.length * 12 + 4;
  const extra = new Map();
  for (const e of entries) if (sizeOf(e[1], e[2].length) > 4) { extra.set(e[0], cursor); cursor += sizeOf(e[1], e[2].length); if (cursor % 2) cursor++; }
  const stripOffset = cursor;
  const buf = Buffer.alloc(stripOffset + indices.length);
  buf.write('II', 0, 'ascii'); buf.writeUInt16LE(42, 2); buf.writeUInt32LE(ifdAt, 4);
  buf.writeUInt16LE(entries.length, ifdAt);
  entries.forEach(([tag, type, values], i) => {
    const at = ifdAt + 2 + i * 12;
    const vals = tag === 273 ? [stripOffset] : values;
    buf.writeUInt16LE(tag, at); buf.writeUInt16LE(type, at + 2); buf.writeUInt32LE(vals.length, at + 4);
    if (sizeOf(type, vals.length) <= 4) {
      vals.forEach((v, j) => type === SHORT ? buf.writeUInt16LE(v, at + 8 + j * 2) : buf.writeUInt32LE(v, at + 8 + j * 4));
    } else {
      const off = extra.get(tag);
      buf.writeUInt32LE(off, at + 8);
      vals.forEach((v, j) => type === SHORT ? buf.writeUInt16LE(v, off + j * 2) : buf.writeUInt32LE(v, off + j * 4));
    }
  });
  Buffer.from(indices).copy(buf, stripOffset);
  return buf;
}
{
  const idx = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) idx[y * W + x] = x < 32 ? 1 : (y < 16 ? 2 : 3);
  const cmap = new Array(768).fill(0);
  const setEntry = (i, r, g, b) => { cmap[i] = r * 257; cmap[256 + i] = g * 257; cmap[512 + i] = b * 257; };
  setEntry(1, 200, 40, 30); setEntry(2, 30, 90, 200); setEntry(3, 240, 210, 60);
  const pal = buildPaletteTiff(W, H, idx, cmap);
  await writeFile(here('palette.tiff'), pal);
  console.log('PALETTE hand-built bytes', pal.length, 'meta', JSON.stringify(await sharp(pal).metadata().catch((e) => ({ error: e.message }))));
  console.log('PALETTE sharp pixels', JSON.stringify(await sharpPx(pal, [[8, 16], [40, 8], [48, 24]]).catch((e) => ({ error: e.message }))));
  console.log('PALETTE gates: identifyTiff=', identifyTiff(pal), 'survey=', JSON.stringify(surveyTiff(pal)), 'variant=', variantFor(pal));
}

// Alpha-threshold strip via sharp: 7 blocks of alpha 0,1,64,127,128,192,255, same RGB.
{
  const AW = 70, AH = 8;
  const araw = Buffer.alloc(AW * AH * 4);
  const alphas = [0, 1, 64, 127, 128, 192, 255];
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
    const o = (y * AW + x) * 4;
    araw[o] = 30; araw[o + 1] = 150; araw[o + 2] = 220; araw[o + 3] = alphas[Math.floor(x / 10)];
  }
  const at = await sharp(araw, { raw: { width: AW, height: AH, channels: 4 } }).tiff({ compression: 'lzw' }).toBuffer();
  await writeFile(here('alpha-strip.tiff'), at);
  console.log('ALPHA strip tiff bytes', at.length, 'gates identify=', identifyTiff(at), 'survey=', JSON.stringify(surveyTiff(at)));
  console.log('ALPHA input pixels @block centres', JSON.stringify(await sharpPx(at, alphas.map((_, i) => [i * 10 + 5, 4]))));
}

// ---- 2) MagickWASM mirror decode/encode ----
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('wasm x86 bytes', wasm.length, 'init OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const first = images[0];
  console.log(`${label} ping len=${images.length} w=${first?.width} h=${first?.height} depth=${first?.depth} colorSpace=${first?.colorSpace} profiles=${JSON.stringify(first?.profileNames)} hasAlpha=${first?.hasAlpha}`);
  if (first && first.depth > 8) { console.log(`${label} validateFrames mirror: depth>8 -> throws 'tiffVariant' (image-codecs.ts:205)`); images.dispose(); return null; }
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(`${label} icc present (branch NOT taken for these fixtures)`);
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} set sRGB from ${image.colorSpace}`); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}
function writeGif(images, label, widthField) {
  const image = images[0];
  if (widthField != null) {
    const scale = Math.min(widthField / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(`${label} resized to ${tw}x${th}`);
  }
  let out;
  image.write(MagickFormat.Gif, (b) => { out = Uint8Array.from(b); }); // prepareOutput(gif) no-op in code
  return out;
}
async function describeGif(bytes, label, coords) {
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const packed = bytes[10];
  console.log(`${label} bytes=${bytes.length} header=${Buffer.from(bytes.subarray(0, 6)).toString('ascii')} dims=${d.info.width}x${d.info.height} LSDpacked@10=0x${packed.toString(16)} GCT=${(packed >> 7) & 1 ? 2 ** ((packed & 7) + 1) : 0} entries meta=${JSON.stringify(await sharp(bytes).metadata())}`);
  console.log(`${label} pixels ${JSON.stringify(coords.map(([x, y]) => ({ at: [x, y], px: pxFrom(d.data, d.info, x, y) })))}`);
  const seen = new Set();
  for (let i = 0; i < d.data.length; i += 4) seen.add(`${d.data[i]},${d.data[i + 1]},${d.data[i + 2]},${d.data[i + 3]}`);
  console.log(`${label} unique RGBA decoded=${seen.size} ${[...seen].slice(0, 12).join(' | ')}`);
  return d;
}

{
  const images = readMirror(new Uint8Array(rgbaTiff), 'RGBA');
  const gif = writeGif(images, 'RGBA-DEFAULT');
  await writeFile(here('rgba.gif'), gif);
  await describeGif(gif, 'RGBA GIF', [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31]]);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(rgbaTiff), 'RGBA-W32');
  const gif = writeGif(images, 'RGBA-W32', 32);
  await writeFile(here('rgba-w32.gif'), gif);
  console.log('RGBA-W32 gif bytes', gif.length, 'header', Buffer.from(gif.subarray(0, 6)).toString('ascii'));
  await describeGif(gif, 'RGBA-W32 GIF', [[4, 8], [20, 4], [24, 12]]);
  images.dispose();
}
if (rgbTiff) {
  const images = readMirror(new Uint8Array(rgbTiff), 'RGB');
  if (images) { const gif = writeGif(images, 'RGB'); await describeGif(gif, 'RGB GIF', [[8, 16], [48, 24]]); images.dispose(); }
}
// Diagnostic only (NOT the tool path): Magick alone can ping gray/palette, proving refusal is the identify gate.
for (const [name, bytes] of [['gray-diag', grayTiff], ['palette-diag', await readFile(here('palette.tiff'))]]) {
  const s = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
  const c = MagickImageCollection.create();
  try { c.ping(new Uint8Array(bytes), s); console.log(`${name} magick-alone ping len=${c.length} w=${c[0]?.width} h=${c[0]?.height} depth=${c[0]?.depth} colorSpace=${c[0]?.colorSpace} (tool gate refuses before this)`); }
  catch (e) { console.log(`${name} magick-alone ping threw ${e.message}`); }
  c.dispose();
}
// Alpha strip through the mirror
{
  const at = await readFile(here('alpha-strip.tiff'));
  const images = readMirror(new Uint8Array(at), 'ALPHA');
  const gif = writeGif(images, 'ALPHA');
  const alphas = [0, 1, 64, 127, 128, 192, 255];
  await describeGif(gif, 'ALPHA GIF', alphas.map((_, i) => [i * 10 + 5, 4]));
  console.log('ALPHA blocks 0,1,64,127,128,192,255 -> see pixels above');
  images.dispose();
}
// 16-bit TIFF created via Magick (set depth 16, write Tiff), then mirror gates.
{
  const src = readMirror(new Uint8Array(rgbaTiff), 'SRC16');
  src[0].depth = 16;
  let b16;
  src[0].write(MagickFormat.Tiff, (b) => { b16 = Uint8Array.from(b); });
  src.dispose();
  await writeFile(here('sixteen.tiff'), b16);
  console.log('16BIT magick bytes', b16.length, 'gates identify=', identifyTiff(b16), 'survey=', JSON.stringify(surveyTiff(b16)), 'variant=', variantFor(b16), 'sharp meta', JSON.stringify(await sharp(b16).metadata().catch((e) => ({ error: e.message }))));
  const images = readMirror(b16, '16BIT');
  console.log('16BIT mirror result', images ? 'accepted (unexpected)' : 'refused at depth check');
  if (images) images.dispose();
}
// Multi-page via Magick collection: page1 = RGBA pattern file, page2 = solid 32x16 PNG; write as one TIFF.
{
  const page2png = await sharp(Buffer.from(Array.from({ length: 32 * 16 }, () => [40, 80, 200, 255]).flat()), { raw: { width: 32, height: 16, channels: 4 } }).png().toBuffer();
  const coll = MagickImageCollection.create();
  coll.read(new Uint8Array(rgbaTiff), new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 }));
  const coll2 = MagickImageCollection.create();
  coll2.read(new Uint8Array(page2png), new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 }));
  coll.push(coll2[0]); // a second read() on one collection replaces it (probed); Array push appends the page
  console.log('MULTIPAGE collection len before write', coll.length, coll.map((im) => `${im.width}x${im.height}`));
  let multi;
  coll.write(MagickFormat.Tiff, (b) => { multi = Uint8Array.from(b); });
  coll.dispose();
  await writeFile(here('two-pages.tiff'), multi);
  console.log('MULTIPAGE tiff bytes', multi.length, 'gates identify=', identifyTiff(multi), 'survey=', JSON.stringify(surveyTiff(multi)), 'variant=', variantFor(multi));
  console.log('MULTIPAGE sharp meta', JSON.stringify(await sharp(multi).metadata()));
  // Unrestricted diagnostic read: decoder sees both pages.
  const all = MagickImageCollection.create();
  all.read(new Uint8Array(multi), new MagickReadSettings({ format: MagickFormat.Tiff }));
  console.log('MULTIPAGE unrestricted read len', all.length, all.map((im) => `${im.width}x${im.height} depth=${im.depth}`));
  all.dispose();
  // Tool mirror: frameCount 1 -> page 1 only.
  const images = readMirror(new Uint8Array(multi), 'MULTIPAGE');
  const gif = writeGif(images, 'MULTIPAGE');
  await writeFile(here('two-pages.gif'), gif);
  const d = await describeGif(gif, 'MULTIPAGE GIF (tool mirror)', [[8, 16], [40, 8], [48, 24]]);
  console.log(`MULTIPAGE page-count note mirror: 'Exported page 1 of ${surveyTiff(multi).pages} — extra pages were omitted.'`);
  images.dispose();
}
console.log('done');
