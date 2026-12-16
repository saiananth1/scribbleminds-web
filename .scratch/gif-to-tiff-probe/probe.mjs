import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for gif->tiff:
// identify: 'GIF89a'/'GIF87a' prefix -> 'gif' (line 162); TIFF verify: II/MM header, IFD tag 262==2 -> 'tiff'.
// readImages(bytes,'gif'): animated=true => MagickReadSettings{format:Gif, frameCount:undefined};
//   ping -> validateFrames(animated) -> read -> validateFrames -> coalesce() if >1 -> per image:
//   autoOrient(); icc? transform to sRGB profile : colorSpace!=sRGB? set sRGB; resetPage(); strip(); depth=8.
// validateFrames: >48 frames -> dimensions; checkDimensions per frame (4096/side, 12.5MP),
//   canvas from page geometry; animated: canvasW*canvasH*frames > 12,000,000 -> dimensions.
// convert(images,'tiff',fields): to!=='gif'&&to!=='webp' -> still branch (even when length>1):
//   resizeConversion(images[0],fields); encode(images[0],'tiff',quality):
//   prepareOutput tiff (line 273): image.settings.compression = CompressionMethod.Zip ONLY
//   (no quality assignment, no alpha removal); image.write(MagickFormat.Tiff).
//   verifyOutput: identify(bytes)==='tiff'.
// Equivalence limits: Node uses repo x86 magick.wasm bytes via initializeImageMagick;
//   sharp only CREATES the opaque fixture and decodes/measures outputs in Node, never the browser path.
//   RGB under fully transparent (alpha 0) pixels is reported, not asserted equal to sharp's 0,0,0.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/gif-to-tiff/', import.meta.url));
await mkdir(fxDir, { recursive: true });
await mkdir(here, { recursive: true });

const W = 64, H = 32;
function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }

// --- Fixtures: static/animated copied from gif-to-avif starting bytes; opaque created here ---
const staticGif = new Uint8Array(await readFile(fxDir + 'static.gif'));
const animatedGif = new Uint8Array(await readFile(fxDir + 'animated.gif'));
console.log('static.gif bytes', staticGif.length, 'header', Buffer.from(staticGif.subarray(0, 6)).toString('ascii'));
console.log('animated.gif bytes', animatedGif.length, 'header', Buffer.from(animatedGif.subarray(0, 6)).toString('ascii'));

// Opaque 64x32 GIF: left half 220,36,34 ; right half 32,120,208. No transparent index.
function opaqueRaw() {
  const raw = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    if (x < 32) { raw[o] = 220; raw[o + 1] = 36; raw[o + 2] = 34; }
    else { raw[o] = 32; raw[o + 1] = 120; raw[o + 2] = 208; }
  }
  return raw;
}
const opaqueGif = await sharp(opaqueRaw(), { raw: { width: W, height: H, channels: 3 } }).gif().toBuffer();
await writeFile(here + 'opaque.gif', opaqueGif);
await writeFile(fxDir + 'opaque.gif', opaqueGif);
console.log('opaque.gif bytes', opaqueGif.length, 'header', opaqueGif.subarray(0, 6).toString('ascii'));
console.log('opaque.gif sharp meta', JSON.stringify(await sharp(opaqueGif).metadata()));

// Opaque-noalpha GIF: same sharp bytes with the Graphic Control Extension transparent-colour
// flag cleared (packed byte 0x05 -> 0x04 at the GCE). This is the form encoders produce for a
// GIF with no designated transparent index. Pixels are unchanged; only the flag differs.
const opaqueNoAlpha = Buffer.from(opaqueGif);
{
  const idx = opaqueNoAlpha.indexOf(Buffer.from([0x21, 0xf9, 0x04]));
  console.log('opaque GCE idx', idx, 'packed', opaqueNoAlpha[idx + 3], 'transparentIndex', opaqueNoAlpha[idx + 6]);
  opaqueNoAlpha[idx + 3] = opaqueNoAlpha[idx + 3] & ~1;
  console.log('opaque-noalpha packed cleared to', opaqueNoAlpha[idx + 3]);
}
await writeFile(here + 'opaque-noalpha.gif', opaqueNoAlpha);
await writeFile(fxDir + 'opaque-noalpha.gif', opaqueNoAlpha);
console.log('opaque-noalpha.gif bytes', opaqueNoAlpha.length, 'sharp meta', JSON.stringify(await sharp(opaqueNoAlpha).metadata()));

