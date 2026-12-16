import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for jpg->tiff:
// identify(): jpg iff bytes[0..2] == FF D8 FF (and length >= 12 gate).
// readImages(from=jpg): format=Jpeg, frameCount=1, ping -> validateFrames
//   (checkDimensions 4096/side, 12.5MP) -> read -> validate; per image autoOrient();
//   icc? transformColorSpace(srgbProfile) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single: resizeConversion fit-inside Lanczos (blank=no-op; optionalDimension 1..4096 else 'settings');
// encode -> prepareOutput(tiff): image.settings.compression = CompressionMethod.Zip ONLY. No quality.
// verifyOutput: identify(bytes)==='tiff' else 'encode'.
// Equivalence limits: Node init with repo x86 magick.wasm (same build the worker loads).
//   The worker also sets ResourceLimits width/height=4096, area=12.5MP (image-worker.ts), NOT set here,
//   so an over-cap ping may behave differently in Node vs worker (see wide probe note).
//   Decoded-pixel reference is a Magick lossless PNG write of the same decoded image; sharp only
//   measures/decodes PNG, JPEG and TIFF outputs. Browser byte equality is NOT proven by this probe
//   alone; the live spec asserts Chromium-strict byte lengths plus tags/dims/exact pixels.

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/jpg-to-tiff/', import.meta.url));
await mkdir(fixtureDir, { recursive: true });
const fixture = (name) => fileURLToPath(new URL(`../../tests/fixtures/examples/jpg-to-tiff/${name}`, import.meta.url));
const out = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url));

// ---------- fixture generation (sharp) ----------
function bandsRaw() {
  const w = 64, h = 32;
  const data = Buffer.alloc(w * h * 3);
  const bands = [[200, 30, 30], [30, 70, 200], null, [235, 190, 30]]; // band 3 split
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const b = Math.floor(x / 16);
    const rgb = bands[b] ?? (y < 16 ? [30, 170, 80] : [150, 40, 160]);
    const o = (y * w + x) * 3;
    data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2];
  }
  return { data, width: w, height: h };
}
function gradientRaw() {
  const w = 64, h = 32;
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 3;
    data[o] = Math.round((x * 255) / (w - 1));
    data[o + 1] = Math.round((y * 255) / (h - 1));
    data[o + 2] = 180;
  }
  return { data, width: w, height: h };
}
function orientedRaw() {
  // Stored 32 wide x 64 high: top half red-ish, bottom half blue-ish.
  const w = 32, h = 64;
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rgb = y < 32 ? [210, 40, 40] : [30, 80, 200];
    const o = (y * w + x) * 3;
    data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2];
  }
  return { data, width: w, height: h };
}

const bandsJpg = await sharp(bandsRaw().data, { raw: { width: 64, height: 32, channels: 3 } })
  .jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
await writeFile(fixture('bands.jpg'), bandsJpg);
const gradientJpg = await sharp(gradientRaw().data, { raw: { width: 64, height: 32, channels: 3 } })
  .jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
await writeFile(fixture('gradient.jpg'), gradientJpg);
const orientedJpg = await sharp(orientedRaw().data, { raw: { width: 32, height: 64, channels: 3 } })
  .withMetadata({ orientation: 6 })
  .jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
await writeFile(fixture('oriented.jpg'), orientedJpg);

for (const n of ['bands.jpg', 'gradient.jpg', 'oriented.jpg']) {
  const b = await readFile(fixture(n));
  const m = await sharp(b).metadata();
  console.log(n, 'bytes', b.length, 'SOI', b.subarray(0, 3).toString('hex'), 'sharp meta', JSON.stringify({ format: m.format, width: m.width, height: m.height, orientation: m.orientation, space: m.space, hasProfile: m.hasProfile }));
}

// ---------- magick mirror ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK bytes', wasm.length, 'CompressionMethod.Zip=', CompressionMethod.Zip);

