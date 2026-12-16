import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for ico->gif:
// identify(): bytes.length>8 && u16LE@0==0 && u16LE@2==1 && u16LE@4>0 -> 'ico' (line 158).
// largestIcoEntry() (lines 184-201): count=u16LE@4; invalid if count<1 or 6+count*16>len -> 0;
//   area per entry = (byte0||256)*(byte1||256) from the 16-byte directory entries; strictly
//   greater area wins, so the FIRST entry attaining the max area wins a tie.
// readImages(): MagickReadSettings{format:Ico, frameCount:1, frameIndex:largestIcoEntry(bytes)}
//   ping -> validateFrames (caps 4096/side, 12.5MP on the pinged entry) -> read -> validate ->
//   per image autoOrient(); icc profile present ? transform to sRGB profile : colorSpace!=sRGB
//   ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image branch: resizeConversion (fit inside box, Lanczos; blank keeps size);
//   encode -> prepareOutput(gif) is a NO-OP (no gif branch among jpg/avif/webp/tiff, lines 261-274),
//   then image.write(MagickFormat.Gif); verifyOutput re-identifies bytes as 'gif'.
// Equivalence limits: Node uses the repo x86 magick.wasm bytes with initializeImageMagick (browser
//   variant, same as image-worker.ts); sharp only creates the PNG entries embedded in the ICOs and
//   decodes/measures outputs in Node, it is not in the browser path. Entry choice here is computed
//   from directory width/height bytes exactly as coded, not from the embedded PNG headers.
//   In-browser pixel/byte equality is asserted by tests/ico-to-gif-landing.spec.ts, not proven here.

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/ico-to-gif/', import.meta.url));
await mkdir(fixtureDir, { recursive: true });

function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }
async function rawPixels(bytes) { return sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); }

// --- Build entry images as raw RGBA, encode PNGs with sharp ---
function makeRaw(w, h, fn) {
  const raw = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b, a] = fn(x, y); const o = (y * w + x) * 4; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a; }
  return raw;
}
const BLUE = [32, 120, 208, 255], HALF = [16, 200, 96, 128], RED = [220, 36, 34, 255], GREEN = [24, 160, 80, 255];
const png16red = await sharp(makeRaw(16, 16, () => RED), { raw: { width: 16, height: 16, channels: 4 } }).png().toBuffer();
const png32blue = await sharp(makeRaw(32, 32, (x, y) => {
  if (x < 8 && y < 8) return [0, 0, 0, 0];       // transparent corner
  if (x >= 24 && y >= 24) return HALF;           // half-alpha patch
  return BLUE;
}), { raw: { width: 32, height: 32, channels: 4 } }).png().toBuffer();
const png24green = await sharp(makeRaw(24, 24, (x, y) => (x < 6 && y < 6 ? [0, 0, 0, 0] : GREEN)), { raw: { width: 24, height: 24, channels: 4 } }).png().toBuffer();
console.log('entry PNG bytes: 16red', png16red.length, '32blue', png32blue.length, '24green', png24green.length);
for (const [label, png] of [['16red', png16red], ['32blue', png32blue], ['24green', png24green]]) {
  const d = await rawPixels(png);
  console.log(label, 'png meta', JSON.stringify({ width: d.info.width, height: d.info.height, hasAlpha: d.info.hasAlpha }));
}

// --- Hand-build ICO container: ICONDIR header + 16-byte directory entries + PNG blobs ---
function buildIco(entries) { // entries: [{w,h,png}]
  const count = entries.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(count, 4);
  let offset = 6 + count * 16;
  const blobs = [];
  entries.forEach((e, i) => {
    const o = 6 + i * 16;
    header[o] = e.w >= 256 ? 0 : e.w; header[o + 1] = e.h >= 256 ? 0 : e.h;
    header[o + 2] = 0; header[o + 3] = 0;
    header.writeUInt16LE(1, o + 4); header.writeUInt16LE(32, o + 6);
    header.writeUInt32LE(e.png.length, o + 8); header.writeUInt32LE(offset, o + 12);
    blobs.push(e.png); offset += e.png.length;
  });
  return Buffer.concat([header, ...blobs]);
}
const icoSmallFirst = buildIco([{ w: 16, h: 16, png: png16red }, { w: 32, h: 32, png: png32blue }]);
const icoLargeFirst = buildIco([{ w: 32, h: 32, png: png32blue }, { w: 16, h: 16, png: png16red }]);
const icoSingle = buildIco([{ w: 24, h: 24, png: png24green }]);
console.log('ICO bytes: small-first', icoSmallFirst.length, 'large-first', icoLargeFirst.length, 'single', icoSingle.length);
console.log('ICO header hex small-first', [...icoSmallFirst.subarray(0, 6)].map(b => b.toString(16).padStart(2, '0')).join(' '));
await writeFile(fixtureDir + 'sizes.ico', icoSmallFirst);
await writeFile(fixtureDir + 'single.ico', icoSingle);

