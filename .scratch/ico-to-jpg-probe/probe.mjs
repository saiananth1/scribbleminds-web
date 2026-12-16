import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for ico->jpg:
// identify ICO (line ~158): bytes>8 && u16le(0)===0 && u16le(2)===1 && u16le(4)>0 -> 'ico' (ICONDIR reserved/type/count)
// largestIcoEntry(bytes): count=u16le(4); if count<1||6+count*16>len return 0; area=(byteW||256)*(byteH||256) (0 means 256);
//   strictly area>bestArea updates best, so first entry wins an area tie.
// readImages(bytes,'ico'): animated=false (gif/webp only) => frameCount:1, plus frameIndex:largestIcoEntry(bytes) for ico only.
//   ping->validateFrames->read->validateFrames (checkDimensions 4096/12.5MP, >48 frames->dimensions; animation-pixel cap not applied, not animated)
//   -> per image autoOrient, icc? transform sRGB : !=sRGB set sRGB, resetPage, strip, depth=8.
// convert(images,'jpg',fields): length 1 (frameCount 1) => still branch resizeConversion(images[0]) Lanczos fit-inside; encode(images[0])
// prepareOutput jpg verbatim: image.backgroundColor = MagickColors.White; image.alpha(AlphaAction.Remove); image.quality = quality ?? 92;
// verifyOutput: identify(out)==='jpg' (FF D8 FF) else 'encode'.
// Equivalence limits: Node repo x86 magick.wasm; sharp only builds entry PNGs and measures pixels. Browser assertions:
//   SOI/dims/pixels within measured tolerance + broad byte ranges, NOT byte identity across wasm runtimes.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/ico-to-jpg/', import.meta.url));
await mkdir(fxDir, { recursive: true });
await mkdir(here, { recursive: true });

// ---------- build PNG entries with sharp ----------
async function pngSolid(w, h, [r, g, b, a = 255]) {
  const buf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { buf[i * 4] = r; buf[i * 4 + 1] = g; buf[i * 4 + 2] = b; buf[i * 4 + 3] = a; }
  return sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
// Main 64x64 entry: left half opaque red 220,36,34; top-right quarter transparent (0,0,0,0); bottom-right opaque blue 32,120,208
async function pngMain64() {
  const w = 64, h = 64; const buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (x < 32) { buf[i] = 220; buf[i + 1] = 36; buf[i + 2] = 34; buf[i + 3] = 255; }
    else if (y < 32) { buf[i] = 0; buf[i + 1] = 0; buf[i + 2] = 0; buf[i + 3] = 0; }
    else { buf[i] = 32; buf[i + 1] = 120; buf[i + 2] = 208; buf[i + 3] = 255; }
  }
  return sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

const GREEN = [36, 180, 90, 255];
const YELLOW = [238, 196, 48, 255];
const PURPLE = [128, 0, 200, 255];
const png16green = await pngSolid(16, 16, GREEN);
const png32yellow = await pngSolid(32, 32, YELLOW);
const png64main = await pngMain64();
const png64green = await pngSolid(64, 64, GREEN);
const png256purple = await pngSolid(256, 256, PURPLE);
const png64semi = await pngSolid(64, 64, [100, 150, 200, 128]);
console.log('entry PNG bytes: 16green', png16green.length, '32yellow', png32yellow.length, '64main', png64main.length, '64green', png64green.length, '256purple', png256purple.length, '64semi', png64semi.length);
for (const [name, p] of [['16green', png16green], ['32yellow', png32yellow], ['64main', png64main]]) {
  console.log(name, 'meta', JSON.stringify(await sharp(p).metadata()));
}

// ---------- hand-build ICO (ICONDIR + 16-byte entries + PNG payloads) ----------
function buildIco(entries) {
  // entries: [{width,height,png,label}]
  const n = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(n, 4);
  const dir = Buffer.alloc(16 * n);
  let offset = 6 + 16 * n;
  entries.forEach((e, idx) => {
    const o = idx * 16;
    dir[o] = e.width === 256 ? 0 : e.width;
    dir[o + 1] = e.height === 256 ? 0 : e.height;
    dir[o + 2] = 0; // colour count (unused for PNG entries)
    dir[o + 3] = 0; // reserved
    dir.writeUInt16LE(1, o + 4); // planes
    dir.writeUInt16LE(32, o + 6); // bit count
    dir.writeUInt32LE(e.png.length, o + 8); // bytesInRes
    dir.writeUInt32LE(offset, o + 12); // imageOffset
    offset += e.png.length;
  });
  return Buffer.concat([header, dir, ...entries.map(e => e.png)]);
}

function parseIco(bytes, label) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const reserved = v.getUint16(0, true), type = v.getUint16(2, true), count = v.getUint16(4, true);
  console.log(`ICONDIR ${label}: bytes=${bytes.length} reserved=${reserved} type=${type} count=${count}`);
  const out = [];
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16;
    const wb = bytes[o], hb = bytes[o + 1];
    const bits = v.getUint16(o + 6, true), inRes = v.getUint32(o + 8, true), off = v.getUint32(o + 12, true);
    const sig = Buffer.from(bytes.subarray(off, off + 4)).toString('hex');
    console.log(`  entry[${i}] dirByte ${wb}x${hb} (-> ${wb || 256}x${hb || 256}) planes=${v.getUint16(o + 4, true)} bits=${bits} bytesInRes=${inRes} imageOffset=${off} payloadSig=${sig}`);
    out.push({ index: i, dirW: wb || 256, dirH: hb || 256, inRes, off });
  }
  return { reserved, type, count, entries: out };
}