function pxAt(buf, info, x, y) { const o = (y * info.width + x) * info.channels; return [...buf.subarray(o, o + info.channels)]; }
async function samples(label, buffer, points) {
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x, y] of points) console.log(' ', label, `pixel ${x},${y}`, pxAt(r.data, r.info, x, y));
  return r;
}
function surveyTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  console.log(' TIFF header hex', Buffer.from(bytes.subarray(0, 8)).toString('hex'), 'le=', le, 'magic=', le ? view.getUint16(2, true) : view.getUint16(2, false));
  const tags = {};
  let next = view.getUint32(4, le); let pages = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = view.getUint16(next, le); pages++;
    console.log(`  IFD${pages} @${next} entries=${count}`);
    for (let e = next + 2; e < next + 2 + count * 12; e += 12) {
      const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), total = view.getUint32(e + 4, le);
      let val;
      if (type === 3) val = total <= 2 ? [view.getUint16(e + 8, le), view.getUint16(e + 10, le)].slice(0, total) : (() => { const at = view.getUint32(e + 8, le); const a = []; for (let i = 0; i < total; i++) a.push(view.getUint16(at + i * 2, le)); return a; })();
      else if (type === 4) val = total === 1 ? [view.getUint32(e + 8, le)] : (() => { const at = view.getUint32(e + 8, le); const a = []; for (let i = 0; i < total; i++) a.push(view.getUint32(at + i * 4, le)); return a; })();
      else if (type === 1 || type === 7) val = [view.getUint8(e + 8)];
      else val = `type${type} total${total} raw@${view.getUint32(e + 8, le)}`;
      const names = { 256: 'ImageWidth', 257: 'ImageLength', 258: 'BitsPerSample', 259: 'Compression', 262: 'Photometric', 273: 'StripOffsets', 274: 'Orientation', 277: 'SamplesPerPixel', 278: 'RowsPerStrip', 279: 'StripByteCounts', 282: 'XResolution', 283: 'YResolution', 284: 'PlanarConfig', 296: 'ResolutionUnit', 317: 'Predictor', 338: 'ExtraSamples', 339: 'SampleFormat' };
      tags[tag] = val;
      console.log(`    tag ${tag} ${names[tag] || ''} =`, val);
    }
    next = view.getUint32(next + 2 + count * 12, le);
    if (next === 0) break;
  }
  console.log('  pages', pages, 'tags', JSON.stringify(tags));
  return tags;
}
function checkDimensionsMirror(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > 4096 || h > 4096 || w * h > 12_500_000) throw new Error('dimensions');
}
// Returns { tiff, pngRef, decoded } — pngRef is a lossless PNG write of the same Magick-decoded image.
function magickConvert(bytes, { label, resizeWidth } = {}) {
  const settings = new MagickReadSettings({ format: MagickFormat.Jpeg, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(bytes), settings);
    const p = images[0];
    console.log(`${label}: ping len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${p.colorSpace} hasAlpha=${p.hasAlpha} profiles=${JSON.stringify(p.profileNames)} format=${p.format} orientation=${p.orientation}`);
    checkDimensionsMirror(p.width, p.height);
    images.read(new Uint8Array(bytes), settings);
    checkDimensionsMirror(images[0].width, images[0].height);
    console.log(`${label}: pre-orient read ${images[0].width}x${images[0].height} orientation=${images[0].orientation}`);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
        console.log(`${label}: icc branch`);
      } else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(`${label}: set sRGB`); }
      else console.log(`${label}: already sRGB, no icc`);
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    console.log(`${label}: decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} orientation=${image.orientation}`);
    let pngRef; image.write(MagickFormat.Png, (b) => { pngRef = Uint8Array.from(b); });
    if (resizeWidth !== undefined) {
      const scale = resizeWidth / image.width;
      const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`${label}: resize width=${resizeWidth} -> ${tw}x${th} Lanczos`);
    }
    image.settings.compression = CompressionMethod.Zip;
    console.log(`${label}: prepareOutput compression=${image.settings.compression} quality=${image.quality} hasAlpha=${image.hasAlpha}`);
    let tiff; image.write(MagickFormat.Tiff, (b) => { tiff = Uint8Array.from(b); });
    return { tiff, pngRef, width: image.width, height: image.height };
  } finally { images.dispose(); }
}
async function assertExactPixels(label, tiff, pngRef) {
  const a = await sharp(Buffer.from(tiff)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(Buffer.from(pngRef)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'TIFF raw', JSON.stringify(a.info), 'PNG-ref raw', JSON.stringify(b.info), 'buffersEqual=', a.data.equals(b.data), 'bytes=', a.data.length);
  if (!a.data.equals(b.data)) {
    let diffs = 0, first = -1;
    for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) { diffs++; if (first < 0) first = i; }
    console.log(label, 'DIFF count', diffs, 'first at byte', first, 'tiff=', a.data[first], 'png=', b.data[first]);
  }
  return a.data.equals(b.data);
}