// --- Mirrors of identify() ICO branch and largestIcoEntry() from image-codecs.ts ---
function identifyIco(bytes) {
  if (bytes.length < 12) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 8 && view.getUint16(0, true) === 0 && view.getUint16(2, true) === 1 && view.getUint16(4, true) > 0) return 'ico';
  return undefined;
}
function largestIcoEntry(bytes) {
  if (bytes.length < 8) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  if (count < 1 || 6 + count * 16 > bytes.length) return 0;
  let best = 0, bestArea = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    const area = (bytes[offset] || 256) * (bytes[offset + 1] || 256);
    console.log(` entry ${index}: dir ${bytes[offset] || 256}x${bytes[offset + 1] || 256} area ${area}`);
    if (area > bestArea) { bestArea = area; best = index; }
  }
  return best;
}
for (const [label, ico] of [['small-first', icoSmallFirst], ['large-first(reversed)', icoLargeFirst], ['single', icoSingle]]) {
  console.log(label, 'identify', identifyIco(ico), 'largestIcoEntry', largestIcoEntry(ico));
}

// --- MagickWASM x86 (browser variant) mirror of readImages + convert(gif) ---
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86 bytes) OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Ico, frameCount: 1, frameIndex: largestIcoEntry(bytes) });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length, 'w/h', images[0].width, images[0].height, 'depth', images[0].depth, 'colorSpace', String(images[0].colorSpace), 'profiles', images[0].profileNames, 'hasAlpha?', images[0].hasAlpha);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(label, 'icc present (branch NOT taken for these fixtures; code would transform to sRGB profile)');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    else console.log(label, 'already sRGB, no icc');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(label, 'after strip/depth8', image.width, image.height, 'depth', image.depth, 'hasAlpha', image.hasAlpha);
  }
  return images;
}
function writeGif(images, label, widthField) {
  const image = images[0];
  if (widthField !== undefined && widthField !== null) {
    const scale = Math.min(widthField / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(label, 'resized to', tw, th);
  }
  let out;
  image.write(MagickFormat.Gif, b => { out = Uint8Array.from(b); });
  return out;
}
async function describeGif(bytes, label, samples) {
  const buf = Buffer.from(bytes);
  console.log(label, 'bytes', buf.length, 'header', buf.subarray(0, 6).toString('ascii'), 'LSD w/h', buf.readUInt16LE(6), buf.readUInt16LE(8), 'packed@10', buf[10].toString(2).padStart(8, '0'), 'GCT entries', ((buf[10] >> 7) & 1) ? 2 ** ((buf[10] & 7) + 1) : 0);
  console.log(label, 'meta', JSON.stringify(await sharp(buf).metadata()));
  const d = await rawPixels(buf);
  for (const [x, y] of samples) if (x < d.info.width && y < d.info.height) console.log(`${label} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  const seen = new Set();
  for (let i = 0; i < d.data.length; i += 4) seen.add(`${d.data[i]},${d.data[i + 1]},${d.data[i + 2]},${d.data[i + 3]}`);
  console.log(label, 'unique RGBA decoded', seen.size, [...seen].slice(0, 20));
  return buf;
}
const samples32 = [[0, 0], [4, 4], [16, 16], [31, 0], [0, 31], [28, 28], [31, 31], [24, 24]];

let gifSmallFirst, gifLargeFirst;
{
  const images = readMirror(new Uint8Array(icoSmallFirst), 'SMALL-FIRST');
  gifSmallFirst = await describeGif(writeGif(images, 'SMALL-FIRST'), 'SMALL-FIRST GIF', samples32);
  await writeFile(fixtureDir + 'sizes.gif', gifSmallFirst);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(icoLargeFirst), 'LARGE-FIRST(reversed)');
  gifLargeFirst = await describeGif(writeGif(images, 'LARGE-FIRST'), 'LARGE-FIRST GIF', samples32);
  images.dispose();
  console.log('reversal: GIF bytes identical to small-first?', gifSmallFirst.equals(gifLargeFirst), 'lengths', gifSmallFirst.length, gifLargeFirst.length);
}
{
  const images = readMirror(new Uint8Array(icoSingle), 'SINGLE');
  const gif = await describeGif(writeGif(images, 'SINGLE'), 'SINGLE GIF', [[0, 0], [3, 3], [12, 12], [23, 23], [6, 12]]);
  await writeFile(fixtureDir + 'single.gif', gif);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(icoSmallFirst), 'WIDTH16');
  const gif = await describeGif(writeGif(images, 'WIDTH16', 16), 'WIDTH16 GIF', [[1, 1], [8, 8], [14, 14], [15, 0]]);
  console.log('WIDTH16 bytes', gif.length);
  images.dispose();
}
console.log('done');
