import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, MagickImage, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// ---------- mirrored classification from src/tools/image/image-codecs.ts ----------
function surveyTiff(bytes) {
  if (bytes.length < 10) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (!littleEndian && view.getUint32(0) !== 0x4d4d002a) return undefined;
  const readShort = (o) => view.getUint16(o, littleEndian);
  const readLong = (o) => view.getUint32(o, littleEndian);
  let next = readLong(4);
  let pages = 0, photometric, maxBitsPerSample = 0;
  const pagePhotometrics = [];
  while (next >= 8 && next + 2 <= bytes.length && pages < 1000) {
    const count = readShort(next);
    const entriesEnd = next + 2 + count * 12;
    if (entriesEnd + 4 > bytes.length) return undefined;
    pages += 1;
    let pagePhoto;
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
      if (tag === 262) { photometric = values[0]; pagePhoto = values[0]; }
      else maxBitsPerSample = Math.max(maxBitsPerSample, ...values);
    }
    pagePhotometrics.push(pagePhoto);
    next = readLong(entriesEnd);
    if (next === 0) break;
  }
  return pages > 0 ? { pages, photometric, maxBitsPerSample, pagePhotometrics } : undefined;
}

function identifyTiffBranch(bytes) {
  if (bytes.length < 12) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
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

function variantErrorMirror(bytes) {
  const t = surveyTiff(bytes);
  if (t && ((t.photometric !== undefined && t.photometric !== 2) || t.maxBitsPerSample > 8)) return 'tiffVariant';
  return undefined;
}

function classifyGate(bytes, label) {
  const from = identifyTiffBranch(bytes);
  const survey = surveyTiff(bytes);
  const variant = variantErrorMirror(bytes);
  let gate;
  if (!from || from !== 'tiff') gate = `REFUSE gate: ${variant ?? 'invalid'}`;
  else gate = 'passes identify gate -> readImages (depth/dimension checks next)';
  console.log(`CLASSIFY ${label}: identify=${from ?? 'undefined'} survey=${JSON.stringify(survey)} variantError=${variant ?? 'undefined'} => ${gate}`);
  return { from, survey, variant, gate };
}

// ---------- hand-built minimal TIFF builder (uncompressed strip, one strip per page) ----------
function buildTiff(pages, endian = 'le') {
  const le = endian === 'le';
  const u16 = (v) => { const b = Buffer.alloc(2); le ? b.writeUInt16LE(v) : b.writeUInt16BE(v); return b; };
  const u32 = (v) => { const b = Buffer.alloc(4); le ? b.writeUInt32LE(v >>> 0) : b.writeUInt32BE(v >>> 0); return b; };
  // Layout per page: IFD, external tag values, pixel data. Compute iteratively.
  const pageLayouts = [];
  let cursor = 8;
  for (const p of pages) {
    const bits = p.bits; // array per sample
    const entries = [
      { tag: 256, type: 4, count: 1, values: [p.width], inline: 'long' },
      { tag: 257, type: 4, count: 1, values: [p.height], inline: 'long' },
      { tag: 258, type: 3, count: bits.length, values: bits },
      { tag: 259, type: 3, count: 1, values: [1], inline: 'short' },
      { tag: 262, type: 3, count: 1, values: [p.photometric], inline: 'short' },
      { tag: 273, type: 4, count: 1, values: [0], inline: 'long', stripOffsets: true },
      { tag: 277, type: 3, count: 1, values: [p.samples], inline: 'short' },
      { tag: 278, type: 4, count: 1, values: [p.height], inline: 'long' },
      { tag: 279, type: 4, count: 1, values: [p.pixels.length], inline: 'long' },
      { tag: 284, type: 3, count: 1, values: [1], inline: 'short' },
    ];
    if (p.extraSamples !== undefined) entries.push({ tag: 338, type: 3, count: 1, values: [p.extraSamples], inline: 'short' });
    if (p.colormap) entries.push({ tag: 320, type: 3, count: p.colormap.length / 2, values: null, raw: p.colormap });
    entries.sort((a, b) => a.tag - b.tag);
    const ifdOffset = cursor;
    const ifdSize = 2 + entries.length * 12 + 4;
    let extCursor = ifdOffset + ifdSize;
    for (const e of entries) {
      const byteLen = e.raw ? e.raw.length : (e.type === 3 ? e.values.length * 2 : e.values.length * 4);
      e.byteLen = byteLen;
      e.external = !(e.inline) && byteLen > 4;
      if (e.external) { e.extOffset = extCursor; extCursor += byteLen; if (extCursor % 2) extCursor += 1; }
    }
    const pixelOffset = extCursor;
    const pixelEnd = pixelOffset + p.pixels.length;
    pageLayouts.push({ ...p, entries, ifdOffset, pixelOffset, pixelEnd });
    cursor = pixelEnd + (pixelEnd % 2);
  }
  const total = cursor;
  const buf = Buffer.alloc(total, 0);
  buf.write(le ? 'II' : 'MM', 0, 'ascii');
  if (le) buf.writeUInt16LE(42, 2); else buf.writeUInt16BE(42, 2);
  (le ? buf.writeUInt32LE.bind(buf) : buf.writeUInt32BE.bind(buf))(8, 4);
  pageLayouts.forEach((p, idx) => {
    le ? buf.writeUInt16LE(p.entries.length, p.ifdOffset) : buf.writeUInt16BE(p.entries.length, p.ifdOffset);
    for (const e of p.entries) {
      const at = p.ifdOffset + 2 + p.entries.indexOf(e) * 12;
      le ? buf.writeUInt16LE(e.tag, at) : buf.writeUInt16BE(e.tag, at);
      le ? buf.writeUInt16LE(e.type, at + 2) : buf.writeUInt16BE(e.type, at + 2);
      le ? buf.writeUInt32LE(e.count, at + 4) : buf.writeUInt32BE(e.count, at + 4);
      const writeVal = (off) => {
        if (e.stripOffsets) { le ? buf.writeUInt32LE(p.pixelOffset, off) : buf.writeUInt32BE(p.pixelOffset, off); return; }
        if (e.raw) { e.raw.copy(buf, off); return; }
        e.values.forEach((v, i) => {
          if (e.type === 3) { le ? buf.writeUInt16LE(v, off + i * 2) : buf.writeUInt16BE(v, off + i * 2); }
          else { le ? buf.writeUInt32LE(v, off + i * 4) : buf.writeUInt32BE(v, off + i * 4); }
        });
      };
      if (e.external) { le ? buf.writeUInt32LE(e.extOffset, at + 8) : buf.writeUInt32BE(e.extOffset, at + 8); writeVal(e.extOffset); }
      else writeVal(at + 8);
    }
    const nextEnd = p.ifdOffset + 2 + p.entries.length * 12;
    const nextVal = idx + 1 < pageLayouts.length ? pageLayouts[idx + 1].ifdOffset : 0;
    le ? buf.writeUInt32LE(nextVal, nextEnd) : buf.writeUInt32BE(nextVal, nextEnd);
    p.pixels.copy(buf, p.pixelOffset);
  });
  return buf;
}
function rawPixels(w, h, channels, fn) {
  const b = Buffer.alloc(w * h * channels);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = fn(Math.floor(x / 16), x, y);
    px.forEach((v, i) => { b[(y * w + x) * channels + i] = v; });
  }
  return b;
}
function pixels16(w, h, channels, fn, le = true) {
  const b = Buffer.alloc(w * h * channels * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = fn(Math.floor(x / 16), x, y);
    px.forEach((v, i) => { const o = ((y * w + x) * channels + i) * 2; le ? b.writeUInt16LE(v, o) : b.writeUInt16BE(v, o); });
  }
  return b;
}