// Mirror of largestIcoEntry from image-codecs.ts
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
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 8 && v.getUint16(0, true) === 0 && v.getUint16(2, true) === 1 && v.getUint16(4, true) > 0) return 'ico';
  return 'other/undefined';
}

// Fixtures: test assets only (never served by landing guide)
const multiIco = buildIco([
  { width: 16, height: 16, png: png16green, label: '16green' },
  { width: 64, height: 64, png: png64main, label: '64main' },
  { width: 32, height: 32, png: png32yellow, label: '32yellow' },
]);
const reversedIco = buildIco([
  { width: 64, height: 64, png: png64main, label: '64main' },
  { width: 32, height: 32, png: png32yellow, label: '32yellow' },
  { width: 16, height: 16, png: png16green, label: '16green' },
]);
const singleIco = buildIco([{ width: 64, height: 64, png: png64main, label: '64main' }]);

await writeFile(fxDir + 'multi.ico', multiIco);
await writeFile(fxDir + 'reversed.ico', reversedIco);
await writeFile(fxDir + 'single.ico', singleIco);

for (const [label, ico] of [['multi', multiIco], ['reversed', reversedIco], ['single', singleIco]]) {
  parseIco(ico, label);
  console.log(label, 'identifyMirror=', identifyMirror(ico), 'largestIcoEntry=', largestIcoEntry(new Uint8Array(ico)), '(areas: 16x16=256, 64x64=4096, 32x32=1024)');
}
// probe-only ICOS
const tieA = buildIco([{ width: 64, height: 64, png: png64main }, { width: 64, height: 64, png: png64green }]);
const tieB = buildIco([{ width: 64, height: 64, png: png64green }, { width: 64, height: 64, png: png64main }]);
const zero256 = buildIco([{ width: 64, height: 64, png: png64main }, { width: 256, height: 256, png: png256purple }]);
const semiIco = buildIco([{ width: 64, height: 64, png: png64semi }]);
for (const [label, ico] of [['tieA main-first', tieA], ['tieB green-first', tieB], ['zero256', zero256], ['semi single', semiIco]]) {
  parseIco(ico, label); console.log(label, 'largestIcoEntry=', largestIcoEntry(new Uint8Array(ico)));
}

// ---------- Magick mirror ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm); console.log('init OK');

