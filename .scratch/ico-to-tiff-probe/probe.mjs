// Probe for ico-to-tiff landing. Mirrors src/tools/image/image-codecs.ts:
// - identify ICO: len>8, u16LE(0)=0, u16LE(2)=1, u16LE(4)>0
// - largestIcoEntry: count at 4, area=(b0||256)*(b1||256), strictly greater wins (earliest on tie), else 0
// - readImages(ico): MagickReadSettings format=Ico, frameCount=1, frameIndex=largest; ping+read with
//   dimension checks (maxDimension 4096, maxPixels 12_500_000), autoOrient, ICC->sRGB or force sRGB,
//   resetPage, strip, depth=8
// - convert/resize: fit-inside box, Lanczos, blank keeps size; TIFF prepareOutput sets
//   CompressionMethod.Zip only (no quality, no alpha removal)
// Generates hand-built multi-entry ICOs (PNG entries via sharp) and checks TIFF tags/pixels via sharp.
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, MagickGeometry, FilterType, CompressionMethod, ColorSpace, ColorProfile } from '@imagemagick/magick-wasm';
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const wasmPath = new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url);
await initializeImageMagick(readFileSync(wasmPath));

// --- mirrored constants from formats.ts ---
const maxDimension = 4096;
const maxPixels = 12_500_000;
function checkDimensions(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > maxDimension || h > maxDimension || w * h > maxPixels) throw new Error('dimensions');
}
function identifyIcoPrefix(bytes) {
  return bytes.length > 8 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0 && (bytes[4] | (bytes[5] << 8)) > 0;
}
// exact mirror of largestIcoEntry in image-codecs.ts
function largestIcoEntry(bytes) {
  if (bytes.length < 8) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  if (count < 1 || 6 + count * 16 > bytes.length) return 0;
  let best = 0; let bestArea = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    const area = (bytes[offset] || 256) * (bytes[offset + 1] || 256);
    if (area > bestArea) { bestArea = area; best = index; }
  }
  return best;
}
// srgb profile base64 extracted from src/tools/image/srgb-profile.ts (mirror of readImages icc branch)
const srgbProfileB64 = readFileSync(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url), 'utf8').match(/"([^"]+)"/)[1];

function readImages(bytes) {
  const images = MagickImageCollection.create();
  const settings = new MagickReadSettings({ format: MagickFormat.Ico, frameCount: 1, frameIndex: largestIcoEntry(bytes) });
  try {
    images.ping(bytes, settings);
    validate(images);
    images.read(bytes, settings);
    validate(images);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfileB64), (c) => c.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
      } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage();
      image.strip();
      image.depth = 8;
    }
    return images;
  } catch (e) { images.dispose(); throw e; }
}
function validate(images) {
  if (!images.length) throw new Error('invalid');
  let cw = 0, ch = 0;
  for (const image of images) {
    checkDimensions(image.width, image.height);
    cw = Math.max(cw, image.page.width, image.width + Math.max(0, image.page.x));
    ch = Math.max(ch, image.page.height, image.height + Math.max(0, image.page.y));
  }
  checkDimensions(cw, ch);
}
function optionalDimension(v) {
  if (v === null || v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > maxDimension) throw new Error('settings');
  return v;
}
function convertTiff(images, fields = {}) {
  const image = images[0];
  const width = optionalDimension(fields.width);
  const height = optionalDimension(fields.height);
  if (!(width === undefined && height === undefined)) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale));
    const th = Math.max(1, Math.round(image.height * scale));
    checkDimensions(tw, th);
    if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
  }
  image.settings.compression = CompressionMethod.Zip; // prepareOutput tiff branch, exact
  let out;
  image.write(MagickFormat.Tiff, (bytes) => { out = Buffer.from(bytes); });
  return out;
}
async function convertIco(bytes, fields) {
  const images = readImages(bytes);
  try { return convertTiff(images, fields); } finally { images.dispose(); }
}

