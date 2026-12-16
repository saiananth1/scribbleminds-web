import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for dng->tiff (conversionDefinition('dng','tiff')):
// identify(): TIFF branch — II*\0/MM\0*; CR2 brand check first; IFD0 tag 50706 (DNGVersion) => 'dng';
//   tag 262 photometric==2 => 'tiff'; otherwise undefined.
// worker (image-worker.ts): from !== expected('dng') => variantError(bytes, expected, name) ?? 'invalid'
//   (so a plain 8-bit RGB TIFF identifies 'tiff', variantError undefined => 'invalid' generic message;
//    a photometric!=2 or >8-bit TIFF-family survey => 'tiffVariant' message).
// readImages(from='dng'): MagickReadSettings{format:Dng, frameCount:1}; setDefine(Dng,'use-camera-wb',true)
//   (only raw define coded; no preview selection). ping -> validateFrames -> read -> validate;
//   per image: autoOrient(); icc ? transformColorSpace(sRGB profile) : colorSpace!==sRGB ? set sRGB;
//   resetPage(); strip(); depth=8.
// convert() single: resizeConversion fit-inside Lanczos (fields 1..4096 int or 'settings');
//   encode -> prepareOutput(tiff): image.settings.compression = CompressionMethod.Zip ONLY (line 273)
//   — no quality, no alpha removal/background (those are jpg-branch settings).
// verifyOutput: identify(bytes) must === 'tiff' (TIFF header + photometric 2 or DNGVersion in IFD0).
// Equivalence limits: Node uses repo x86 magick.wasm bytes; browser worker loads browser wasm and sets
//   ResourceLimits (4096/12.5MP) instead of the manual validateFrames mirror. sharp only decodes/measures
//   outputs here. TIFF byte counts are probe measurements, not a promise for every runtime/image; the
//   landing spec asserts header/tags/format/dims and exact pixels for every project and byte length only
//   where the probe justifies it (Chromium-strict, as in bmp-to-tiff-landing.spec.ts).

const SRC = fileURLToPath(new URL('../../tests/fixtures/image-tools/bayer.dng', import.meta.url));
const EXAMPLE = fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-tiff/bayer.dng', import.meta.url));
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);

const dng = await readFile(SRC);
await mkdir(fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-tiff', import.meta.url)), { recursive: true });
await copyFile(SRC, EXAMPLE);
const example = await readFile(EXAMPLE);
console.log(`fixture src=${SRC} bytes=${dng.length} sha16=${sha(dng)}`);
console.log(`fixture example copy bytes=${example.length} sha16=${sha(example)} identical=${dng.equals(example)}`);
console.log('header bytes 0..8:', [...dng.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join(' '),
  'ascii:', JSON.stringify(dng.subarray(0, 4).toString('latin1')));

{
  const view = new DataView(dng.buffer, dng.byteOffset, dng.byteLength);
  const le = true;
  const ifd = view.getUint32(4, le);
  const count = view.getUint16(ifd, le);
  console.log(`IFD0 offset=${ifd} count=${count} nextIFD=${view.getUint32(ifd + 2 + count * 12, le)}`);
  const wanted = new Set([256, 257, 258, 259, 262, 273, 274, 277, 278, 279, 284, 330, 33421, 33422, 50706, 50710, 50717, 50721, 50728, 50778]);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), n = view.getUint32(e + 4, le);
    if (!wanted.has(tag)) continue;
    let shown = '';
    if (type === 1) { const at = n <= 4 ? e + 8 : view.getUint32(e + 8, le); shown = `bytes=[${[...dng.subarray(at, at + n)]}]`; }
    else if (type === 3) shown = `shorts=[${n <= 2 ? view.getUint16(e + 8, le) : [...Array(n)].map((_, j) => view.getUint16(view.getUint32(e + 8, le) + j * 2, le)).join(',')}]`;
    else if (type === 4) shown = `longs=[${n === 1 ? view.getUint32(e + 8, le) : [...Array(n)].map((_, j) => view.getUint32(view.getUint32(e + 8, le) + j * 4, le)).join(',')}]`;
    console.log(` tag ${tag} type ${type} count ${n} ${shown}`);
  }
  const stripOff = (() => { for (let i = 0; i < count; i++) { const e = ifd + 2 + i * 12; if (view.getUint16(e, le) === 273) return view.getUint32(e + 8, le); } })();
  const W = 96, H = 64, raw = [];
  for (let i = 0; i < W * H; i++) raw.push(dng.readUInt16LE(stripOff + i * 2));
  console.log(`strip offset=${stripOff} raw16 min=${Math.min(...raw)} max=${Math.max(...raw)}`);
  for (const bx of [0, 32, 64]) {
    const ch = { R: [], G: [], B: [] };
    for (let y = 0; y < H; y++) for (let x = bx; x < bx + 32; x++) {
      const v = raw[y * W + x];
      if (x % 2 === 0 && y % 2 === 0) ch.R.push(v); else if (x % 2 === 1 && y % 2 === 0) ch.G.push(v);
      else if (x % 2 === 0 && y % 2 === 1) ch.G.push(v); else ch.B.push(v);
    }
    const uniq = (a) => [...new Set(a)];
    console.log(` raw band x=${bx}..${bx + 31}: R uniq=[${uniq(ch.R)}] G uniq=[${uniq(ch.G)}] B uniq=[${uniq(ch.B)}]`);
  }
}

