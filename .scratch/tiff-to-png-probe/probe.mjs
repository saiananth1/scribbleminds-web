import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColor } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// TIFF->PNG probe. Mirrors src/tools/image/image-codecs.ts + image-worker.ts:
//  identify() TIFF branch: first IFD photometric (tag 262) === 2 => 'tiff', else undefined
//    (tag 50706 => 'dng'; bytes 8..12 'CR\x02\x00' => 'cr2' -- neither occurs in sharp output).
//  surveyTiff(): pages walked via next-IFD chain; photometric = LAST page's tag 262 value
//    (overwritten per page); maxBitsPerSample = max tag 258 entry across ALL pages.
//  variantError(): survey && (photometric !== undefined && !== 2 || maxBits > 8) => 'tiffVariant'.
//  worker: !from || from !== expected => variantError ?? 'invalid'.
//  readImages (from=tiff): frameCount 1 (non-animated); ping; validateFrames:
//    images[0].depth > 8 => 'tiffVariant'; checkDimensions <=4096/side, <=12.5MP.
//    then autoOrient, ICC->sRGB profile transform else colorSpace=sRGB, resetPage, strip, depth=8.
//  convert(to=png): single image; resizeConversion (blank=no-op, else Lanczos fit-in-box);
//    prepareOutput for png = no-op (no alpha removal, no quality).
//  countTiffPages = survey.pages; process-image note when >1: "Exported page 1 of N -- extra pages were omitted."

const FIX = fileURLToPath(new URL('../../tests/fixtures/examples/tiff-to-png/', import.meta.url));
const OUT = fileURLToPath(new URL('./', import.meta.url));

// ---------- mirrors (transcribed from image-codecs.ts) ----------
function surveyMirror(bytes) {
  if (bytes.length < 10) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (!littleEndian && view.getUint32(0) !== 0x4d4d002a) return undefined;
  const readShort = (o) => view.getUint16(o, littleEndian);
  const readLong = (o) => view.getUint32(o, littleEndian);
  let next = readLong(4);
  let pages = 0, photometric, maxBitsPerSample = 0;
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
      let vals = [];
      if (type === 3 && total <= 2) vals = [readShort(e + 8), readShort(e + 10)].slice(0, total);
      else if (type === 4 && total === 1) vals = [readLong(e + 8)];
      else if (type === 3) {
        const at = readLong(e + 8);
        if (at + total * 2 > bytes.length) continue;
        for (let i = 0; i < total; i++) vals.push(readShort(at + i * 2));
      } else continue;
      if (tag === 262) photometric = vals[0];
      else maxBitsPerSample = Math.max(maxBitsPerSample, ...vals);
    }
    next = readLong(entriesEnd);
    if (next === 0) break;
  }
  return pages > 0 ? { pages, photometric, maxBitsPerSample } : undefined;
}

function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  // PNG/JPG/BMP/ICO/TGA/WEBP/GIF/PSD branches omitted (fixtures are TIFF-family only);
  // the CR2/DNG checks and the TIFF photometric gate are kept verbatim:
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    if (ascii(8, 4) === 'CR\x02\x00') return 'cr2';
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
  return undefined;
}

function variantMirror(bytes) {
  const t = surveyMirror(bytes);
  if (t && ((t.photometric !== undefined && t.photometric !== 2) || t.maxBitsPerSample > 8)) return 'tiffVariant';
  return undefined;
}

const MAXD = 4096, MAXP = 12_500_000;
const dimsOk = (w, h) => Number.isSafeInteger(w) && Number.isSafeInteger(h) && w >= 1 && h >= 1 && w <= MAXD && h <= MAXD && w * h <= MAXP;

// ---------- magick setup ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);