// --- fixture builders ---
const BANDS = [[198, 32, 28, 255], [28, 74, 208, 255], [32, 176, 84, 128], [0, 0, 0, 0]];
function bandsRaw(w, h, bands) {
  const buf = Buffer.alloc(w * h * 4);
  const bw = w / bands.length;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = bands[Math.min(bands.length - 1, Math.floor(x / bw))];
    buf.set(c, (y * w + x) * 4);
  }
  return buf;
}
function solidRaw(w, h, c, channels = 4) {
  const buf = Buffer.alloc(w * h * channels);
  for (let i = 0; i < w * h; i++) buf.set(c.slice(0, channels), i * channels);
  return buf;
}
async function pngOf(raw, w, h, channels = 4) {
  return sharp(raw, { raw: { width: w, height: h, channels } }).png().toBuffer();
}
// entries: {w,h,png, dirW?,dirH?} dir byte 0 encodes 256 (handled by %256)
function buildIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(count, 4);
  let offset = header.length;
  entries.forEach((e, i) => {
    const o = 6 + i * 16;
    header[o] = (e.dirW ?? e.w) % 256;
    header[o + 1] = (e.dirH ?? e.h) % 256;
    header[o + 2] = 0; header[o + 3] = 0;
    header.writeUInt16LE(1, o + 4); header.writeUInt16LE(32, o + 6);
    header.writeUInt32LE(e.png.length, o + 8); header.writeUInt32LE(offset, o + 12);
    offset += e.png.length;
  });
  return Buffer.concat([header, ...entries.map((e) => e.png)]);
}
async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const off = (y * info.width + x) * info.channels;
  return [...data.subarray(off, off + 4)];
}
function tiffTags(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  const rs = (at) => view.getUint16(at, le); const rl = (at) => view.getUint32(at, le);
  const tags = new Map(); let pages = 0; let next = rl(4);
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = rs(next); pages++;
    for (let e = next + 2; e < next + 2 + count * 12; e += 12) {
      const tag = rs(e), type = rs(e + 2), total = rl(e + 4); const vals = [];
      if (type === 3) {
        if (total <= 2) vals.push(...[rs(e + 8), rs(e + 10)].slice(0, total));
        else { const at = rl(e + 8); for (let i = 0; i < total; i++) vals.push(rs(at + i * 2)); }
      } else if (type === 4 && total === 1) vals.push(rl(e + 8));
      else if (type === 1 && total === 1) vals.push(view.getUint8(e + 8));
      if (vals.length) tags.set(tag, vals);
    }
    next = rl(next + 2 + count * 12); if (next === 0) break;
  }
  return { pages, tags };
}
const tagObj = (t) => Object.fromEntries([...t.tags.entries()].map(([k, v]) => [k, v]));

const results = {};

// source PNG entries
const png48bands = await pngOf(bandsRaw(48, 48, BANDS), 48, 48);
const png16magenta = await pngOf(solidRaw(16, 16, [232, 0, 196, 255]), 16, 16);
const png32yellow = await pngOf(solidRaw(32, 32, [244, 198, 8, 255]), 32, 32);
results.sourcePng48 = { bytes: png48bands.length, pixels: [await pixel(png48bands, 6, 24), await pixel(png48bands, 18, 24), await pixel(png48bands, 30, 24), await pixel(png48bands, 42, 24)] };
results.sourcePng16 = { bytes: png16magenta.length, pixel: await pixel(png16magenta, 8, 8) };
results.sourcePng32 = { bytes: png32yellow.length, pixel: await pixel(png32yellow, 16, 16) };

const E = {
  bands48: { w: 48, h: 48, png: png48bands },
  magenta16: { w: 16, h: 16, png: png16magenta },
  yellow32: { w: 32, h: 32, png: png32yellow },
};
async function caseRun(name, ico, fields) {
  const idx = largestIcoEntry(ico);
  const tiff = await convertIco(ico, fields);
  const meta = await sharp(tiff).metadata();
  const { pages, tags } = tiffTags(tiff);
  const pts = meta.width === 48 ? [[6, 24], [18, 24], [30, 24], [42, 24]] : meta.width === 24 ? [[3, 12], [9, 12], [15, 12], [21, 12]] : [[0, 0]];
  const pixels = [];
  for (const [x, y] of pts) pixels.push(await pixel(tiff, x, y));
  results[name] = { icoBytes: ico.length, largestIndex: idx, identifyIco: identifyIcoPrefix(ico), tiffBytes: tiff.length, header: tiff.subarray(0, 4).toString('hex'), pages, tags: tagObj({ tags }), meta: { format: meta.format, width: meta.width, height: meta.height, pages: meta.pages, hasAlpha: meta.hasAlpha }, samplePixels: pixels };
  return tiff;
}

