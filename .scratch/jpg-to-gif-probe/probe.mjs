import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for jpg->gif:
// identify(): bytes[0..2] FF D8 FF -> 'jpg' (line 156)
// readImages(from='jpg'): animated=false, MagickReadSettings{format:Jpeg, frameCount:1}
//   ping + validateFrames (checkDimensions), read + validateFrames;
//   per image: autoOrient(); icc profile present ? transformColorSpace(sRGB profile)
//     : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert(): images.length===1 -> resizeConversion(images[0], fields) then encode()
//   -> prepareOutput(image,'gif') is a NO-OP in code (branches only jpg/avif/webp/tiff,
//   lines 261-274): no quality, colors, dither, background or alpha setting is applied
//   by this codebase; then image.write(MagickFormat.Gif, verify identify(bytes)==='gif').
// Equivalence limits: Node uses repo x86 magick.wasm bytes (browser variant, same bytes
//   the worker loads); sharp is used only to CREATE jpeg fixtures and to decode/measure
//   outputs in Node. JPEG-decode comparison below uses BOTH sharp's libjpeg decode and a
//   Magick PNG write of the mirrored decode, so any sharp-vs-Magick decode difference is
//   visible. Browser byte/pixel equality is asserted by tests/jpg-to-gif-landing.spec.ts.

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
function px(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }
function uniqueIn(data, info, y0, y1) {
  const s = new Set();
  for (let y = y0; y < y1; y++) for (let x = 0; x < info.width; x++) { const o = (y * info.width + x) * info.channels; s.add(`${data[o]},${data[o+1]},${data[o+2]}`); }
  return s;
}
async function decodeSharp(bytes, label) {
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'sharp raw info', JSON.stringify(d.info));
  return d;
}

// ---------- Fixture 1: main 256x64, flat top blocks + gradient strip bottom ----------
const W = 256, H = 64;
const gradAt = (x, y) => [x, 40 + (y - 32) * 6, 255 - x];
const raw = Buffer.alloc(W * H * 3);
{
  const seen = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b] = y < 32 ? (x < 128 ? [220, 36, 34] : [32, 120, 208]) : gradAt(x, y);
    const o = (y * W + x) * 3; raw[o] = r; raw[o+1] = g; raw[o+2] = b;
    if (y >= 32) seen.add(`${r},${g},${b}`);
  }
  console.log('MAIN input strip distinct RGB (pre-JPEG)', seen.size);
}
let mainJpg;
try {
  mainJpg = await sharp(raw, { raw: { width: W, height: H, channels: 3 } })
    .jpeg({ quality: 100, chromaSubsampling: '4:4:4' }).toBuffer();
  console.log('MAIN jpeg q100 4:4:4 bytes', mainJpg.length);
} catch (e) {
  console.log('MAIN jpeg 4:4:4 failed, fallback default subsampling:', e.message);
  mainJpg = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
  console.log('MAIN jpeg q100 default bytes', mainJpg.length);
}
console.log('MAIN magic', [...mainJpg.subarray(0,3)].map(b=>b.toString(16)).join(' '), 'sharp meta', JSON.stringify(await sharp(mainJpg).metadata()));
await writeFile(here('./flat-gradient.jpg'), mainJpg);
const mainSharp = await decodeSharp(mainJpg, 'MAIN-JPEG-SHARP');
for (const [x, y] of [[16,16],[64,16],[192,16],[240,16],[0,48],[64,48],[128,48],[255,48],[128,32],[255,63]])
  console.log(`MAIN-JPEG-SHARP pixel ${x},${y}`, px(mainSharp.data, mainSharp.info, x, y),
    y >= 32 ? `input ${gradAt(x,y)}` : '');
console.log('MAIN-JPEG-SHARP strip distinct RGB y32-63', uniqueIn(mainSharp.data, mainSharp.info, 32, 64).size);
console.log('MAIN-JPEG-SHARP top distinct RGB y0-31', uniqueIn(mainSharp.data, mainSharp.info, 0, 32).size);
console.log('MAIN-JPEG-SHARP whole distinct RGB', uniqueIn(mainSharp.data, mainSharp.info, 0, 64).size);