// ---------- identify / variant mirrors ----------
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    for (let off = 8; off + 12 <= bytes.length;) {
      const len = view.getUint32(off), type = ascii(off + 4, 4);
      if (type === 'acTL') throw new Error('sequence');
      if (type === 'IDAT') return 'png';
      off += 12 + len;
    }
    return undefined;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (ascii(0, 2) === 'BM' && bytes.length > 54) return 'bmp';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  if (ascii(0, 6) === 'GIF89a' || ascii(0, 6) === 'GIF87a') return 'gif';
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    if (ascii(8, 4) === 'CR\x02\x00') return 'cr2';
    const ifd = view.getUint32(4, littleEndian);
    if (ifd > bytes.length - 2) return undefined;
    const count = view.getUint16(ifd, littleEndian);
    if (ifd + 2 + count * 12 > bytes.length) return undefined;
    let tiffRgb = false;
    for (let idx = ifd + 2; idx < ifd + 2 + count * 12; idx += 12) {
      const tag = view.getUint16(idx, littleEndian);
      if (tag === 50706) return 'dng';
      if (tag === 262) tiffRgb = view.getUint16(idx + 8, littleEndian) === 2;
    }
    return tiffRgb ? 'tiff' : undefined;
  }
  return undefined;
}
function surveyMirror(bytes) {
  if (bytes.length < 10) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  if (!le && view.getUint32(0) !== 0x4d4d002a) return undefined;
  const rs = (o) => view.getUint16(o, le), rl = (o) => view.getUint32(o, le);
  let next = rl(4), pages = 0, photometric, maxBits = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 1000) {
    const count = rs(next), end = next + 2 + count * 12;
    if (end + 4 > bytes.length) return undefined;
    pages++;
    for (let e = next + 2; e < end; e += 12) {
      const tag = rs(e); if (tag !== 258 && tag !== 262) continue;
      const type = rs(e + 2), total = rl(e + 4);
      if (total < 1 || total > 8) continue;
      let vals = [];
      if (type === 3 && total <= 2) vals = [rs(e + 8), rs(e + 10)].slice(0, total);
      else if (type === 4 && total === 1) vals = [rl(e + 8)];
      else if (type === 3) { const at = rl(e + 8); if (at + total * 2 > bytes.length) continue; for (let i = 0; i < total; i++) vals.push(rs(at + i * 2)); }
      else continue;
      if (tag === 262) photometric = vals[0]; else maxBits = Math.max(maxBits, ...vals);
    }
    next = rl(end); if (next === 0) break;
  }
  return pages > 0 ? { pages, photometric, maxBitsPerSample: maxBits } : undefined;
}
function variantMirror(bytes, expected, filename) {
  if (expected === 'psd' || (filename !== undefined && /\.psd$/i.test(filename))) return 'psdVariant';
  const t = surveyMirror(bytes);
  if (t && ((t.photometric !== undefined && t.photometric !== 2) || t.maxBitsPerSample > 8)) return 'tiffVariant';
  return undefined;
}
function synthTiff({ photometric, bits, withDngVersion }) {
  const tags = [[256, 4, 1, 96], [257, 4, 1, 64], [258, 3, 1, bits], [262, 3, 1, photometric]];
  if (withDngVersion) tags.push([50706, 1, 4, 0x00000401]);
  tags.sort((a, b) => a[0] - b[0]);
  const buf = Buffer.alloc(8 + 2 + tags.length * 12 + 4);
  buf.write('II*\0', 0, 'latin1'); buf.writeUInt32LE(8, 4); buf.writeUInt16LE(tags.length, 8);
  tags.forEach(([tag, type, n, val], i) => {
    const e = 10 + i * 12;
    buf.writeUInt16LE(tag, e); buf.writeUInt16LE(type, e + 2); buf.writeUInt32LE(n, e + 4);
    if (type === 3) buf.writeUInt16LE(val, e + 8); else buf.writeUInt32LE(val, e + 8);
  });
  buf.writeUInt32LE(0, 10 + tags.length * 12);
  return buf;
}
console.log('identifyMirror(bayer.dng)=', identifyMirror(dng), 'variant=', variantMirror(dng, 'dng', 'bayer.dng'));
const textBytes = Buffer.from('not a dng file at all');
console.log("text: identify=", identifyMirror(textBytes), 'variant=', variantMirror(textBytes, 'dng', 'notes.dng'), '-> worker: invalid');
const pngBytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
console.log("PNG-as-.dng: identify=", identifyMirror(pngBytes), 'variant=', variantMirror(pngBytes, 'dng', 'fake.dng'), '-> worker: invalid');
const rgb8Tiff = synthTiff({ photometric: 2, bits: 8, withDngVersion: false });
console.log(`synth TIFF RGB8 no50706: identify=${identifyMirror(rgb8Tiff)} survey=${JSON.stringify(surveyMirror(rgb8Tiff))} variant=${variantMirror(rgb8Tiff, 'dng', 'x.dng')} -> worker: invalid (from 'tiff' !== expected 'dng', no variant)`);
const cfaNoVer = synthTiff({ photometric: 32803, bits: 16, withDngVersion: false });
console.log(`synth TIFF CFA16 no50706: identify=${identifyMirror(cfaNoVer)} survey=${JSON.stringify(surveyMirror(cfaNoVer))} variant=${variantMirror(cfaNoVer, 'dng', 'x.dng')} -> worker: tiffVariant`);

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK bytes', wasm.length, 'CompressionMethod.Zip=', CompressionMethod.Zip);