const W = 64, H = 32;
const rgbaBands = [[200,30,40,255],[30,70,200,255],[30,170,80,128],[0,0,0,0]];
const rgbBands = [[200,30,40],[30,70,200],[30,170,80],[0,0,0]];
const grayBands = [[40],[110],[180],[240]];
const cmykBands = [[120,0,180,20],[200,80,0,10],[60,0,140,80],[0,0,0,220]];
const page1Bands = [[180,90,20],[20,90,180],[90,180,20],[120,20,140]];

const outDir = fileURLToPath(new URL('./candidates/', import.meta.url));
await mkdir(outDir, { recursive: true });
async function save(name, buf) { await writeFile(outDir + name, buf); console.log(`SAVED candidate ${name} ${buf.length} bytes magic=${buf.subarray(0,4).toString('hex')}`); return buf; }

// sharp-generated. NOTE: sharp's default TIFF compression is JPEG, which writes
// PhotometricInterpretation 6 (YCbCr) and drops alpha — probed below as its own
// refusal case. Uncompressed ('none') writes photometric 2 for RGB/RGBA.
const sharpRgbaRaw = rawPixels(W, H, 4, (b) => rgbaBands[b]);
const sharpRgba = await save('bands-rgba.tiff', await sharp(sharpRgbaRaw, { raw: { width: W, height: H, channels: 4 } }).tiff({ compression: 'none' }).toBuffer());
const sharpRgbRaw = rawPixels(W, H, 3, (b) => rgbBands[b]);
const sharpRgb = await save('bands-rgb.tiff', await sharp(sharpRgbRaw, { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'none' }).toBuffer());
const sharpYcbcr = await save('bands-rgb-jpegcomp-ycbcr.tiff', await sharp(sharpRgbRaw, { raw: { width: W, height: H, channels: 3 } }).tiff().toBuffer());
console.log(`sharp default-compression RGB survey=${JSON.stringify(surveyTiff(new Uint8Array(sharpYcbcr)))}`);
const sharpGrayRaw = rawPixels(W, H, 1, (b) => grayBands[b]);
let sharpGray;
try { sharpGray = await save('bands-gray-tagged2.tiff', await sharp(sharpGrayRaw, { raw: { width: W, height: H, channels: 1 } }).tiff({ compression: 'none' }).toBuffer()); console.log(`sharp 1-channel none survey=${JSON.stringify(surveyTiff(new Uint8Array(sharpGray)))} (libvips tags it photometric 2?)`); }
catch (e) { console.log('sharp gray FAILED', String(e).slice(0, 200)); }