// Mirrored readImages+convert for TIFF->PNG, with the validateFrames depth/dimension gates.
function magickMirrorConvert(bytes, width) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(bytes, settings);
    const p0 = images[0];
    console.log(`   ping: len=${images.length} ${p0.width}x${p0.height} depth=${p0.depth} colorSpace=${p0.colorSpace} profiles=${JSON.stringify(p0.profileNames)} hasAlpha=${p0.hasAlpha}`);
    if (!images.length) throw new Error('invalid');
    if (p0.depth > 8) throw new Error('tiffVariant');
    if (!dimsOk(p0.width, p0.height)) throw new Error('dimensions');
    images.read(bytes, settings);
    if (images[0].depth > 8) throw new Error('tiffVariant');
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
      } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    if (width !== undefined) {
      const scale = Math.min(width / image.width, Infinity);
      const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`   resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
    }
    let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
    return { png: out, decoded: { width: image.width, height: image.height, depth: image.depth, hasAlpha: image.hasAlpha } };
  } finally { images.dispose(); }
}

// Worker-equivalent classification for the tiff->png task (expected='tiff').
function classify(bytes, filename) {
  const from = identifyMirror(bytes);
  if (!from || from !== 'tiff') return variantMirror(bytes) ?? 'invalid';
  try {
    const r = magickMirrorConvert(bytes, undefined);
    return { accepted: true, pngBytes: r.png.length, png: r.png };
  } catch (e) {
    if (e.message === 'tiffVariant' || e.message === 'dimensions' || e.message === 'invalid') return e.message;
    // readImages failures propagate to the outer catch: limit-like -> 'dimensions', else 'invalid'
    return /limit|exceeds|resource|cache|memory/i.test(e.message) ? 'dimensions' : 'invalid';
  }
}

function px(buf, info, x, y) { const o = (y * info.width + x) * info.channels; return [...buf.subarray(o, o + info.channels)]; }
async function sharpSamples(label, buffer, points, channels = 4) {
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of points) console.log(`  ${label} px(${x},${y})`, px(r.data, r.info, x, y));
  return r;
}
async function sharpMeta(shm) {
  const m = await sharp(shm).metadata();
  return { format: m.format, width: m.width, height: m.height, depth: m.depth, channels: m.channels, hasAlpha: m.hasAlpha, pages: m.pages, pageHeight: m.pageHeight };
}

// ---------- fixture synthesis (sharp/libtiff) ----------
// Worked-example bands: 64x32, four 16px bands. RGBA version keeps alpha 128 / 0 bands.
const W = 64, H = 32;
const bands4 = [[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];
const raw4 = Buffer.alloc(W*H*4);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) raw4.set(bands4[Math.floor(x/16)], (y*W+x)*4);
const bands3 = [[220,36,34],[34,84,220],[36,180,90],[200,200,200]];
const raw3 = Buffer.alloc(W*H*3);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) raw3.set(bands3[Math.floor(x/16)], (y*W+x)*3);
const raw1 = Buffer.alloc(W*H);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) raw1[(y*W+x)] = [120, 40, 190, 15][Math.floor(x/16)];

const fixtures = {};
try { fixtures['bands.tiff'] = await sharp(raw4, { raw: { width: W, height: H, channels: 4 } }).tiff({ compression: 'none' }).toBuffer(); }
catch (e) { console.log('bands encode failed', e.message); }
try { fixtures['rgb.tiff'] = await sharp(raw3, { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'none' }).toBuffer(); }
catch (e) { console.log('rgb encode failed', e.message); }
try { fixtures['gray.tiff'] = await sharp(raw1, { raw: { width: W, height: H, channels: 1 } }).tiff({ compression: 'none' }).toBuffer(); }
catch (e) { console.log('gray encode failed', e.message); }
try { fixtures['palette.tiff'] = await sharp(raw3, { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'none', palette: true }).toBuffer(); }
catch (e) { console.log('palette encode failed', e.message); }
// 16-bit: try option spellings, keep whichever yields survey maxBits 16.
for (const opt of [{ bitdepth: 16 }, { depth: 16 }, { bitsPerSample: 16 }]) {
  try {
    const buf = await sharp(raw3, { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'none', ...opt }).toBuffer();
    const sv = surveyMirror(buf);
    console.log('16-bit attempt', JSON.stringify(opt), 'survey', JSON.stringify(sv), 'sharp', JSON.stringify(await sharpMeta(buf)));
    if (sv && sv.maxBitsPerSample === 16) { fixtures['rgb16.tiff'] = buf; break; }
  } catch (e) { console.log('16-bit attempt failed', JSON.stringify(opt), e.message); }
}
if (!fixtures['rgb16.tiff']) {
  // Fallback: hand-patch BitsPerSample 8->16 is invalid data; instead build via Magick depth 16 write below.
  console.log('16-bit via sharp options failed; will synthesize with Magick');
}

// Multi-page via Magick: page1 = bands3 solid-ish (use rgb decoded image), page2 = different color/size.
try {
  const coll = MagickImageCollection.create();
  const s1 = new MagickReadSettings({ format: MagickFormat.Tiff });
  coll.read(new Uint8Array(fixtures['rgb.tiff']), s1);
  const p2 = MagickImageCollection.create();
  let out;
  // second page: solid magenta 32x16 via a fresh image written from raw PNG bytes made by sharp
  const p2png = await sharp({ create: { width: 32, height: 16, channels: 3, background: { r: 255, g: 0, b: 255 } } }).png().toBuffer();
  const s2 = new MagickReadSettings({ format: MagickFormat.Png });
  p2.read(new Uint8Array(p2png), s2);
  coll.push(p2[0]);
  coll.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
  fixtures['multi.tiff'] = out;
  console.log('multi.tiff synthesized via Magick append; bytes', out.length);
  coll.dispose(); p2.dispose();
} catch (e) { console.log('multi synthesis failed', e.message); }

// CMYK via Magick (photometric 5 expected): decode rgb, set CMYK colorspace, write TIFF.
try {
  const coll = MagickImageCollection.create();
  coll.read(new Uint8Array(fixtures['rgb.tiff']), new MagickReadSettings({ format: MagickFormat.Tiff }));
  const img = coll[0];
  img.colorSpace = ColorSpace.CMYK;
  let out; img.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
  fixtures['cmyk.tiff'] = out;
  console.log('cmyk.tiff synthesized via Magick; bytes', out.length);
  coll.dispose();
} catch (e) { console.log('cmyk synthesis failed', e.message); }

// 16-bit fallback via Magick if sharp failed:
if (!fixtures['rgb16.tiff'] && fixtures['rgb.tiff']) {
  try {
    const coll = MagickImageCollection.create();
    coll.read(new Uint8Array(fixtures['rgb.tiff']), new MagickReadSettings({ format: MagickFormat.Tiff }));
    const img = coll[0];
    img.depth = 16;
    let out; img.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
    const sv = surveyMirror(out);
    console.log('magick 16-bit synth survey', JSON.stringify(sv), 'sharp', JSON.stringify(await sharpMeta(out)));
    if (sv && sv.maxBitsPerSample === 16) fixtures['rgb16.tiff'] = out;
    coll.dispose();
  } catch (e) { console.log('magick 16-bit synthesis failed', e.message); }
}

// Wide TIFF for the dimension cap (4097x4 RGB).
try {
  fixtures['wide.tiff'] = await sharp({ create: { width: 4097, height: 4, channels: 3, background: { r: 255, g: 255, b: 255 } } }).tiff({ compression: 'none' }).toBuffer();
} catch (e) { console.log('wide encode failed', e.message); }

// ---------- classification + pixel equivalence ----------
for (const [name, bytes] of Object.entries(fixtures)) {
  await writeFile(FIX + name, bytes);
  console.log(`\n=== ${name}: ${bytes.length} B, magic ${[...bytes.subarray(0,4)].map(b=>b.toString(16).padStart(2,'0')).join(' ')}`);
  console.log(' sharp meta', JSON.stringify(await sharpMeta(bytes)));
  console.log(' survey', JSON.stringify(surveyMirror(bytes)), 'identify', identifyMirror(bytes), 'variant', variantMirror(bytes));
  const res = classify(new Uint8Array(bytes), name);
  if (res && res.accepted) {
    console.log(` ACCEPTED -> PNG ${res.pngBytes} B`);
    await writeFile(OUT + name.replace('.tiff', '') + '-magick.png', res.png);
    console.log(' png meta', JSON.stringify(await sharpMeta(res.png)));
  } else console.log(' REFUSED ->', res);
}
console.log('\nbad bytes survey/identify/variant:', JSON.stringify(surveyMirror(Buffer.from('not a tiff at all'))), identifyMirror(Buffer.from('not a tiff at all')), variantMirror(Buffer.from('not a tiff at all')));

// ---------- worked example: bands.tiff exact pixels ----------
console.log('\n=== worked example bands.tiff (RGBA) ===');
const interior = [[8,16],[24,16],[40,16],[56,16],[8,4],[24,28],[40,4],[56,28]];
const edges = [[15,16],[16,16],[31,16],[32,16],[47,16],[48,16],[0,0],[63,31]];
const srcRaw = await sharp(fixtures['bands.tiff']).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log(' sharp-decoded TIFF info', JSON.stringify(srcRaw.info));
for (const [x,y] of [...interior, ...edges]) console.log(`  TIFF(sharp) px(${x},${y})`, px(srcRaw.data, srcRaw.info, x, y));
const full = magickMirrorConvert(new Uint8Array(fixtures['bands.tiff']), undefined);
console.log(' MAGICK PNG (blank size) bytes', full.png.length, 'meta', JSON.stringify(await sharpMeta(full.png)));
const pngRaw = await sharp(full.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log(' PNG(sharp-decoded) info', JSON.stringify(pngRaw.info));
for (const [x,y] of [...interior, ...edges]) console.log(`  PNG px(${x},${y})`, px(pngRaw.data, pngRaw.info, x, y));
let diff = 0, first = [];
for (let i = 0; i < srcRaw.data.length; i++) if (srcRaw.data[i] !== pngRaw.data[i]) { diff++; if (first.length < 8) first.push(i); }
console.log(` full-frame sharp-TIFF vs PNG byte diffs: ${diff} / ${srcRaw.data.length}`, first.length ? `first at ${JSON.stringify(first)}` : '');
const fitted = magickMirrorConvert(new Uint8Array(fixtures['bands.tiff']), 32);
console.log(' MAGICK PNG width=32 bytes', fitted.png.length, 'meta', JSON.stringify(await sharpMeta(fitted.png)));
const fitRaw = await sharp(fitted.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (const [x,y] of [[4,8],[12,8],[20,8],[28,8],[4,4],[20,12],[28,12]]) console.log(`  fitted px(${x},${y})`, px(fitRaw.data, fitRaw.info, x, y));

// ---------- multi-page truth ----------
if (fixtures['multi.tiff']) {
  console.log('\n=== multi.tiff: first page only ===');
  console.log(' survey', JSON.stringify(surveyMirror(fixtures['multi.tiff'])));
  const r = magickMirrorConvert(new Uint8Array(fixtures['multi.tiff']), undefined);
  console.log(' PNG bytes', r.png.length, 'meta', JSON.stringify(await sharpMeta(r.png)));
  const mraw = await sharp(r.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(' info', JSON.stringify(mraw.info));
  for (const [x,y] of [[8,16],[24,16],[40,16],[60,16]]) console.log(`  px(${x},${y})`, px(mraw.data, mraw.info, x, y), '(page2 was 32x16 solid magenta 255,0,255)');
  // What sharp sees with all pages:
  try {
    const all = await sharp(fixtures['multi.tiff'], { page: 1 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    console.log(' sharp page2(0-based 1) info', JSON.stringify(all.info), 'px(4,4)', px(all.data, all.info, 4, 4));
  } catch (e) { console.log(' sharp page read failed', e.message); }
}

// ---------- hand-built minimal TIFFs: gray (photometric 1) and palette (3) ----------
// sharp/libtiff rewrote gray/palette inputs as photometric-2 RGB above, so build
// valid single-strip uncompressed TIFFs by hand (only tags the survey/identify read matter,
// plus the structural tags a decoder needs). Classification stops at identify/variantError
// for these, before any Magick decode -- exactly the worker path.
function handTiff({ photometric, samples, bits, colormap = false }) {
  const w = W, h = H;
  const pixels = Buffer.alloc(w * h * samples);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const band = Math.floor(x / 16);
    const o = (y * w + x) * samples;
    if (samples === 1) pixels[o] = [120, 40, 190, 15][band];
    else pixels.set(bands3[band], o);
  }
  const tags = [
    [256, 4, 1], [257, 4, 1], [258, 3, samples], [259, 3, 1], [262, 3, 1],
    [273, 4, 1], [277, 3, 1], [278, 4, 1], [279, 4, 1], [284, 3, 1],
  ];
  if (colormap) tags.push([320, 3, 768]);
  tags.sort((a, b) => a[0] - b[0]);
  const ifdAt = 8;
  const ifdSize = 2 + tags.length * 12 + 4;
  let extAt = ifdAt + ifdSize;
  const ext = [];
  const putExt = (buf) => { const at = extAt; ext.push([at, buf]); extAt += buf.length; if (extAt % 2) extAt += 1; return at; };
  const bitsBuf = Buffer.alloc(samples * 2); for (let i = 0; i < samples; i++) bitsBuf.writeUInt16LE(bits, i * 2);
  const bitsAt = samples > 2 ? putExt(bitsBuf) : null;
  let cmapAt = null;
  if (colormap) {
    const cmap = Buffer.alloc(768 * 2);
    for (let i = 0; i < 768; i++) cmap.writeUInt16LE((i * 257) % 65536, i * 2);
    cmapAt = putExt(cmap);
  }
  const stripAt = extAt + (extAt % 2);
  const out = Buffer.alloc(stripAt + pixels.length);
  out.write('II', 0, 'ascii'); out.writeUInt16LE(42, 2); out.writeUInt32LE(ifdAt, 4);
  out.writeUInt16LE(tags.length, ifdAt);
  const valFor = (tag) => {
    switch (tag) {
      case 256: return [4, w]; case 257: return [4, h];
      case 258: return null; case 259: return [3, 1]; case 262: return [3, photometric];
      case 273: return [4, stripAt]; case 277: return [3, samples];
      case 278: return [4, h]; case 279: return [4, pixels.length]; case 284: return [3, 1];
      case 320: return null;
    }
  };
  tags.forEach(([tag, type, count], i) => {
    const e = ifdAt + 2 + i * 12;
    out.writeUInt16LE(tag, e); out.writeUInt16LE(type, e + 2); out.writeUInt32LE(count, e + 4);
    if (tag === 258) { if (bitsAt !== null) out.writeUInt32LE(bitsAt, e + 8); else out.writeUInt16LE(bits, e + 8); }
    else if (tag === 320) out.writeUInt32LE(cmapAt, e + 8);
    else { const [, v] = valFor(tag); if (type === 3) out.writeUInt16LE(v, e + 8); else out.writeUInt32LE(v, e + 8); }
  });
  out.writeUInt32LE(0, ifdAt + 2 + tags.length * 12);
  for (const [at, buf] of ext) buf.copy(out, at);
  pixels.copy(out, stripAt);
  return out;
}

for (const [name, opts] of [['gray.tiff', { photometric: 1, samples: 1, bits: 8 }], ['palette.tiff', { photometric: 3, samples: 1, bits: 8, colormap: true }]]) {
  const bytes = handTiff(opts);
  await writeFile(FIX + name, bytes);
  console.log(`\n=== ${name} (hand-built): ${bytes.length} B`);
  console.log(' survey', JSON.stringify(surveyMirror(bytes)), 'identify', identifyMirror(bytes), 'variant', variantMirror(bytes));
  try { console.log(' sharp meta', JSON.stringify(await sharpMeta(bytes))); const r = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); console.log(' sharp px(8,16)', px(r.data, r.info, 8, 16), 'px(40,16)', px(r.data, r.info, 40, 16)); }
  catch (e) { console.log(' sharp decode failed', e.message); }
  try {
    const coll = MagickImageCollection.create();
    coll.ping(new Uint8Array(bytes), new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 }));
    console.log(` magick ping: ${coll[0].width}x${coll[0].height} depth=${coll[0].depth} colorSpace=${coll[0].colorSpace}`);
    coll.dispose();
  } catch (e) { console.log(' magick ping failed', e.message); }
  console.log(' worker classification:', classify(new Uint8Array(bytes), name));
}

// ---------- note string sanity (process-image.ts:138) ----------
console.log('\nnames:', ['photo.tiff','photo.tif','a.b.tiff','.tiff'].map(n => `${n} -> ${n.replace(/\.[^.]+$/, '').replace(/[/\\\x00-\x1f]/g, '_').trim() || 'image'}.png`).join('; '));
console.log('done');