function checkDimensionsMirror(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > 4096 || h > 4096 || w * h > 12_500_000) throw new Error('dimensions');
}
function readMirror(bytes, label, { cameraWb = true } = {}) {
  const settings = new MagickReadSettings({ format: MagickFormat.Dng, frameCount: 1 });
  if (cameraWb) settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true);
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping(cameraWb=${cameraWb}): len=${images.length} ${p.width}x${p.height} depth=${p.depth} cs=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha} format=${String(p.format)}`);
  checkDimensionsMirror(p.width, p.height);
  images.read(bytes, settings);
  checkDimensionsMirror(images[0].width, images[0].height);
  for (const image of images) {
    const before = `${image.width}x${image.height} cs=${String(image.colorSpace)} profiles=[${image.profileNames}]`;
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(`${label} icc branch: ${before} -> ${image.width}x${image.height}`);
    } else if (image.colorSpace !== ColorSpace.sRGB) {
      image.colorSpace = ColorSpace.sRGB;
      console.log(`${label} set sRGB: ${before} -> ${image.width}x${image.height}`);
    } else console.log(`${label} already sRGB: ${before} -> ${image.width}x${image.height}`);
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}
function writeFormat(image, format) { let out; image.write(format, (b) => { out = Uint8Array.from(b); }); return out; }
async function rawSharp(bytes) {
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { info: d.info, at: (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; }, data: d.data };
}
function surveyTiffOut(bytes, label) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  console.log(`${label} TIFF header hex=${Buffer.from(bytes.subarray(0, 8)).toString('hex')} le=${le} magic=${le ? view.getUint16(2, true) : view.getUint16(2, false)} identifyMirror=${identifyMirror(bytes)}`);
  const names = { 254: 'NewSubfileType', 256: 'ImageWidth', 257: 'ImageLength', 258: 'BitsPerSample', 259: 'Compression', 262: 'Photometric', 273: 'StripOffsets', 277: 'SamplesPerPixel', 278: 'RowsPerStrip', 279: 'StripByteCounts', 284: 'PlanarConfig', 296: 'ResolutionUnit', 317: 'Predictor', 338: 'ExtraSamples', 339: 'SampleFormat' };
  const tags = {};
  let next = view.getUint32(4, le), pages = 0;
  while (next >= 8 && pages < 10) {
    const count = view.getUint16(next, le); pages++;
    console.log(` ${label} IFD${pages} @${next} entries=${count}`);
    for (let e = next + 2; e < next + 2 + count * 12; e += 12) {
      const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), total = view.getUint32(e + 4, le);
      let val;
      if (type === 3) val = total <= 2 ? [view.getUint16(e + 8, le), view.getUint16(e + 10, le)].slice(0, total) : (() => { const at = view.getUint32(e + 8, le); const a = []; for (let i = 0; i < total; i++) a.push(view.getUint16(at + i * 2, le)); return a; })();
      else if (type === 4) val = total === 1 ? [view.getUint32(e + 8, le)] : (() => { const at = view.getUint32(e + 8, le); const a = []; for (let i = 0; i < total; i++) a.push(view.getUint32(at + i * 4, le)); return a; })();
      else if (type === 1 || type === 7) val = [view.getUint8(e + 8)];
      else val = `type${type} total${total}`;
      tags[tag] = val;
      console.log(`   tag ${tag} ${names[tag] || ''} =`, val);
    }
    next = view.getUint32(next + 2 + count * 12, le);
    if (!next) break;
  }
  console.log(` ${label} pages=${pages} allTags=${Object.keys(tags).join(',')} has50706=${tags[50706] !== undefined} photometric32803Present=${JSON.stringify(tags[262]) === '[32803]'}`);
  return tags;
}
function diffPixels(refAt, gotAt, w, h, label) {
  let mx = 0, diffPx = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = gotAt(x, y), b = refAt(x, y);
    let any = false;
    for (let c = 0; c < 4; c++) { const df = Math.abs(a[c] - b[c]); if (df > mx) mx = df; if (df) any = true; }
    if (any) diffPx++;
  }
  console.log(`${label} vs decoded-PNG mirror: maxAbs=${mx} differingPixels=${diffPx}/${w * h}`);
  return { mx, diffPx };
}
function convertTiffMirror(images, label, { resizeWidth } = {}) {
  const image = images[0];
  console.log(`${label} decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} cs=${String(image.colorSpace)}`);
  if (resizeWidth !== undefined) {
    const tw = Math.max(1, Math.round(image.width * (resizeWidth / image.width)));
    const th = Math.max(1, Math.round(image.height * (resizeWidth / image.width)));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(`${label} resize -> ${tw}x${th} Lanczos`);
  }
  image.settings.compression = CompressionMethod.Zip;
  console.log(`${label} prepareOutput(tiff): compression=${image.settings.compression} (Zip=${CompressionMethod.Zip}) quality=${image.quality} hasAlpha=${image.hasAlpha}`);
  const out = writeFormat(image, MagickFormat.Tiff);
  console.log(`${label} verifyOutput: identifyMirror(out)=${identifyMirror(out)}`);
  return out;
}

let decWithWb = null;
{
  const images = readMirror(new Uint8Array(dng), 'DECODE-WB');
  decWithWb = await rawSharp(writeFormat(images[0], MagickFormat.Png));
  console.log(`DECODE-WB png info ${decWithWb.info.width}x${decWithWb.info.height} ch=${decWithWb.info.channels}`);
  for (const [x, y] of [[16, 32], [48, 32], [80, 32], [31, 32], [32, 32], [63, 32], [64, 32], [0, 0]]) console.log(` DECODE-WB pixel ${x},${y} = [${decWithWb.at(x, y)}]`);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(dng), 'DECODE-NOWB', { cameraWb: false });
  const dec = await rawSharp(writeFormat(images[0], MagickFormat.Png));
  diffPixels((x, y) => decWithWb.at(x, y), (x, y) => dec.at(x, y), 96, 64, 'NOWB-vs-WB');
  images.dispose();
}
// default TIFF
{
  const images = readMirror(new Uint8Array(dng), 'A-def');
  const tiff = convertTiffMirror(images, 'A-def');
  await writeFile(fileURLToPath(new URL('./bayer.tiff', import.meta.url)), tiff);
  console.log(`A-def TIFF bytes=${tiff.length}`);
  surveyTiffOut(tiff, 'A-def');
  console.log(' A-def sharp meta', JSON.stringify(await sharp(tiff).metadata()));
  const got = await rawSharp(tiff);
  diffPixels((x, y) => decWithWb.at(x, y), (x, y) => got.at(x, y), 96, 64, 'A-def TIFF');
  for (const [x, y] of [[16, 32], [48, 32], [80, 32], [31, 32], [32, 32], [63, 32], [64, 32], [0, 0], [95, 63]]) console.log(` A-def TIFF pixel ${x},${y} decoded=[${decWithWb.at(x, y)}] got=[${got.at(x, y)}]`);
  images.dispose();
}
// width fit 48
{
  const images = readMirror(new Uint8Array(dng), 'B-w48');
  const tiff = convertTiffMirror(images, 'B-w48', { resizeWidth: 48 });
  await writeFile(fileURLToPath(new URL('./bayer-w48.tiff', import.meta.url)), tiff);
  console.log(`B-w48 TIFF bytes=${tiff.length}`);
  surveyTiffOut(tiff, 'B-w48');
  console.log(' B-w48 sharp meta', JSON.stringify(await sharp(tiff).metadata()));
  const got = await rawSharp(tiff);
  for (const [x, y] of [[8, 16], [24, 16], [40, 16], [0, 0], [47, 31]]) console.log(` B-w48 TIFF pixel ${x},${y} got=[${got.at(x, y)}]`);
  images.dispose();
}
// pinned refusals (probe only; browser worker refuses earlier at identify for text/cfaNoVer)
for (const [label, bytes] of [['text-pinned', textBytes], ['cfaNoVer-pinned', cfaNoVer], ['rgb8-pinned', rgb8Tiff]]) {
  try {
    const images = readMirror(new Uint8Array(bytes), `REFUSE-${label}`);
    images.dispose(); console.log(`REFUSE-${label} unexpectedly succeeded`);
  } catch (e) { console.log(`REFUSE-${label} threw:`, String(e?.message ?? e).slice(0, 300)); }
}
console.log('done');