let sharpCmyk = null, sharpCmykErr = '';
try {
  const cmykRaw = rawPixels(W, H, 4, (b) => cmykBands[b]);
  const attempt1 = await sharp(cmykRaw, { raw: { width: W, height: H, channels: 4 } }).toColorspace('cmyk').tiff({ compression: 'none' }).toBuffer();
  console.log(`sharp cmyk attempt1 (raw->cmyk->tiff): ${attempt1.length} bytes survey=${JSON.stringify(surveyTiff(new Uint8Array(attempt1)))}`);
  sharpCmyk = attempt1;
} catch (e) { sharpCmykErr = String(e).slice(0, 300); console.log('sharp cmyk attempt1 FAILED', sharpCmykErr); }
try {
  const cmykRaw = rawPixels(W, H, 4, (b) => cmykBands[b]);
  const asJpg = await sharp(cmykRaw, { raw: { width: W, height: H, channels: 4 } }).toColorspace('cmyk').jpeg().toBuffer();
  const attempt2 = await sharp(asJpg).tiff().toBuffer();
  console.log(`sharp cmyk attempt2 (via cmyk jpg): ${attempt2.length} bytes survey=${JSON.stringify(surveyTiff(new Uint8Array(attempt2)))}`);
  if (!sharpCmyk) sharpCmyk = attempt2;
} catch (e) { console.log('sharp cmyk attempt2 FAILED', String(e).slice(0, 300)); }
if (sharpCmyk) await save('bands-cmyk-sharp.tiff', sharpCmyk);