// MAIN fixture: order [16 magenta, 48 bands, 32 yellow] -- largest is middle entry (index 1)
const mainIco = buildIco([E.magenta16, E.bands48, E.yellow32]);
writeFileSync(new URL('../../tests/fixtures/examples/ico-to-tiff/multi.ico', import.meta.url), mainIco);
await caseRun('main_blank', mainIco);
await caseRun('main_width24', mainIco, { width: 24 });
// reversed main
await caseRun('reversed_main', buildIco([E.yellow32, E.bands48, E.magenta16]));
// largest-first then its reversal (largest moves 0 -> 2)
await caseRun('largest_first', buildIco([E.bands48, E.magenta16, E.yellow32]));
await caseRun('largest_first_reversed', buildIco([E.yellow32, E.magenta16, E.bands48]));
// single-entry
await caseRun('single48', buildIco([E.bands48]));
// opaque RGB PNG single entry (no alpha channel in source PNG)
const png16rgb = await pngOf(solidRaw(16, 16, [24, 160, 150], 3), 16, 16, 3);
results.sourcePng16rgb = { bytes: png16rgb.length, meta: await sharp(png16rgb).metadata() };
await caseRun('single_opaque_rgb16', buildIco([{ w: 16, h: 16, png: png16rgb }]));
// tie: two 32x32 entries, earliest should win (strict >)
const png32red = await pngOf(solidRaw(32, 32, [210, 40, 40, 255]), 32, 32);
const png32blue = await pngOf(solidRaw(32, 32, [30, 60, 220, 255]), 32, 32);
await caseRun('tie_first_wins', buildIco([{ w: 32, h: 32, png: png32red }, { w: 32, h: 32, png: png32blue }]));
await caseRun('tie_reversed', buildIco([{ w: 32, h: 32, png: png32blue }, { w: 32, h: 32, png: png32red }]));
// directory byte 0 = 256: 16-entry + 256-entry (bands, dir byte 0)
const png256bands = await pngOf(bandsRaw(256, 256, BANDS), 256, 256);
results.sourcePng256 = { bytes: png256bands.length };
const ico256 = buildIco([E.magenta16, { w: 256, h: 256, png: png256bands }]);
{
  const tiff = await convertIco(ico256);
  const meta = await sharp(tiff).metadata();
  const { tags } = tiffTags(tiff);
  results.zeroByte256 = { icoBytes: ico256.length, dirBytes: [ico256[6], ico256[6 + 16]], largestIndex: largestIcoEntry(ico256), tiffBytes: tiff.length, meta: { width: meta.width, height: meta.height, hasAlpha: meta.hasAlpha }, tags: tagObj({ tags }), pixels: [await pixel(tiff, 32, 128), await pixel(tiff, 96, 128), await pixel(tiff, 160, 128), await pixel(tiff, 224, 128)] };
}
// scan the full centre row of the Width-24 output (Lanczos can shift edge-adjacent values by 1)
{
  const tiff = await convertIco(mainIco, { width: 24 });
  const row = [];
  for (let x = 0; x < 24; x++) row.push([x, await pixel(tiff, x, 12)]);
  results.main_width24_row12 = row;
}
// both-sides fit: Width 24 Height 48 on 48x48 -> scale min(0.5,1)=0.5 -> 24x24 (same as width only)
await caseRun('main_both_24x48', mainIco, { width: 24, height: 48 });
// failures
async function tryCase(name, bytes) {
  try { const t = await convertIco(bytes); results[name] = { ok: true, bytes: t.length }; }
  catch (e) { results[name] = { ok: false, errorName: e.constructor.name, message: String(e.message).slice(0, 200) }; }
}
await tryCase('bad_text', Buffer.from('not an ico file at all........'));
await tryCase('truncated_main_20b', mainIco.subarray(0, 20));
await tryCase('truncated_main_headeronly', mainIco.subarray(0, 6 + 48)); // header+directory, no image data
results.identify = {
  text: identifyIcoPrefix(Buffer.from('not an ico file at all........')),
  pngRenamed: identifyIcoPrefix(png48bands),
  main: identifyIcoPrefix(mainIco),
  cursorType2: (() => { const b = Buffer.from(mainIco); b.writeUInt16LE(2, 2); return identifyIcoPrefix(b); })(),
};

console.log(JSON.stringify(results, null, 2));
