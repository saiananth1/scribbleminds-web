import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for dng->webp (definition.ts:
// conversionDefinition('dng','webp'); processor.ts: imageProcessor({from:'dng',to:'webp'})):
// identify(): TIFF branch — littleEndian (II*\0, 49 49 2A 00) or MM\0* (4D 4D 00 2A);
//   CR2 brand at bytes 8-11 first; IFD0 tag 50706 (DNGVersion) => 'dng';
//   tag 262 (PhotometricInterpretation) of 2 => 'tiff'; otherwise undefined.
//   A file <12 B, or whose IFD offset/count runs past EOF, returns undefined.
// worker (image-worker.ts): from !== expected('dng') (or no identify) =>
//   variantError(bytes, expected, name) ?? 'invalid'.
//   variantError: surveyTiff pages/photometric>=/maxBitsPerSample; photometric !==2
//   (when present) OR maxBitsPerSample > 8 => 'tiffVariant' message
//   "Only 8-bit RGB or RGBA TIFF files are supported. ...".
// readImages(from='dng'): NOT animated (only gif/webp inputs are), so
//   MagickReadSettings{format:Dng, frameCount:1};
//   settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true)  <-- the ONLY raw define coded.
//   No code sets a preview/thumbnail define or selects an IFD. ping; validateFrames
//   (1..4096 px/side, <=12,500,000 px, canvas check); read; validateFrames again;
//   per image: autoOrient(); icc present ? transformColorSpace(sRGB) : colorSpace!==sRGB ? set sRGB;
//   resetPage(); strip(); depth=8.
// convert() single-image branch: resizeConversion (fit-inside Lanczos, fields 1..4096 int or
//   'settings'; blank=no-op); encode -> prepareOutput(webp) EXACTLY:
//   image.quality = quality ?? 100;
//   image.settings.setDefine(WebP, 'lossless', quality === undefined);
//   image.settings.setDefine(WebP, 'method', 3);
//   NO alpha removal for webp (only jpg branch removes alpha; CFA decode has no alpha anyway).
//   write(WebP) with verifyOutput: identify(bytes) must === 'webp' (RIFF/WEBP check).
// Output name (process-image.ts): original base name, extension replaced, path/control chars
//   -> '_', empty base falls back to 'image' => photo.dng -> photo.webp (extension from task.to).
// Equivalence limits: Node uses the repo x86 magick.wasm bytes with initializeImageMagick (the
//   browser worker uses the browser wasm via URL and sets ResourceLimits 4096/12.5MP instead of
//   the manual validateFrames mirror below); sharp only decodes/measures outputs in Node, it is
//   not in the browser path. WebP byte counts are probe measurements for this tiny flat picture,
//   not a promise for every runtime/image. Browser pixel agreement within the tolerances logged
//   here is asserted by tests/dng-to-webp-landing.spec.ts, not proven here.

const SRC = fileURLToPath(new URL('../../tests/fixtures/image-tools/bayer.dng', import.meta.url));
const EXAMPLE = fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-webp/bayer.dng', import.meta.url));
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);