// hand-built variants for classification / gaps sharp cannot make
const handCmyk = buildTiff([{ width: W, height: H, photometric: 5, bits: [8,8,8,8], samples: 4, pixels: rawPixels(W, H, 4, (b) => cmykBands[b]) }]);
await save('bands-cmyk-hand.tiff', handCmyk);
const handGray1 = buildTiff([{ width: W, height: H, photometric: 1, bits: [8], samples: 1, pixels: rawPixels(W, H, 1, (b) => grayBands[b]) }]);
await save('bands-gray-photo1.tiff', handGray1);
const hand16 = buildTiff([{ width: W, height: H, photometric: 2, bits: [16,16,16], samples: 3, pixels: pixels16(W, H, 3, (b) => rgbBands[b].map((v) => v * 257)) }]);
await save('bands-rgb16.tiff', hand16);
const handBeRgb = buildTiff([{ width: W, height: H, photometric: 2, bits: [8,8,8], samples: 3, pixels: rawPixels(W, H, 3, (b) => rgbBands[b]) }], 'be');
await save('bands-rgb-be.tiff', handBeRgb);
// palette: photometric 3, samples 1, colormap ramp (index->colour)
{
  const cmap = Buffer.alloc(256 * 3 * 2);
  for (let i = 0; i < 256; i++) {
    cmap.writeUInt16LE(i * 257, i * 2);
    cmap.writeUInt16LE((255 - i) * 257, 512 + i * 2);
    cmap.writeUInt16LE(128 * 257, 1024 + i * 2);
  }
  const palPx = rawPixels(W, H, 1, (b) => [b * 60]);
  await save('bands-palette-hand.tiff', buildTiff([{ width: W, height: H, photometric: 3, bits: [8], samples: 1, pixels: palPx, colormap: cmap }]));
}
// mixed multipage: page1 RGB, page2 gray (hand-built, classification edge probe)
const mixed = buildTiff([
  { width: W, height: H, photometric: 2, bits: [8,8,8], samples: 3, pixels: rawPixels(W, H, 3, (b) => page1Bands[b]) },
  { width: 32, height: 32, photometric: 1, bits: [8], samples: 1, pixels: rawPixels(32, 32, 1, () => [200]) },
]);
await save('mixed-rgb-gray-2page-hand.tiff', mixed);
// oversize 4097x4 RGB via sharp
const wideRaw = Buffer.alloc(4097 * 4 * 3, 120);
const wide = await save('wide-4097.tiff', await sharp(wideRaw, { raw: { width: 4097, height: 4, channels: 3 } }).tiff({ compression: 'none' }).toBuffer());

// ---------- Magick WASM mirror ----------
const wasmPath = fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url));
await initializeImageMagick(new Uint8Array(await readFile(wasmPath)));
console.log('magick x86 init OK');

function checkDims(w, h, label) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > 4096 || h > 4096 || w * h > 12_500_000) {
    console.log(`  VALIDATE ${label}: checkDimensions(${w},${h}) FAIL -> dimensions`);
    throw new Error('dimensions');
  }
}
function validateFramesMirror(images, label) {
  if (!images.length) throw new Error('invalid');
  if (images[0].depth > 8) { console.log(`  VALIDATE ${label}: depth ${images[0].depth} > 8 -> tiffVariant`); throw new Error('tiffVariant'); }
  if (images.length > 48) throw new Error('dimensions');
  let cw = 0, ch = 0;
  for (const image of images) {
    checkDims(image.width, image.height, label);
    cw = Math.max(cw, image.page.width, image.width + Math.max(0, image.page.x));
    ch = Math.max(ch, image.page.height, image.height + Math.max(0, image.page.y));
  }
  checkDims(cw, ch, label + ' canvas');
}