// ---------- Fixture 2: oriented 96x48 stored, EXIF orientation 6 ----------
const OW = 96, OH = 48;
const oraw = Buffer.alloc(OW * OH * 3);
for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
  const [r, g, b] = x < 48 ? [220, 36, 34] : [32, 120, 208];
  const o = (y * OW + x) * 3; oraw[o] = r; oraw[o+1] = g; oraw[o+2] = b;
}
let oriJpg;
try {
  oriJpg = await sharp(oraw, { raw: { width: OW, height: OH, channels: 3 } })
    .jpeg({ quality: 100, chromaSubsampling: '4:4:4' })
    .withMetadata({ orientation: 6 }).toBuffer();
} catch (e) {
  console.log('ORIENTED withMetadata failed:', e.message);
  oriJpg = await sharp(oraw, { raw: { width: OW, height: OH, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
}
console.log('ORIENTED jpeg bytes', oriJpg.length, 'meta', JSON.stringify(await sharp(oriJpg).metadata()));
await writeFile(here('./oriented.jpg'), oriJpg);
const oriStored = await decodeSharp(oriJpg, 'ORIENTED-STORED-SHARP');
for (const [x, y] of [[12,24],[84,24]]) console.log(`ORIENTED-STORED-SHARP pixel ${x},${y}`, px(oriStored.data, oriStored.info, x, y));
const oriRot = await sharp(oriJpg).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log('ORIENTED ROTATED-SHARP info', JSON.stringify(oriRot.info));
for (const [x, y] of [[24,12],[24,84],[24,47],[24,48]]) console.log(`ORIENTED-ROTATED-SHARP pixel ${x},${y}`, px(oriRot.data, oriRot.info, x, y));

// ---------- Magick mirror ----------
const wasm = new Uint8Array(await readFile(here('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm')));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

async function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Jpeg, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length, 'w/h', images[0].width, images[0].height, 'depth', images[0].depth,
    'colorSpace', String(images[0].colorSpace), 'profiles', images[0].profileNames, 'hasAlpha', images[0].hasAlpha,
    'orientation?', (() => { try { return String(images[0].orientation); } catch { return '?'; } })());
  images.read(bytes, settings);
  for (const image of images) {
    const bw = image.width, bh = image.height;
    image.autoOrient();
    console.log(label, `autoOrient ${bw}x${bh} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) {
      const b64 = (await readFile(here('../../src/tools/image/srgb-profile.ts'), 'utf8')).match(/"([A-Za-z0-9+/=]+)"/)[1];
      image.transformColorSpace(new ColorProfile(new Uint8Array(Buffer.from(b64, 'base64'))));
      console.log(label, 'icc present -> transformed to repo sRGB profile (code branch)');
    }
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    else console.log(label, 'already sRGB, no icc');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(label, 'after strip/depth8', image.width, image.height, 'depth', image.depth, 'hasAlpha', image.hasAlpha);
  }
  return images;
}
function mirrorPixels(images, label, points) {
  const image = images[0];
  try {
    const rgba = image.getPixels((pc) => pc.toByteArray(0, 0, image.width, image.height, 'RGBA'));
    const info = { width: image.width, height: image.height, channels: 4 };
    for (const [x, y] of points) if (x < info.width && y < info.height) console.log(label, `decoded pixel ${x},${y}`, px(rgba, info, x, y));
    return { data: rgba, info };
  } catch (e) { console.log(label, 'getPixels failed', e.message); }
}
function writeGif(images, label, widthField) {
  const image = images[0];
  if (widthField !== undefined) {
    const scale = Math.min(widthField / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(label, 'resized to', tw, th);
  }
  let out; image.write(MagickFormat.Gif, (b) => { out = Uint8Array.from(b); });
  return out;
}
async function describeGif(rawBytes, label, points, stripY0) {
  const bytes = Buffer.from(rawBytes);
  const packed = bytes[10];
  console.log(label, 'bytes', bytes.length, 'header', bytes.subarray(0, 6).toString('ascii'),
    'w', bytes.readUInt16LE(6), 'h', bytes.readUInt16LE(8),
    'LSD packed@10', packed.toString(2).padStart(8, '0'), 'GCT entries', ((packed >> 7) & 1) ? 2 ** ((packed & 7) + 1) : 0, 'bgIdx', bytes[11]);
  const gces = [];
  for (let i = 0; i + 7 < bytes.length; i++) if (bytes[i] === 0x21 && bytes[i+1] === 0xf9) gces.push({ at: i, packed: bytes[i+3], transIdx: bytes[i+6] });
  console.log(label, 'GCEs', JSON.stringify(gces), '(packed bit0 = transparent flag)');
  console.log(label, 'meta', JSON.stringify(await sharp(bytes).metadata()));
  const d = await decodeSharp(bytes, label);
  for (const [x, y] of points) if (x < d.info.width && y < d.info.height) console.log(label, `pixel ${x},${y}`, px(d.data, d.info, x, y));
  const all = new Set(); for (let i = 0; i < d.data.length; i += 4) all.add(`${d.data[i]},${d.data[i+1]},${d.data[i+2]},${d.data[i+3]}`);
  console.log(label, 'unique RGBA whole', all.size);
  if (stripY0 !== undefined) {
    console.log(label, `unique RGB strip y${stripY0}-end`, uniqueIn(d.data, d.info, stripY0, d.info.height).size);
    console.log(label, `unique RGB top y0-${stripY0}`, uniqueIn(d.data, d.info, 0, stripY0).size);
  }
  return d;
}

// Main default + mirror PNG comparison
{
  const images = await readMirror(new Uint8Array(mainJpg), 'MAIN');
  const mp = mirrorPixels(images, 'MAIN-MAGICK-DECODED', [[16,16],[192,16],[0,48],[64,48],[128,48],[255,48]]);
  images.dispose();
  const images2 = await readMirror(new Uint8Array(mainJpg), 'MAIN-GIF');
  const gif = writeGif(images2, 'MAIN-GIF-DEFAULT');
  await writeFile(here('./flat-gradient.gif'), gif);
  const d = await describeGif(gif, 'MAIN-GIF-DEFAULT', [[16,16],[64,16],[192,16],[240,16],[0,48],[64,48],[128,48],[192,48],[255,48],[128,32],[255,63]], 32);
  images2.dispose();
  // Compare GIF strip pixels vs sharp-JPEG-decoded strip, and vs Magick-decoded strip
  if (d && mp) {
    let maxSharp = 0, sumSharp = 0, n = 0, maxMag = 0, sumMag = 0;
    for (let y = 32; y < 64; y++) for (let x = 0; x < 256; x++) {
      const g = px(d.data, d.info, x, y), s = px(mainSharp.data, mainSharp.info, x, y), m = px(mp.data, mp.info, x, y);
      for (let c = 0; c < 3; c++) { const ds = Math.abs(g[c]-s[c]); maxSharp = Math.max(maxSharp, ds); sumSharp += ds; const dm = Math.abs(g[c]-m[c]); maxMag = Math.max(maxMag, dm); sumMag += dm; n++; }
    }
    console.log('MAIN strip GIF-vs-sharpJPEGdecoded maxAbs', maxSharp, 'meanAbs', (sumSharp/n).toFixed(3));
    console.log('MAIN strip GIF-vs-magickDecoded maxAbs', maxMag, 'meanAbs', (sumMag/n).toFixed(3));
    // Top flat region errors
    let maxTop = 0, exactTop = 0, totTop = 0;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 256; x++) {
      const g = px(d.data, d.info, x, y), s = px(mainSharp.data, mainSharp.info, x, y);
      const e = Math.max(...[0,1,2].map(c => Math.abs(g[c]-s[c]))); maxTop = Math.max(maxTop, e); if (e === 0) exactTop++; totTop++;
    }
    console.log('MAIN top flat GIF-vs-sharpJPEGdecoded maxAbs', maxTop, 'exactPixels', exactTop, '/', totTop);
    // Row y=48 trace: R sequence diagnostics (dither observation only, no claim beyond data)
    const row = []; for (let x = 0; x < 256; x++) row.push(px(d.data, d.info, x, 48)[0]);
    let equalAdj = 0, reversals = 0, prevDir = 0;
    for (let x = 1; x < 256; x++) { const dir = Math.sign(row[x]-row[x-1]); if (dir === 0) equalAdj++; else { if (prevDir !== 0 && dir !== prevDir) reversals++; prevDir = dir; } }
    console.log('MAIN GIF row48 R[0..15]', row.slice(0,16).join(','), '... R[120..135]', row.slice(120,136).join(','));
    console.log('MAIN GIF row48 adjacentEqualPairs', equalAdj, 'directionReversals', reversals);
    const srow = []; for (let x = 0; x < 256; x++) srow.push(px(mainSharp.data, mainSharp.info, x, 48)[0]);
    console.log('MAIN sharpJPEG row48 R[0..15]', srow.slice(0,16).join(','), '... R[120..135]', srow.slice(120,136).join(','));
  }
}
{
  const images = await readMirror(new Uint8Array(mainJpg), 'MAIN-W128');
  const gif = writeGif(images, 'MAIN-WIDTH128', 128);
  await writeFile(here('./flat-gradient-w128.gif'), gif);
  const gw = Buffer.from(gif);
  console.log('MAIN-WIDTH128 GIF bytes', gif.length, 'header', gw.subarray(0,6).toString('ascii'), 'w', gw.readUInt16LE(6), 'h', gw.readUInt16LE(8));
  await describeGif(gif, 'MAIN-WIDTH128-GIF', [[8,8],[96,8],[32,24]], 16);
  images.dispose();
}
// Oriented
{
  const images = await readMirror(new Uint8Array(oriJpg), 'ORIENTED');
  mirrorPixels(images, 'ORIENTED-MAGICK-DECODED', [[24,12],[24,84],[24,47],[24,48],[0,0],[47,95]]);
  images.dispose();
  const images2 = await readMirror(new Uint8Array(oriJpg), 'ORIENTED-GIF');
  const gif = writeGif(images2, 'ORIENTED-GIF-DEFAULT');
  await writeFile(here('./oriented.gif'), gif);
  await describeGif(gif, 'ORIENTED-GIF-DEFAULT', [[24,12],[24,84],[24,47],[24,48],[0,0],[47,95],[12,24],[36,72]]);
  images2.dispose();
}
// Bad bytes
try {
  const bad = new TextEncoder().encode('not a jpeg........');
  const settings = new MagickReadSettings({ format: MagickFormat.Jpeg, frameCount: 1 });
  const c = MagickImageCollection.create(); c.ping(bad, settings); console.log('BAD ping len', c.length); c.dispose();
} catch (e) { console.log('BAD ping throws:', e.message); }
console.log('done');