const dng = await readFile(SRC);
await mkdir(fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-webp', import.meta.url)), { recursive: true });
await copyFile(SRC, EXAMPLE);
const example = await readFile(EXAMPLE);
console.log(`fixture src=${SRC} bytes=${dng.length} sha16=${sha(dng)} fullSha256=${createHash('sha256').update(dng).digest('hex')}`);
console.log(`fixture example copy bytes=${example.length} sha16=${sha(example)} identical=${dng.equals(example)}`);
console.log('header bytes 0..8:', [...dng.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join(' '),
  'ascii:', JSON.stringify(dng.subarray(0, 4).toString('latin1')));

// ---- TIFF tag parse (little-endian fixture) ----
{
  const view = new DataView(dng.buffer, dng.byteOffset, dng.byteLength);
  const le = true;
  const ifd = view.getUint32(4, le);
  const count = view.getUint16(ifd, le);
  console.log(`IFD0 offset=${ifd} count=${count} nextIFD=${view.getUint32(ifd + 2 + count * 12, le)} (0 = no second IFD / no preview IFD chain)`);
  const wanted = new Set([256, 257, 258, 259, 262, 273, 274, 277, 278, 279, 284, 330, 33421, 33422, 50706, 50707, 50708, 50710, 50711, 50714, 50717, 50721, 50728, 50778]);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), n = view.getUint32(e + 4, le);
    if (!wanted.has(tag)) continue;
    const valBytes = dng.subarray(e + 8, e + 12);
    let shown = '';
    if (type === 1) { const at = n <= 4 ? e + 8 : n; shown = `bytes=[${[...dng.subarray(at, at + n)]}]`; }
    else if (type === 2) shown = `str=${JSON.stringify(dng.subarray(view.getUint32(e + 8, le), view.getUint32(e + 8, le) + n).toString('latin1'))}`;
    else if (type === 3) shown = `shorts=[${n <= 2 ? view.getUint16(e + 8, le) : [...Array(n)].map((_, j) => view.getUint16(n + j * 2, le)).join(',')}]`;
    else if (type === 4) shown = `longs=[${n === 1 ? view.getUint32(e + 8, le) : [...Array(n)].map((_, j) => view.getUint32(n + j * 4, le)).join(',')}]`;
    else if (type === 5) shown = `rationals=[${[...Array(n)].map((_, j) => `${view.getUint32(view.getUint32(e + 8, le) + j * 8, le)}/${view.getUint32(view.getUint32(e + 8, le) + j * 8 + 4, le)}`).join(',')}]`;
    else if (type === 10) shown = `srationals=[${[...Array(n)].map((_, j) => `${view.getInt32(view.getUint32(e + 8, le) + j * 8, le)}/${view.getInt32(view.getUint32(e + 8, le) + j * 8 + 4, le)}`).join(',')}]`;
    console.log(` tag ${tag} type ${type} count ${n} rawValField=[${[...valBytes].join(',')}] ${shown}`);
  }
  const stripOff = (() => { for (let i = 0; i < count; i++) { const e = ifd + 2 + i * 12; if (view.getUint16(e, le) === 273) return view.getUint32(e + 8, le); } })();
  const W = 96, H = 64;
  const raw = [];
  for (let i = 0; i < W * H; i++) raw.push(dng.readUInt16LE(stripOff + i * 2));
  console.log(`strip offset=${stripOff} raw16 min=${Math.min(...raw)} max=${Math.max(...raw)}`);
  for (const [bx] of [[0], [32], [64]]) {
    const ch = { R: [], G: [], B: [] };
    for (let y = 0; y < H; y++) for (let x = bx; x < bx + 32; x++) {
      const v = raw[y * W + x];
      if (x % 2 === 0 && y % 2 === 0) ch.R.push(v); else if (x % 2 === 1 && y % 2 === 0) ch.G.push(v);
      else if (x % 2 === 0 && y % 2 === 1) ch.G.push(v); else ch.B.push(v);
    }
    const uniq = (a) => [...new Set(a)];
    console.log(` raw band x=${bx}..${bx + 31}: R uniq=[${uniq(ch.R)}] G uniq=[${uniq(ch.G)}] B uniq=[${uniq(ch.B)}] (CFA pattern bytes 0,1,1,2 = R,G,G,B)`);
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
  if (bytes.length >= 16 && ascii(4, 4) === 'ftyp') {
    const end = view.getUint32(0);
    const brands = [ascii(8, 4)];
    for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
    if (brands.some((b) => ['avis', 'hevc', 'hevx', 'msf1'].includes(b))) throw new Error('sequence');
    if (brands.includes('avif')) return 'avif';
    if (brands.some((b) => ['heic', 'heix', 'heim', 'heis', 'hevm', 'hevs'].includes(b))) return 'heic';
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
function variantMirror(bytes) {
  const t = surveyMirror(bytes);
  if (t && ((t.photometric !== undefined && t.photometric !== 2) || t.maxBitsPerSample > 8)) return 'tiffVariant';
  return undefined;
}
console.log('identifyMirror(bayer.dng)=', identifyMirror(dng), 'variantMirror=', variantMirror(dng));

const textBytes = Buffer.from('not a dng file at all');
console.log("identifyMirror(text)=", identifyMirror(textBytes), 'variant=', variantMirror(textBytes), '-> worker: invalid');
function synthTiff({ photometric, bits, withDngVersion }) {
  const tags = [
    [256, 4, 1, 96], [257, 4, 1, 64], [258, 3, 1, bits], [262, 3, 1, photometric],
  ];
  if (withDngVersion) tags.push([50706, 1, 4, 0x00000401]);
  tags.sort((a, b) => a[0] - b[0]);
  const buf = Buffer.alloc(8 + 2 + tags.length * 12 + 4);
  buf.write('II*\0', 0, 'latin1'); buf.writeUInt32LE(8, 4); buf.writeUInt16LE(tags.length, 8);
  tags.forEach(([tag, type, n, val], i) => {
    const e = 10 + i * 12;
    buf.writeUInt16LE(tag, e); buf.writeUInt16LE(type, e + 2); buf.writeUInt32LE(n, e + 4);
    if (type === 3) { buf.writeUInt16LE(val, e + 8); } else buf.writeUInt32LE(val, e + 8);
  });
  buf.writeUInt32LE(0, 10 + tags.length * 12);
  return buf;
}
const cfaNoVer = synthTiff({ photometric: 32803, bits: 16, withDngVersion: false });
console.log(`synth TIFF CFA16 no50706: bytes=${cfaNoVer.length} identify=${identifyMirror(cfaNoVer)} survey=${JSON.stringify(surveyMirror(cfaNoVer))} variant=${variantMirror(cfaNoVer)} -> worker: tiffVariant ("Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.")`);
const rgb8Tiff = synthTiff({ photometric: 2, bits: 8, withDngVersion: false });
console.log(`synth TIFF RGB8 no50706: identify=${identifyMirror(rgb8Tiff)} variant=${variantMirror(rgb8Tiff)} -> worker: invalid (from='tiff' !== expected 'dng')`);
const truncated = Buffer.alloc(20); truncated.write('II*\0', 0, 'latin1'); truncated.writeUInt32LE(8, 4); truncated.writeUInt16LE(23, 8);
console.log(`truncated TIFF header (claims 23 entries, 20 B): identify=${identifyMirror(truncated)} variant=${variantMirror(truncated)} -> worker: invalid`);
const pngBytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
console.log(`PNG bytes named .dng: identify=${identifyMirror(pngBytes)} variant=${variantMirror(pngBytes)} -> worker: invalid ("This file could not be read as a supported image. Choose a valid file in one of the listed formats.")`);

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

let decWithWb = null;
function readMirror(bytes, label, { cameraWb = true } = {}) {
  const t0 = Date.now();
  const settings = new MagickReadSettings({ format: MagickFormat.Dng, frameCount: 1 });
  if (cameraWb) settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true);
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping(cameraWb=${cameraWb}): len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha} format=${String(p.format)}`);
  if (p.width < 1 || p.height < 1 || p.width > 4096 || p.height > 4096 || p.width * p.height > 12_500_000) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    const before = `${image.width}x${image.height} cs=${String(image.colorSpace)} profiles=[${image.profileNames}]`;
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) { console.log(`${label} icc present: code transforms to sRGB profile (branch not exercised by fixture)`); }
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no transform`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} cs=${String(image.colorSpace)} elapsedMs=${Date.now() - t0}`);
  }
  return images;
}
function pngTransport(image) { let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); }); return out; }
async function rawPixels(pngBuf) {
  const d = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { info: d.info, at: (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; }, data: d.data };
}
function riffChunks(buf) {
  const chunks = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const type = buf.subarray(off, off + 4).toString('ascii');
    const size = buf.readUInt32LE(off + 4);
    chunks.push(`${JSON.stringify(type)}@${off} size=${size}`);
    off += 8 + size + (size % 2);
  }
  return chunks.join(' ');
}
function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  // prepareOutput(webp) EXACTLY as coded in image-codecs.ts:261-272
  image.quality = quality ?? 100;
  image.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
  image.settings.setDefine(MagickFormat.WebP, 'method', 3);
  console.log(`${label} prepareOutput(webp): quality-field=${quality} -> image.quality=${image.quality} lossless-define=${quality === undefined} method=3 (no alpha removal)`);
  let out; image.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  console.log(`${label} verifyOutput: identifyMirror(out)=${identifyMirror(out)} RIFF=${Buffer.from(out.subarray(0, 4)).toString('ascii')} WEBP=${Buffer.from(out.subarray(8, 12)).toString('ascii')} chunks: ${riffChunks(Buffer.from(out))}`);
  return out;
}
async function describeWebp(bytes, label, ref) {
  console.log(`${label} WebP bytes=${bytes.length} RIFF=${Buffer.from(bytes.subarray(0, 4)).toString('ascii')} WEBP=${Buffer.from(bytes.subarray(8, 12)).toString('ascii')} firstChunk=${JSON.stringify(Buffer.from(bytes.subarray(12, 16)).toString('ascii'))} chunks: ${riffChunks(Buffer.from(bytes))}`);
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space} depth=${meta.depth} compression=${meta.compression}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  if (ref && d.info.width === ref.info.width && d.info.height === ref.info.height) {
    let mx = 0, sum = 0, n = 0, over4 = 0, over8 = 0, over16 = 0, maxAlpha = 0;
    for (let y = 0; y < d.info.height; y++) for (let x = 0; x < d.info.width; x++) {
      const a = px(x, y), b = ref.at(x, y);
      for (let c = 0; c < 4; c++) { const df = Math.abs(a[c] - b[c]); if (c < 3) { if (df > mx) mx = df; sum += df; n++; if (df > 4) over4++; if (df > 8) over8++; if (df > 16) over16++; } else if (df > maxAlpha) maxAlpha = df; }
    }
    console.log(`${label} deviation vs decoded-raw mirror(PNG): maxAbsRGB=${mx} meanAbsRGB=${(sum / n).toFixed(3)} maxAlphaDiff=${maxAlpha} channels>4=${over4} >8=${over8} >16=${over16} of ${n}`);
    // buckets: join columns x30-33 & x62-65 (the 4 columns either side of the blend
    // columns x31/x32 and x63/x64), near-join x28-29,x34-35,x60-61,x66-67, else interior.
    const joinCols = new Set([30,31,32,33,62,63,64,65]);
    const nearCols = new Set([28,29,34,35,60,61,66,67]);
    const buckets = { join8: {mx:0,sum:0,n:0,over16:0}, near8: {mx:0,sum:0,n:0,over16:0}, interior: {mx:0,sum:0,n:0,over16:0} };
    for (let y = 0; y < d.info.height; y++) for (let x = 0; x < d.info.width; x++) {
      const b = joinCols.has(x) ? buckets.join8 : nearCols.has(x) ? buckets.near8 : buckets.interior;
      const a = px(x, y), r = ref.at(x, y);
      for (let c = 0; c < 3; c++) { const df = Math.abs(a[c]-r[c]); if (df>b.mx)b.mx=df; b.sum+=df; b.n++; if(df>16)b.over16++; }
    }
    for (const [k,v] of Object.entries(buckets)) console.log(` ${label} deviation ${k}: max=${v.mx} mean=${(v.sum/v.n).toFixed(3)} channels>16=${v.over16} of ${v.n}`);
    let worst = null;
    for (let y = 0; y < d.info.height; y++) for (let x = 0; x < d.info.width; x++) { const a = px(x, y), b = ref.at(x, y); for (let c = 0; c < 3; c++) { const df = Math.abs(a[c] - b[c]); if (!worst || df > worst.df) worst = { x, y, c, df, got: a, ref: b }; } }
    console.log(` ${label} worst: ${JSON.stringify(worst)}`);
    // per-pixel exactness count
    let exactPx = 0;
    for (let y = 0; y < d.info.height; y++) for (let x = 0; x < d.info.width; x++) { const a=px(x,y), b=ref.at(x,y); if (a.every((v,i)=>v===b[i])) exactPx++; }
    console.log(` ${label} exactly-equal pixels: ${exactPx}/${d.info.width*d.info.height}`);
  }
  return { meta, px, raw: d };
}

// decoded (no WebP) pixel grid WITH coded define
{
  const images = readMirror(new Uint8Array(dng), 'DECODE-WB');
  const dec = await rawPixels(pngTransport(images[0]));
  decWithWb = dec;
  console.log(`DECODE-WB png info ${dec.info.width}x${dec.info.height} ch=${dec.info.channels}`);
  {
    let start = 0; const row = (x) => dec.at(x, 32).slice(0, 3).join(',');
    const runs = [];
    for (let x = 1; x <= 96; x++) if (x === 96 || row(x) !== row(start)) { runs.push(`x${start}-${x - 1}=[${row(start)}]`); start = x; }
    console.log(` DECODE-WB y=32 column runs: ${runs.join(' ')}`);
    for (const [x, y] of [[16, 32], [48, 32], [80, 32], [31, 32], [32, 32], [63, 32], [64, 32], [16, 8], [48, 56], [80, 56]]) console.log(` DECODE-WB centre/edge pixel ${x},${y} = [${dec.at(x, y)}]`);
    // row parity around joins
    for (const y of [0,1,2,3,32,33]) console.log(` DECODE-WB y=${y} joins x31=[${dec.at(31,y)}] x32=[${dec.at(32,y)}] x63=[${dec.at(63,y)}] x64=[${dec.at(64,y)}] centres [${dec.at(16,y)}] [${dec.at(48,y)}] [${dec.at(80,y)}]`);
    let rowDiff = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) { const a = dec.at(x, y), b = dec.at(x, 32); if (a.some((v, i) => v !== b[i])) rowDiff++; }
    console.log(` DECODE-WB pixels differing from y=32 row: ${rowDiff}/6144`);
  }
  images.dispose();
}
// decoded WITHOUT the define (probe-only variant to see if fixture pixels move)
{
  const images = readMirror(new Uint8Array(dng), 'DECODE-NOWB', { cameraWb: false });
  const dec = await rawPixels(pngTransport(images[0]));
  let mx = 0, sum = 0, n = 0, diffPx = 0;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) {
    const a = dec.at(x, y), b = decWithWb.at(x, y); let any = false;
    for (let c = 0; c < 4; c++) { const df = Math.abs(a[c] - b[c]); if (df > mx) mx = df; sum += df; n++; if (df) any = true; }
    if (any) diffPx++;
  }
  console.log(`DECODE-NOWB vs WITH-WB: maxAbs=${mx} meanAbs=${(sum / n).toFixed(4)} differingPixels=${diffPx}/6144`);
  images.dispose();
}
// case A blank quality (lossless branch)
{
  const images = readMirror(new Uint8Array(dng), 'A-blank');
  const webp = convertMirror(images, 'A-blank');
  await writeFile(fileURLToPath(new URL('./bayer.webp', import.meta.url)), webp);
  const r = await describeWebp(webp, 'A-blank', decWithWb);
  for (const [x, y] of [[16, 32], [48, 32], [80, 32], [31, 32], [32, 32], [63, 32], [64, 32]]) console.log(` A-blank pixel ${x},${y} decoded=[${decWithWb.at(x, y)}] got=[${r.px(x, y)}]`);
  images.dispose();
}
// case B width 48, quality blank
{
  const images = readMirror(new Uint8Array(dng), 'B-w48');
  const webp = convertMirror(images, 'B-w48-blank', { width: 48 });
  await writeFile(fileURLToPath(new URL('./bayer-w48.webp', import.meta.url)), webp);
  const r = await describeWebp(webp, 'B-w48-blank', null);
  for (const [x, y] of [[4, 16], [8, 16], [12, 16], [20, 16], [24, 16], [28, 16], [36, 16], [40, 16], [44, 16]]) console.log(` B-w48 pixel ${x},${y} got=[${r.px(x, y)}]`);
  images.dispose();
}
// case Q75 typed (lossy branch) + Q100 typed (still lossy per coded lossless===undefined test)
for (const q of [75, 100]) {
  const images = readMirror(new Uint8Array(dng), `Q${q}`);
  const webp = convertMirror(images, `Q${q}`, { quality: q });
  await writeFile(fileURLToPath(new URL(`./bayer-q${q}.webp`, import.meta.url)), webp);
  const r = await describeWebp(webp, `Q${q}`, decWithWb);
  for (const [x, y] of [[16, 32], [48, 32], [80, 32], [31, 32], [32, 32], [63, 32], [64, 32], [12, 8], [84, 56]]) console.log(` Q${q} pixel ${x},${y} decoded=[${decWithWb.at(x, y)}] got=[${r.px(x, y)}]`);
  images.dispose();
}
// magick-pinned refusal checks (probe only; browser worker refuses earlier at identify)
{
  try {
    const images = readMirror(new Uint8Array(textBytes), 'REFUSE-text-pinned');
    images.dispose(); console.log('REFUSE-text-pinned unexpectedly succeeded');
  } catch (e) { console.log('REFUSE-text-pinned threw:', String(e?.message ?? e).slice(0, 400)); }
}
{
  try {
    const images = readMirror(new Uint8Array(cfaNoVer), 'REFUSE-cfaNoVer-pinned');
    images.dispose(); console.log('REFUSE-cfaNoVer-pinned unexpectedly succeeded');
  } catch (e) { console.log('REFUSE-cfaNoVer-pinned threw:', String(e?.message ?? e).slice(0, 400)); }
}
console.log('done');