function mirrorRead(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p0 = images[0];
  console.log(`${label} PING len=${images.length} ${p0.width}x${p0.height} depth=${p0.depth} colorSpace=${p0.colorSpace} profiles=${JSON.stringify(p0.profileNames)} hasAlpha=${p0.hasAlpha} page=${p0.page.width}x${p0.page.height}+${p0.page.x}+${p0.page.y}`);
  validateFramesMirror(images, label + ' ping');
  images.read(bytes, settings);
  validateFramesMirror(images, label + ' read');
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(`${label} ICC->sRGB`);
    } else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(`${label} colorSpace set sRGB (was non-sRGB)`); }
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} READ ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)} colorSpace=${image.colorSpace}`);
  }
  return images;
}
function writeFmt(images, fmt, single = true) {
  let out;
  if (single) images[0].write(fmt, (b) => { out = Uint8Array.from(b); });
  else images.write(fmt, (b) => { out = Uint8Array.from(b); });
  return Buffer.from(out);
}
async function px(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}
async function samples(label, buffer, points) {
  const meta = await sharp(buffer).metadata();
  console.log(`${label} meta ${JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, channels: meta.channels, hasAlpha: meta.hasAlpha, space: meta.space, samplingFactor: meta.samplingFactor, progressive: meta.progressive })}`);
  for (const [x, y] of points) console.log(`  ${label} (${x},${y})`, await px(buffer, x, y));
}
function jpegMarkers(buf) {
  const out = []; let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1]; const len = buf.readUInt16BE(i + 2);
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) {
      const prec = buf[i + 4], h = buf.readUInt16BE(i + 5), w = buf.readUInt16BE(i + 7), comps = buf[i + 9]; const samp = [];
      for (let c = 0; c < comps; c++) samp.push(`id${buf[i + 10 + c * 3]}=0x${buf[i + 11 + c * 3].toString(16).padStart(2, '0')}`);
      out.push(`SOF${m - 0xc0} ${w}x${h} prec${prec} comps${comps} sampling=${samp.join(',')}`);
    }
    if (m === 0xda) break; i += 2 + len;
  }
  return out.join('; ') || '(none)';
}

function mirrorConvertJpg(bytes, label, { quality, width } = {}) {
  const images = mirrorRead(bytes, label);
  try {
    const im = images[0];
    if (width !== undefined) {
      const scale = Math.min(width / im.width, Infinity);
      const tw = Math.max(1, Math.round(im.width * scale)), th = Math.max(1, Math.round(im.height * scale));
      im.resize(new MagickGeometry(tw, th), FilterType.Lanczos); im.resetPage();
      console.log(`  ${label} resize -> ${tw}x${th}`);
    }
    im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = quality ?? 92;
    const jpg = writeFmt(images, MagickFormat.Jpeg);
    if (identifyTiffBranch(new Uint8Array(jpg)) !== 'jpg') throw new Error('encode(verify)');
    return jpg;
  } finally { images.dispose(); }
}
function directDecodePng(bytes, label) {
  // Bypass identify gate: what would Magick format-pinned Tiff read do on its own?
  const settings = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(bytes, settings);
    console.log(`${label} DIRECT PING len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} hasAlpha=${images[0].hasAlpha}`);
    images.read(bytes, settings);
    console.log(`${label} DIRECT READ len=${images.length} depth=${images[0].depth} colorSpace=${images[0].colorSpace} hasAlpha=${images[0].hasAlpha}`);
    const png = writeFmt(images, MagickFormat.Png);
    return png;
  } finally { images.dispose(); }
}

const interior = [[8,16],[24,16],[40,16],[56,16]];
const outcomes = [];
async function runAccepted(name, buf, pts, opts) {
  console.log(`\n=== ACCEPTED-PATH ${name} ===`);
  classifyGate(new Uint8Array(buf), name);
  try {
    const png = directDecodePng(new Uint8Array(buf), name);
    await samples(name + ' decodedPNG(direct)', png, pts);
  } catch (e) { console.log(`${name} direct decode FAILED ${String(e).slice(0, 250)}`); }
  try {
    const jpg = mirrorConvertJpg(new Uint8Array(buf), name, opts);
    console.log(` ${name} JPG bytes=${jpg.length} markers=${jpegMarkers(jpg)} SOI=${jpg[0].toString(16)},${jpg[1].toString(16)}`);
    await samples(name + ' JPG', jpg, pts);
    await writeFile(fileURLToPath(new URL(`./out-${name}.jpg`, import.meta.url)), jpg);
    outcomes.push(`${name}: CONVERT jpg=${jpg.length}B`);
    return jpg;
  } catch (e) {
    const code = ['tiffVariant','dimensions','invalid','encode'].includes(e.message) ? e.message : ('magick:' + String(e).slice(0, 160));
    console.log(` ${name} mirrorConvert FAILED code=${code}`);
    outcomes.push(`${name}: REFUSE(${code})`);
    return null;
  }
}
async function runRefusedGate(name, buf, pts) {
  console.log(`\n=== GATE-CASE ${name} ===`);
  const c = classifyGate(new Uint8Array(buf), name);
  try {
    const png = directDecodePng(new Uint8Array(buf), name);
    await samples(name + ' directPNG(bypassing gate)', png, pts);
    console.log(` ${name}: Magick CAN decode it directly; worker gate refuses before readImages`);
  } catch (e) { console.log(` ${name}: Magick direct decode also FAILED ${String(e).slice(0, 250)}`); }
  outcomes.push(`${name}: gate=${c.gate}`);
}

await runAccepted('bands-rgba', sharpRgba, interior);
await runAccepted('bands-rgba-w32', sharpRgba, [[4,8],[12,8],[20,8],[28,8]], { width: 32 });
await runAccepted('bands-rgba-q75', sharpRgba, interior, { quality: 75 });
await runAccepted('bands-rgb', sharpRgb, interior);
await runAccepted('bands-rgb-be-hand', handBeRgb, interior);
if (sharpGray) await runAccepted('bands-gray-tagged2-sharp', sharpGray, interior);
await runRefusedGate('bands-gray-photo1-hand', handGray1, interior);
await runRefusedGate('bands-cmyk-hand', handCmyk, interior);
if (sharpCmyk) await runRefusedGate('bands-cmyk-sharp', sharpCmyk, interior);
await runRefusedGate('bands-rgb-jpegcomp-ycbcr-sharp-default', sharpYcbcr, interior);
await runAccepted('sixteen-bit-rgb-hand', hand16, interior); // passes identify, validateFrames depth>8 throws tiffVariant
await runRefusedGate('palette-hand', await readFile(outDir + 'bands-palette-hand.tiff'), interior);
// oversize direct
console.log(`\n=== OVERSIZE wide-4097 ===`);
classifyGate(new Uint8Array(wide), 'wide-4097');
try { const jpg = mirrorConvertJpg(new Uint8Array(wide), 'wide-4097'); console.log(' wide unexpectedly converted', jpg.length); outcomes.push('wide-4097: CONVERT?!'); }
catch (e) { console.log(` wide mirrorConvert code=${e.message}`); outcomes.push(`wide-4097: REFUSE(${e.message})`); }
// mixed multipage hand
await runAccepted('mixed-rgb-gray-2page-hand', mixed, interior);

// ---------- multipage via Magick collection ----------
console.log(`\n=== MULTIPAGE via Magick collection ===`);
try {
  const p1raw = rawPixels(W, H, 3, (b) => page1Bands[b]);
  const p1png = await sharp(p1raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
  const p2raw = Buffer.alloc(48 * 24 * 3); for (let i = 0; i < 48 * 24; i++) { p2raw[i*3]=255; p2raw[i*3+1]=0; p2raw[i*3+2]=255; }
  const p2png = await sharp(p2raw, { raw: { width: 48, height: 24, channels: 3 } }).png().toBuffer();
  const img1 = MagickImage.create(new Uint8Array(p1png));
  const img2 = MagickImage.create(new Uint8Array(p2png));
  console.log(` page images created ${img1.width}x${img1.height}, ${img2.width}x${img2.height}`);
  const coll = MagickImageCollection.create();
  coll.push(img1); coll.push(img2);
  console.log(` collection length after push: ${coll.length}`);
  let mpBuf;
  try { mpBuf = writeFmt(coll, MagickFormat.Tiff, false); }
  catch (e) { console.log(' collection Tiff write FAILED', String(e).slice(0, 300)); }
  if (mpBuf) {
    await save('two-pages-magick.tiff', mpBuf);
    console.log(` multipage survey=${JSON.stringify(surveyTiff(new Uint8Array(mpBuf)))}`);
    await runAccepted('two-pages-magick', mpBuf, interior);
    // also decode without frameCount limit to see both pages via direct multi read
    const s2 = new MagickReadSettings({ format: MagickFormat.Tiff });
    const coll2 = MagickImageCollection.create();
    try { coll2.read(new Uint8Array(mpBuf), s2); console.log(` multipage full read len=${coll2.length} sizes=${[...coll2].map(i=>i.width+'x'+i.height).join(',')}`); } catch(e){ console.log(' multipage full read FAILED', String(e).slice(0,200)); }
    coll2.dispose();
  }
  coll.dispose();
} catch (e) { console.log(' multipage via collection FAILED', String(e).slice(0, 400)); outcomes.push('two-pages-magick: CREATION FAILED'); }

// bad bytes
console.log(`\n=== BAD BYTES ===`);
classifyGate(new Uint8Array(Buffer.from('not a tiff at all')), 'bad-bytes');
outcomes.push('bad-bytes: gate=invalid (expected)');
console.log(`\n=== OUTCOMES ===`);
for (const o of outcomes) console.log(' ' + o);
console.log('candidates dir:', (await readdir(outDir)).join(', '));
console.log('done');