// --- Source pixels via sharp ---
async function sourcePixels(label, bytes) {
  const meta = await sharp(bytes).metadata();
  console.log(label, 'pages', meta.pages, 'size', meta.width, 'x', meta.height, 'hasAlpha', meta.hasAlpha, 'isPalette', meta.isPalette, 'bytes', bytes.length);
  for (let page = 0; page < meta.pages; page++) {
    const d = await sharp(bytes, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31]]) console.log(`${label} page ${page} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  }
}
await sourcePixels('static src', Buffer.from(staticGif));
await sourcePixels('animated src', Buffer.from(animatedGif));
await sourcePixels('opaque src', opaqueGif);
await sourcePixels('opaque-noalpha src', opaqueNoAlpha);

// --- TIFF tag parser (same logic as tests) ---
function tiffTags(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  const be = view.getUint32(0) === 0x4d4d002a;
  const readShort = (at) => view.getUint16(at, le);
  const readLong = (at) => view.getUint32(at, le);
  const tags = new Map();
  let pages = 0;
  let next = readLong(4);
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = readShort(next);
    pages += 1;
    for (let entry = next + 2; entry < next + 2 + count * 12; entry += 12) {
      const tag = readShort(entry);
      const type = readShort(entry + 2);
      const total = readLong(entry + 4);
      const values = [];
      if (type === 3) {
        if (total <= 2) values.push(...[readShort(entry + 8), readShort(entry + 10)].slice(0, total));
        else { const at = readLong(entry + 8); for (let i = 0; i < total; i += 1) values.push(readShort(at + i * 2)); }
      } else if (type === 4 && total === 1) values.push(readLong(entry + 8));
      else if (type === 1 && total === 1) values.push(view.getUint8(entry + 8));
      if (values.length) tags.set(tag, values);
    }
    next = readLong(next + 2 + count * 12);
    if (next === 0) break;
  }
  return { le, be, pages, tags };
}
function describeTiff(bytes, label) {
  const { le, be, pages, tags } = tiffTags(bytes);
  const g = (t) => tags.get(t);
  console.log(label, 'bytes', bytes.length, 'header', Buffer.from(bytes.subarray(0, 2)).toString('ascii'), 'magicLE', bytes.readUInt16LE ? '' : '', 'le', le, 'be', be, 'version@2', le ? new DataView(bytes.buffer, bytes.byteOffset).getUint16(2, true) : new DataView(bytes.buffer, bytes.byteOffset).getUint16(2, false));
  console.log(label, 'pages(IFD count)', pages,
    '256W', g(256), '257H', g(257), '258Bits', g(258), '259Compression', g(259),
    '262Photo', g(262), '277Samples', g(277), '278RowsPerStrip', g(278), '279StripBytes', g(279),
    '284Planar', g(284), '317Predictor', g(317), '338ExtraSamples', g(338) ? g(338) : '(absent)');
  console.log(label, 'all tags', JSON.stringify([...tags.entries()]));
  return { pages, tags };
}

// --- Magick WASM x86 mirror ---
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86 bytes) OK');

const maxDimension = 4096, maxPixels = 12_500_000, maxFrames = 48, maxAnimationPixels = 12_000_000;
function checkDimensions(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > maxDimension || h > maxDimension || w * h > maxPixels) throw new Error('dimensions');
}
function validateFramesMirror(images, animated, label) {
  if (!images.length) throw new Error('invalid');
  if (images.length > maxFrames) throw new Error('dimensions');
  let cw = 0, ch = 0;
  for (const image of images) {
    const { width, height, page } = image;
    checkDimensions(width, height);
    cw = Math.max(cw, page.width, width + Math.max(0, page.x));
    ch = Math.max(ch, page.height, height + Math.max(0, page.y));
  }
  checkDimensions(cw, ch);
  if (animated && cw * ch * images.length > maxAnimationPixels) throw new Error('dimensions');
  console.log(label, 'validateFrames OK: frames', images.length, 'canvas', cw, 'x', ch, 'animationPixels', animated ? cw * ch * images.length : 'n/a');
}
function identifyMirror(bytes, label) {
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (ascii(0, 6) === 'GIF89a' || ascii(0, 6) === 'GIF87a') return 'gif';
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    const ifd = view.getUint32(4, littleEndian);
    if (ifd > bytes.length - 2) return undefined;
    const count = view.getUint16(ifd, littleEndian);
    if (ifd + 2 + count * 12 > bytes.length) return undefined;
    let tiffRgb = false;
    for (let index = ifd + 2; index < ifd + 2 + count * 12; index += 12) {
      const tag = view.getUint16(index, littleEndian);
      if (tag === 262) tiffRgb = view.getUint16(index + 8, littleEndian) === 2;
    }
    return tiffRgb ? 'tiff' : undefined;
  }
  return undefined;
}
console.log('identify(static.gif)', identifyMirror(staticGif, 'static.gif'));
console.log('identify(opaque.gif)', identifyMirror(new Uint8Array(opaqueGif), 'opaque.gif'));

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Gif, frameCount: undefined });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length);
  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    console.log(`${label} ping[${i}]`, im.width, 'x', im.height, 'depth', im.depth, 'colorSpace', String(im.colorSpace), 'profiles', im.profileNames, 'hasAlpha', im.hasAlpha);
  }
  validateFramesMirror(images, true, label + ' ping');
  images.read(bytes, settings);
  console.log(label, 'read len', images.length);
  validateFramesMirror(images, true, label + ' read');
  if (images.length > 1) {
    images.coalesce();
    console.log(label, 'after coalesce len', images.length);
    for (let i = 0; i < images.length; i++) {
      const im = images[i];
      console.log(`${label} coalesced[${i}]`, im.width, 'x', im.height, 'page.w/h', im.page.width, im.page.height, 'hasAlpha', im.hasAlpha);
    }
  }
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(label, 'icc present (transform branch would run)');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  console.log(label, 'post-process [0]', images[0].width, 'x', images[0].height, 'depth', images[0].depth, 'hasAlpha', images[0].hasAlpha, 'colorSpace', String(images[0].colorSpace), 'collectionLen', images.length);
  return images;
}

function convertMirror(images, label, { widthField, heightField } = {}) {
  const image = images[0]; // still branch: to='tiff' is neither gif nor webp
  if (widthField !== undefined || heightField !== undefined) {
    const scale = Math.min(widthField === undefined ? Infinity : widthField / image.width, heightField === undefined ? Infinity : heightField / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(label, 'resized images[0] to', tw, 'x', th);
  }
  image.settings.compression = CompressionMethod.Zip; // prepareOutput line 273, ONLY tiff assignment
  let out;
  image.write(MagickFormat.Tiff, b => { out = Uint8Array.from(b); });
  const id = identifyMirror(out, label + ' output');
  console.log(label, 'output bytes', out.length, 'identifyMirror', id, '(verifyOutput passes iff tiff)');
  return out;
}

async function describeAndCompare(out, label, srcBytes, srcPage = 0) {
  describeTiff(out, label);
  console.log(label, 'sharp meta', JSON.stringify(await sharp(out).metadata()));
  const dec = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const src = await sharp(srcBytes, { page: srcPage }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(dec.info), 'src info', JSON.stringify(src.info));
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31], [56, 8], [56, 24]]) {
    if (x < dec.info.width && y < dec.info.height) console.log(`${label} pixel ${x},${y}`, pxFrom(dec.data, dec.info, x, y), 'src(page' + srcPage + ')', pxFrom(src.data, src.info, x, y));
  }
  if (dec.info.width === src.info.width && dec.info.height === src.info.height) {
    let maxRgbOpaque = 0, maxAlpha = 0, opaqueMismatch = 0, alphaMismatch = 0, transRgbSamples = new Set(), opaqueCount = 0, transCount = 0;
    for (let i = 0; i < dec.data.length; i += 4) {
      const dA = Math.abs(dec.data[i + 3] - src.data[i + 3]);
      if (dA > maxAlpha) maxAlpha = dA;
      if (dA !== 0) alphaMismatch++;
      if (src.data[i + 3] === 255) {
        opaqueCount++;
        let mism = false;
        for (let c = 0; c < 3; c++) { const d = Math.abs(dec.data[i + c] - src.data[i + c]); if (d > maxRgbOpaque) maxRgbOpaque = d; if (d !== 0) mism = true; }
        if (mism) opaqueMismatch++;
        if (dec.data[i + 3] !== 255) mism = true;
      } else if (src.data[i + 3] === 0) {
        transCount++;
        if (transRgbSamples.size < 8) transRgbSamples.add(`${dec.data[i]},${dec.data[i + 1]},${dec.data[i + 2]},${dec.data[i + 3]} (src ${src.data[i]},${src.data[i + 1]},${src.data[i + 2]},${src.data[i + 3]})`);
      }
    }
    console.log(label, 'vs src page', srcPage, ': opaqueCount', opaqueCount, 'opaque RGB maxDiff', maxRgbOpaque, 'opaqueMismatchPx', opaqueMismatch, 'alpha maxDiff', maxAlpha, 'alphaMismatchPx', alphaMismatch, 'transparentCount', transCount, 'transparent-out samples', [...transRgbSamples]);
  }
  return dec;
}

// 1) Static default (alpha present)
let staticOut;
{
  const images = readMirror(staticGif, 'STATIC');
  staticOut = convertMirror(images, 'STATIC default');
  await writeFile(here + 'static-default.tiff', staticOut);
  await describeAndCompare(staticOut, 'STATIC default', Buffer.from(staticGif), 0);
  images.dispose();
}
// 2) Static width 32
{
  const images = readMirror(staticGif, 'STATIC-W32');
  const out = convertMirror(images, 'STATIC w32', { widthField: 32 });
  await writeFile(here + 'static-w32.tiff', out);
  describeTiff(out, 'STATIC w32');
  console.log('STATIC w32 sharp meta', JSON.stringify(await sharp(out).metadata()));
  const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of [[4, 8], [20, 4], [24, 12]]) console.log(`STATIC w32 pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  images.dispose();
}
// 3) Animated default: THE frame question. Still branch writes images[0] only.
let animOut;
{
  const images = readMirror(animatedGif, 'ANIMATED');
  console.log('ANIMATED images.length before convert', images.length, '(convert still-branch: to=tiff not in {gif,webp} -> writes images[0] only)');
  animOut = convertMirror(images, 'ANIMATED default');
  await writeFile(here + 'animated-default.tiff', animOut);
  await describeAndCompare(animOut, 'ANIMATED default vs page0', Buffer.from(animatedGif), 0);
  await describeAndCompare(animOut, 'ANIMATED default vs page1', Buffer.from(animatedGif), 1);
  console.log('ANIMATED == STATIC byte-identical?', Buffer.from(animOut).equals(Buffer.from(staticOut)), 'static bytes', staticOut.length, 'anim bytes', animOut.length);
  { const diffs = []; for (let i = 0; i < Math.min(staticOut.length, animOut.length); i++) if (staticOut[i] !== animOut[i]) diffs.push([i, staticOut[i], animOut[i]]);
    console.log('ANIMATED vs STATIC differing bytes:', JSON.stringify(diffs), '(strip is offset 8 + 81 bytes = ends 89; IFD at 90, so offset 89 is the gap byte after the strip)'); }
  images.dispose();
}
// 4) Opaque default (no alpha in source)
{
  const images = readMirror(new Uint8Array(opaqueGif), 'OPAQUE');
  const out = convertMirror(images, 'OPAQUE default');
  await writeFile(here + 'opaque-default.tiff', out);
  await describeAndCompare(out, 'OPAQUE default', opaqueGif, 0);
  images.dispose();
}
// 5) Opaque GIF with NO designated transparent index: the palette case.
//    Expected from probe2: Magick decodes hasAlpha=false PseudoClass; TIFF write keeps
//    Photometric 3 (PaletteColor), SamplesPerPixel 1, BitsPerSample = palette bit depth,
//    no Predictor tag -- and identify() (tag 262 must be 2) returns undefined, so the real
//    verifyOutput in encode() throws 'encode'. The write here bypasses verify to inspect it;
//    identifyMirror on the result is the verify verdict.
{
  const images = readMirror(new Uint8Array(opaqueNoAlpha), 'OPAQUE-NOALPHA');
  const image = images[0];
  image.settings.compression = CompressionMethod.Zip;
  let out; image.write(MagickFormat.Tiff, b => { out = Uint8Array.from(b); });
  console.log('OPAQUE-NOALPHA raw TIFF (verify bypassed) bytes', out.length, 'identifyMirror=', identifyMirror(out, 'OPAQUE-NOALPHA output'), '=> real verifyOutput THROWS encode iff !== tiff');
  describeTiff(out, 'OPAQUE-NOALPHA raw TIFF');
  console.log('OPAQUE-NOALPHA sharp meta', JSON.stringify(await sharp(out).metadata()));
  const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of [[8, 16], [48, 24]]) console.log(`OPAQUE-NOALPHA raw pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  images.dispose();
}
// 6) Refusal: non-GIF bytes
{
  const bad = new Uint8Array(Buffer.from('not a gif at all'));
  console.log('identify(bad bytes)', identifyMirror(bad, 'bad'));
  try {
    const settings = new MagickReadSettings({ format: MagickFormat.Gif, frameCount: undefined });
    const images = MagickImageCollection.create();
    images.ping(bad, settings); images.read(bad, settings);
    console.log('bad bytes unexpectedly read, len', images.length);
    images.dispose();
  } catch (e) { console.log('bad bytes Magick read threw:', String(e).slice(0, 200)); }
}
console.log('done');