// bands blank
const bands = await readFile(fixture('bands.jpg'));
const r1 = magickConvert(bands, { label: 'bands' });
await writeFile(out('bands-magick.tiff'), r1.tiff);
console.log('bands MAGICK TIFF bytes', r1.tiff.length, 'jpeg bytes', bands.length, 'header', r1.tiff.subarray(0, 4).toString('hex'));
surveyTiff(r1.tiff);
console.log(' sharp meta', JSON.stringify(await sharp(r1.tiff).metadata()));
await assertExactPixels('bands', r1.tiff, r1.pngRef);
await samples('bands-TIFF', r1.tiff, [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8], [0, 0], [63, 31], [15, 16], [48, 16]]);
await samples('bands-PNGref(decoded JPEG)', r1.pngRef, [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8]]);
// sharp JPEG decode vs Magick decode (justifies pinned values transferring)
{
  const s = await sharp(bands).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mref = await sharp(Buffer.from(r1.pngRef)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log('bands sharp-jpeg-decode == magick-decode?', s.data.equals(mref.data), 'sharp info', JSON.stringify(s.info));
}

// bands width32
const r1f = magickConvert(bands, { label: 'bands-fit', resizeWidth: 32 });
await writeFile(out('bands-magick-w32.tiff'), r1f.tiff);
console.log('bands fit32 TIFF bytes', r1f.tiff.length);
surveyTiff(r1f.tiff);
console.log(' sharp meta', JSON.stringify(await sharp(r1f.tiff).metadata()));
await samples('bandsfit-TIFF', r1f.tiff, [[4, 4], [12, 4], [20, 4], [28, 4], [20, 12], [0, 0], [31, 15]]);

// gradient blank
const grad = await readFile(fixture('gradient.jpg'));
const r2 = magickConvert(grad, { label: 'gradient' });
await writeFile(out('gradient-magick.tiff'), r2.tiff);
console.log('gradient MAGICK TIFF bytes', r2.tiff.length, 'jpeg bytes', grad.length);
surveyTiff(r2.tiff);
console.log(' sharp meta', JSON.stringify(await sharp(r2.tiff).metadata()));
await assertExactPixels('gradient', r2.tiff, r2.pngRef);
await samples('gradient-TIFF', r2.tiff, [[0, 0], [32, 16], [63, 31], [16, 8]]);

// oriented blank
const ori = await readFile(fixture('oriented.jpg'));
const r3 = magickConvert(ori, { label: 'oriented' });
await writeFile(out('oriented-magick.tiff'), r3.tiff);
console.log('oriented MAGICK TIFF bytes', r3.tiff.length, 'jpeg bytes', ori.length, 'decoded dims', r3.width, 'x', r3.height);
surveyTiff(r3.tiff);
console.log(' sharp meta', JSON.stringify(await sharp(r3.tiff).metadata()));
await assertExactPixels('oriented', r3.tiff, r3.pngRef);
await samples('oriented-TIFF', r3.tiff, [[16, 16], [48, 16], [8, 16], [56, 16], [0, 0], [63, 31], [32, 16]]);

// refusals probe
console.log('\nbad bytes identify: text len', Buffer.from('not a jpg, just text........').length, 'SOI?', Buffer.from('not a jpg, just text........').subarray(0, 3).toString('hex'));
const trunc = bands.subarray(0, 100);
console.log('truncated bands first100 SOI?', trunc.subarray(0, 3).toString('hex'), 'len', trunc.length);
try { magickConvert(trunc, { label: 'truncated100' }); console.log(' truncated NO ERROR'); } catch (e) { console.log(' truncated error:', e.message?.slice(0, 200), 'related', e.relatedErrors?.map(r => r.message?.slice(0, 160))); }

const wideJpg = await sharp({ create: { width: 4097, height: 4, channels: 3, background: { r: 255, g: 255, b: 255 } } }).jpeg({ quality: 92 }).toBuffer();
console.log('wide4097 jpeg bytes', wideJpg.length, 'identify SOI?', wideJpg.subarray(0, 3).toString('hex'));
try {
  const settings = new MagickReadSettings({ format: MagickFormat.Jpeg, frameCount: 1 });
  const images = MagickImageCollection.create();
  try { images.ping(new Uint8Array(wideJpg), settings); console.log(` wide PING ALONE (no ResourceLimits) succeeded: ${images[0].width}x${images[0].height}`); }
  catch (e) { console.log(' wide PING ALONE threw:', e.message, 'related', e.relatedErrors?.map(r => r.message)); }
  images.dispose();
} catch (e) { console.log(' wide ping outer', e.message); }
try { magickConvert(wideJpg, { label: 'wide4097-full-mirror' }); console.log(' wide full mirror: NO ERROR'); }
catch (e) { console.log(' wide full mirror error:', e.message, '(dimensions=checkDimensions mirror; MagickError=ping/read path)'); }

console.log('\ndone');