const maxDimension = 4096, maxPixels = 12_500_000, maxFrames = 48;
function checkDims(w, h) { if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > maxDimension || h > maxDimension || w * h > maxPixels) throw new Error('dimensions'); }
function validate(images, label) {
  if (!images.length) throw new Error('invalid');
  if (images.length > maxFrames) throw new Error('dimensions');
  let cw = 0, ch = 0;
  for (const im of images) { checkDims(im.width, im.height); cw = Math.max(cw, im.page.width, im.width + Math.max(0, im.page.x)); ch = Math.max(ch, im.page.height, im.height + Math.max(0, im.page.y)); }
  checkDims(cw, ch);
  console.log(label, 'validate OK frames', images.length, 'canvas', cw, 'x', ch);
}
function readMirror(bytes, label, { pinned = true } = {}) {
  const frameIndex = pinned ? largestIcoEntry(bytes) : undefined;
  const settings = new MagickReadSettings({
    format: MagickFormat.Ico, frameCount: 1,
    ...(frameIndex !== undefined ? { frameIndex } : {}),
  });
  console.log(`${label} readSettings format=Ico frameCount=1 frameIndex=${frameIndex}`);
  const images = MagickImageCollection.create();
  images.ping(bytes, settings); console.log(label, 'ping len', images.length);
  for (let i = 0; i < images.length; i++) { const im = images[i]; console.log(`${label} ping[${i}]`, im.width, 'x', im.height, 'page', JSON.stringify(im.page), 'depth', im.depth, 'cs', String(im.colorSpace), 'hasAlpha', im.hasAlpha); }
  validate(images, label + ' ping');
  images.read(bytes, settings); validate(images, label + ' read'); console.log(label, 'read len', images.length);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(label, 'icc present');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  console.log(label, 'post[0]', images[0].width, 'x', images[0].height, 'depth', images[0].depth, 'hasAlpha', images[0].hasAlpha, 'cs', String(images[0].colorSpace));
  return images;
}
function convertMirror(images, label, { widthField, heightField, quality } = {}) {
  const image = images[0];
  console.log(label, 'convert: images.length', images.length, 'still branch -> images[0] only; dims', image.width, 'x', image.height);
  if (widthField !== undefined || heightField !== undefined) {
    const scale = Math.min(widthField === undefined ? Infinity : widthField / image.width, heightField === undefined ? Infinity : heightField / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(label, 'resized images[0] to', tw, 'x', th);
  }
  image.backgroundColor = MagickColors.White;
  image.alpha(AlphaAction.Remove);
  image.quality = quality ?? 92;
  console.log(label, 'prepareOutput jpg: bg White, alpha Remove, quality', image.quality, 'hasAlpha after', image.hasAlpha);
  let out; image.write(MagickFormat.Jpeg, b => { out = Uint8Array.from(b); });
  console.log(label, 'out bytes', out.length, 'SOI', [...out.subarray(0, 3)].map(v => v.toString(16).padStart(2, '0')).join(' '));
  return out;
}
function jpegMarkers(bytes, label) {
  let i = 2; const found = [];
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const m = bytes[i + 1];
    if (m === 0xda) { found.push(['SOS']); break; }
    if (m === 0xd8 || m === 0xd9 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const prec = bytes[i + 4], h = (bytes[i + 5] << 8) | bytes[i + 6], w = (bytes[i + 7] << 8) | bytes[i + 8], comps = bytes[i + 9];
      const sampling = []; for (let c = 0; c < comps; c++) sampling.push(bytes[i + 10 + c * 3 + 1].toString(16).padStart(2, '0'));
      found.push([`SOF${m - 0xc0}`, `prec=${prec} ${w}x${h} comps=${comps} sampling=${sampling.join(',')}`]);
    }
    i += 2 + len;
  }
  console.log(label, 'markers', JSON.stringify(found));
}
function px(d, x, y) { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; }
async function flattenedPng(pngBuf) {
  const d = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const flat = Buffer.alloc(d.info.width * d.info.height * 3);
  for (let i = 0; i < d.info.width * d.info.height; i++) {
    const a = d.data[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) flat[i * 3 + c] = Math.round(d.data[i * 4 + c] * a + 255 * (1 - a));
  }
  return { data: flat, info: { width: d.info.width, height: d.info.height, channels: 3 } };
}
async function describe(out, label, srcPng, points) {
  console.log('==', label, 'bytes', out.length);
  jpegMarkers(out, label);
  console.log(label, 'sharp meta', JSON.stringify(await sharp(Buffer.from(out)).metadata()));
  const d = await sharp(Buffer.from(out)).raw().toBuffer({ resolveWithObject: true });
  const dA = await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of points) if (x < d.info.width && y < d.info.height) console.log(`${label} pixel (${x},${y})`, px(dA, x, y));
  if (srcPng) {
    const flat = await flattenedPng(srcPng);
    if (d.info.width === flat.info.width && d.info.height === flat.info.height) {
      let max = 0, sum = 0, n = 0;
      for (let i = 0; i < flat.data.length; i += 3) for (let c = 0; c < 3; c++) { const dev = Math.abs(d.data[i + c] - flat.data[i + c]); if (dev > max) max = dev; sum += dev; n++; }
      console.log(label, `deviation vs white-flattened chosen PNG: max ${max} mean ${(sum / n).toFixed(3)}`);
    } else console.log(label, 'deviation skipped: JPG dims differ from source PNG');
  }
  return dA;
}
const MAIN_POINTS = [[8, 32], [16, 16], [48, 16], [48, 48], [0, 0], [63, 63], [32, 32]];
let multiJpg;
{
  const images = readMirror(new Uint8Array(multiIco), 'MULTI');
  multiJpg = convertMirror(images, 'MULTI default q92', {});
  await writeFile(here + 'multi-default.jpg', multiJpg); await writeFile(fxDir + 'multi.jpg', multiJpg);
  await describe(multiJpg, 'MULTI default q92', png64main, MAIN_POINTS);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(reversedIco), 'REVERSED');
  const out = convertMirror(images, 'REVERSED default q92', {});
  await writeFile(here + 'reversed-default.jpg', out); await writeFile(fxDir + 'reversed.jpg', out);
  await describe(out, 'REVERSED default q92', png64main, MAIN_POINTS);
  console.log('REVERSED jpg byte-identical to MULTI jpg?', Buffer.from(out).equals(Buffer.from(multiJpg)), 'reversed len', out.length, 'multi len', multiJpg.length);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(singleIco), 'SINGLE');
  const out = convertMirror(images, 'SINGLE default q92', {});
  await writeFile(here + 'single-default.jpg', out); await writeFile(fxDir + 'single.jpg', out);
  await describe(out, 'SINGLE default q92', png64main, MAIN_POINTS);
  console.log('SINGLE jpg byte-identical to MULTI jpg?', Buffer.from(out).equals(Buffer.from(multiJpg)), 'single len', out.length);
  images.dispose();
}
for (const q of [75, 100]) {
  const images = readMirror(new Uint8Array(multiIco), `MULTI q${q}`);
  const out = convertMirror(images, `MULTI q${q}`, { quality: q });
  await writeFile(here + `multi-q${q}.jpg`, out);
  await describe(out, `MULTI q${q}`, png64main, MAIN_POINTS);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(multiIco), 'MULTI w32');
  const out = convertMirror(images, 'MULTI w32', { widthField: 32 });
  await writeFile(here + 'multi-w32.jpg', out);
  console.log('MULTI w32 bytes', out.length, 'meta', JSON.stringify(await sharp(Buffer.from(out)).metadata()));
  const dA = await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of [[8, 16], [24, 8], [24, 24], [4, 8]]) console.log(`MULTI w32 pixel (${x},${y})`, px(dA, x, y));
  images.dispose();
}
// Naive unpinned read (contrast only; NOT the product path)
{
  try {
    const images = readMirror(new Uint8Array(multiIco), 'MULTI-UNPINNED(no frameIndex)', { pinned: false });
    const im = images[0];
    console.log('UNPINNED dims', im.width, 'x', im.height);
    let out; // read pixel via writing png in-memory? use jpg convert same mirror for contrast measurement only
    im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 92;
    im.write(MagickFormat.Jpeg, b => { out = Uint8Array.from(b); });
    await describe(out, 'UNPINNED jpg', null, [[4, 8], [0, 0]]);
    images.dispose();
  } catch (e) { console.log('UNPINNED threw:', String(e).slice(0, 300)); }
}
// Tie cases
for (const [label, ico, src] of [['TIE-A main-first', tieA, png64main], ['TIE-B green-first', tieB, png64green]]) {
  const images = readMirror(new Uint8Array(ico), label);
  const out = convertMirror(images, label, {});
  await writeFile(here + label.split(' ')[0].toLowerCase() + '.jpg', out);
  await describe(out, label, src, [[8, 32], [48, 48]]);
  images.dispose();
}
// 256 zero-byte case
{
  const images = readMirror(new Uint8Array(zero256), 'ZERO256');
  const out = convertMirror(images, 'ZERO256', {});
  await writeFile(here + 'zero256.jpg', out);
  await describe(out, 'ZERO256', png256purple, [[128, 128], [0, 0]]);
  images.dispose();
}
// Semi-transparent single entry
{
  const flat = await flattenedPng(png64semi);
  console.log('SEMI expected flattened centre RGB', [...flat.data.subarray((32 * 64 + 32) * 3, (32 * 64 + 32) * 3 + 3)]);
  const images = readMirror(new Uint8Array(semiIco), 'SEMI');
  const out = convertMirror(images, 'SEMI', {});
  await writeFile(here + 'semi.jpg', out);
  await describe(out, 'SEMI', png64semi, [[32, 32], [16, 16]]);
  images.dispose();
}
// Refusal probes
{
  const bad = new Uint8Array(Buffer.from('not an ico at all'));
  console.log('identifyMirror(bad text)=', identifyMirror(bad), 'largestIcoEntry(bad)=', largestIcoEntry(bad));
  try { const st = new MagickReadSettings({ format: MagickFormat.Ico, frameCount: 1, frameIndex: largestIcoEntry(bad) }); const im = MagickImageCollection.create(); im.ping(bad, st); im.read(bad, st); console.log('bad unexpectedly read len', im.length); im.dispose(); } catch (e) { console.log('bad Magick threw:', String(e).slice(0, 250)); }
  console.log('identifyMirror(png bytes named .ico)=', identifyMirror(new Uint8Array(png64main)), '(png signature branch returns png first in real identify, != expected ico -> invalid in worker)');
}
console.log('done');
