import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for jpg->avif (conversionDefinition('jpg','avif')):
// identify(): bytes[0]=FF, [1]=D8, [2]=FF => 'jpg' (line 156), after length>=12 guard (line 143).
// worker (image-worker.ts): identified format !== expected('jpg') => variantError(...) ?? 'invalid'.
// readImages(): MagickReadSettings{format:Jpeg, frameCount:1} (jpg is not gif/webp animated);
//   ping; validateFrames (1..4096 px/side, <=12_500_000 px, <=48 frames); read; validateFrames again;
//   per image: autoOrient(); profileNames includes 'icc' ? transformColorSpace(sRGB profile) :
//   colorSpace!==sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image branch: resizeConversion (fit-inside Lanczos, fields 1..4096 int or 'settings',
//   quality 1..100 int or 'settings'); encode -> prepareOutput(avif): image.quality = quality ?? 85
//   (NO speed define, NO lossless branch for AVIF in code; contrast webp lossless/method just below it).
//   write(MagickFormat.Avif) with verifyOutput: identify(bytes) must === 'avif' (ftyp brand check).
// Equivalence limits: Node uses the repo x86 magick.wasm bytes with initializeImageMagick (the browser
//   variant, as in image-worker.ts via URL). sharp only builds fixtures and measures outputs in Node;
//   it is not in the browser path. Browser pixel agreement within tolerances logged here is asserted by
//   tests/jpg-to-avif-landing.spec.ts, not proven here. AVIF/JPEG byte counts are probe measurements of
//   these fixtures, not a promise for every runtime/image. The ICC branch below now performs the real
//   transformColorSpace(sRGB) using the bytes from src/tools/image/srgb-profile.ts; it is exercised only
//   by the oriented fixture, whose Magick profileNames include 'icc' (sharp withMetadata adds one).

const W = 64, H = 32;

// ---------- deterministic raw pictures (sharp raw buffer) ----------
function rawBuffer(width, height, fn) {
  const buf = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [r, g, b] = fn(x, y);
    const o = (y * width + x) * 3;
    buf[o] = r; buf[o + 1] = g; buf[o + 2] = b;
  }
  return buf;
}
// bands: three vertical bands + right band split top/bottom. Interiors are >=8px from any edge.
const bandsFn = (x, y) =>
  x < 16 ? [220, 36, 34]
  : x < 32 ? [34, 84, 220]
  : x < 48 ? [36, 180, 90]
  : y < 16 ? [240, 200, 40]
  : [30, 30, 34];
// oriented stored picture: four quadrants, stored 64x32, EXIF orientation 6 (rotate 90 CW to display).
// Stored TL=red, TR=blue, BL=green, BR=yellow. After a 90 CW turn display is 32x64 with
// display TL=stored BL(green), TR=stored TL(red), BL=stored BR(yellow), BR=stored TR(blue).
const quadrantsFn = (x, y) =>
  y < 16 ? (x < 32 ? [220, 36, 34] : [34, 84, 220])
         : (x < 32 ? [36, 180, 90] : [240, 200, 40]);

async function buildJpeg(width, height, fn, opts, extra = null) {
  let pipe = sharp(rawBuffer(width, height, fn), { raw: { width, height, channels: 3 } });
  if (extra) pipe = extra(pipe);
  return pipe.jpeg(opts).toBuffer();
}

function jpegSofMarker(bytes) {
  // Walk JPEG markers until SOS (FFDA); return SOFn marker name seen in the header.
  let off = 2; // skip SOI FF D8
  while (off + 3 < bytes.length) {
    if (bytes[off] !== 0xff) return `no-marker-at-${off}`;
    const marker = bytes[off + 1];
    if (marker === 0xda) return 'SOS before SOF';
    if (marker === 0xc0) return 'SOF0 (sequential, FF C0)';
    if (marker === 0xc2) return 'SOF2 (progressive, FF C2)';
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { off += 2; continue; }
    const len = bytes.readUInt16BE(off + 2);
    if (len < 2) return `bad-len-at-${off}`;
    off += 2 + len;
  }
  return 'end-before-SOF';
}

async function describeJpeg(bytes, label) {
  const meta = await sharp(bytes).metadata();
  console.log(`${label} JPEG bytes=${bytes.length} SOI(3)=${[...bytes.subarray(0,3)].map(b=>b.toString(16).padStart(2,'0')).join(' ')} marker=${jpegSofMarker(bytes)} sharp: ${meta.width}x${meta.height} format=${meta.format} space=${meta.space} chroma=${meta.chromaSubsampling} progressive=${meta.isProgressive} orientation=${meta.orientation} hasProfile=${meta.hasProfile} autoOrient=${JSON.stringify(meta.autoOrient)} exifBytes=${meta.exif?.length ?? 0}`);
  return meta;
}

// ---------- code mirrors ----------
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  return undefined;
}
function isoBrandMirror(bytes) {
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  if (bytes.length < 16 || ascii(4, 4) !== 'ftyp') return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = view.getUint32(0);
  const brands = [ascii(8, 4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
  return brands;
}

// ---------- build fixtures ----------
const bandsRaw = rawBuffer(W, H, bandsFn);
const bandsJpg = await buildJpeg(W, H, bandsFn, { quality: 90, chromaSubsampling: '4:2:0' });
const progressiveJpg = await buildJpeg(W, H, bandsFn, { quality: 90, chromaSubsampling: '4:2:0', progressive: true });
const orientedJpg = await buildJpeg(W, H, quadrantsFn, { quality: 90, chromaSubsampling: '4:2:0' }, (p) => p.withMetadata({ orientation: 6 }));

console.log('identifyMirror(bands)', identifyMirror(bandsJpg));
console.log("identifyMirror('not a jpg file at all')", identifyMirror(Buffer.from('not a jpg file at all')));
console.log('identifyMirror(FF D8 FF + garbage)', identifyMirror(Buffer.concat([Buffer.from([0xff,0xd8,0xff]), Buffer.alloc(32, 0x41)])));
await describeJpeg(bandsJpg, 'bands');
await describeJpeg(progressiveJpg, 'progressive');
await describeJpeg(orientedJpg, 'oriented(stored)');

const fixturesDir = fileURLToPath(new URL('../../tests/fixtures/examples/jpg-to-avif', import.meta.url));
await mkdir(fixturesDir, { recursive: true });
await writeFile(`${fixturesDir}/bands.jpg`, bandsJpg);
await writeFile(`${fixturesDir}/progressive.jpg`, progressiveJpg);
await writeFile(`${fixturesDir}/oriented.jpg`, orientedJpg);
await writeFile(fileURLToPath(new URL('./bands.jpg', import.meta.url)), bandsJpg);
await writeFile(fileURLToPath(new URL('./progressive.jpg', import.meta.url)), progressiveJpg);
await writeFile(fileURLToPath(new URL('./oriented.jpg', import.meta.url)), orientedJpg);
console.log('wrote fixtures bands.jpg progressive.jpg oriented.jpg to tests/fixtures/examples/jpg-to-avif/');

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

const srgbProfileTs = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfileB64 = srgbProfileTs.match(/"([^"]+)"/)[1];
const srgbProfileBytes = new Uint8Array(Buffer.from(srgbProfileB64, 'base64'));
console.log('srgb profile bytes from src/tools/image/srgb-profile.ts', srgbProfileBytes.length);

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Jpeg, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping: len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha}`);
  if (p.width < 1 || p.height < 1 || p.width > 4096 || p.height > 4096 || p.width * p.height > 12_500_000) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    const before = `${image.width}x${image.height}`;
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) {
      console.log(`${label} icc present: code transforms to sRGB profile (performing real transformColorSpace)`);
      image.transformColorSpace(new ColorProfile(srgbProfileBytes));
    }
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no icc profile`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} orientation=${String(image.orientation)}`);
  }
  return images;
}

function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  image.quality = quality ?? 85;
  console.log(`${label} quality set to ${image.quality}`);
  let out;
  image.write(MagickFormat.Avif, (b) => { out = Uint8Array.from(b); });
  console.log(`${label} verifyOutput brand check: ftyp brands=${JSON.stringify(isoBrandMirror(out))} -> identify 'avif' = ${isoBrandMirror(out)?.includes('avif')}`);
  return out;
}

function pngTransport(image) {
  let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); }); return out;
}

async function rawOf(buffer) {
  return sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}
function pxAt(raw, x, y) {
  const o = (y * raw.info.width + x) * raw.info.channels;
  return [...raw.data.subarray(o, o + 4)];
}
function deviation(aRaw, bRaw, label) {
  // aRaw,bRaw are sharp raw results with same dims
  if (aRaw.info.width !== bRaw.info.width || aRaw.info.height !== bRaw.info.height) {
    console.log(`${label} deviation skipped: dims differ ${aRaw.info.width}x${aRaw.info.height} vs ${bRaw.info.width}x${bRaw.info.height}`);
    return null;
  }
  let maxRgb = 0, sum = 0, n = 0, maxAt = null;
  for (let y = 0; y < aRaw.info.height; y++) for (let x = 0; x < aRaw.info.width; x++) {
    const pa = pxAt(aRaw, x, y), pb = pxAt(bRaw, x, y);
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(pa[c] - pb[c]);
      if (d > maxRgb) { maxRgb = d; maxAt = [x, y, c, pa, pb]; }
      sum += d; n++;
    }
  }
  console.log(`${label} whole-image deviation: maxAbsRGB=${maxRgb} at=${JSON.stringify(maxAt)} meanAbsRGB=${(sum / n).toFixed(3)}`);
  return { maxRgb, mean: sum / n };
}

async function describeAvif(bytes, label) {
  console.log(`${label} AVIF bytes=${bytes.length} brand@8=${Buffer.from(bytes.subarray(8, 12)).toString('ascii')}`);
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space} depth=${meta.depth} orientation=${meta.orientation} exif=${meta.exif ? meta.exif.length : 0} icc=${meta.icc ? meta.icc.length : 0}`);
  return meta;
}

// Interior sample points for bands (all >=8px from a band edge)
const BAND_POINTS = [[8,16],[24,16],[40,16],[56,8],[56,24]];
async function runCase(label, jpgBytes, { width, quality, points = BAND_POINTS, srcFn = bandsFn, srcLabel = 'bandsFn(intended raw)' } = {}) {
  const images = readMirror(new Uint8Array(jpgBytes), label);
  const decodedPng = pngTransport(images[0]);
  const decodedRaw = await rawOf(decodedPng);
  console.log(`${label} decoded-JPEG-mirror (PNG transport) dims=${decodedRaw.info.width}x${decodedRaw.info.height}`);
  for (const [x,y] of points) {
    if (x < decodedRaw.info.width && y < decodedRaw.info.height) console.log(`${label} decoded pixel ${x},${y}=[${pxAt(decodedRaw,x,y)}] intended=${JSON.stringify(srcFn?.(x,y))}`);
  }
  const avif = convertMirror(images, label, { width, quality });
  await writeFile(fileURLToPath(new URL(`./${label}.avif`, import.meta.url)), avif);
  await describeAvif(avif, label);
  const avifRaw = await rawOf(Buffer.from(avif));
  console.log(`${label} AVIF dims=${avifRaw.info.width}x${avifRaw.info.height}`);
  for (const [x,y] of points) {
    if (x < avifRaw.info.width && y < avifRaw.info.height) console.log(`${label} AVIF pixel ${x},${y}=[${pxAt(avifRaw,x,y)}] decoded=[${pxAt(decodedRaw,x,y)}]`);
    else if (width) console.log(`${label} AVIF pixel ${x},${y} out of fitted dims`);
  }
  if (!width && avifRaw.info.width === decodedRaw.info.width && avifRaw.info.height === decodedRaw.info.height) {
    deviation(decodedRaw, avifRaw, `${label} decodedJPEG->AVIF`);
    // first-generation loss: intended raw (only when dims/intended fn align with decoded, i.e. unrotated cases)
    if (srcFn && decodedRaw.info.width === W && decodedRaw.info.height === H && points === BAND_POINTS) {
      // build intended raw in sharp form
      const intendedRaw = await rawOf(await sharp(rawBuffer(W,H,srcFn), {raw:{width:W,height:H,channels:3}}).png().toBuffer());
      deviation(intendedRaw, decodedRaw, `${label} intendedRaw->decodedJPEG(first loss)`);
    }
  }
  images.dispose();
  return { decodedRaw, avifRaw, avif };
}

// Case A: bands default (quality blank = 85)
await runCase('bands-default85', bandsJpg, {});
// Case B: bands width 32
{
  const images = await runCase('bands-w32', bandsJpg, { width: 32, points: [[4,8],[12,8],[20,8],[28,4],[28,12]], srcFn: null });
}
// Case C/D: quality 100 and 50
await runCase('bands-q100', bandsJpg, { quality: 100 });
await runCase('bands-q50', bandsJpg, { quality: 50 });

// Case E: oriented (stored 64x32, orientation 6) -> display 32x64, quadrants rotated CW
await runCase('oriented-default85', orientedJpg, {
  points: [[8,16],[24,16],[8,48],[24,48]],
  srcFn: null,
});
console.log('oriented expected display quadrants: TL(8,16)=green[36,180,90] TR(24,16)=red[220,36,34] BL(8,48)=yellow[240,200,40] BR(24,48)=blue[34,84,220] (before JPEG+AVIF loss)');

// Case F: progressive JPEG (same raw picture, progressive encoding)
await runCase('progressive-default85', progressiveJpg, {});

// Case G: corrupt / misnamed bytes
{
  const corrupt = Buffer.concat([Buffer.from([0xff,0xd8,0xff]), Buffer.alloc(64, 0x41)]);
  console.log('G corrupt identifyMirror', identifyMirror(corrupt));
  try {
    const images = readMirror(new Uint8Array(corrupt), 'G-corrupt');
    images.dispose();
    console.log('G-corrupt readMirror unexpectedly succeeded');
  } catch (e) {
    console.log('G-corrupt readMirror threw:', String(e?.message ?? e).slice(0, 300));
  }
  const pngBytes = await sharp(bandsRaw, {raw:{width:W,height:H,channels:3}}).png().toBuffer();
  console.log('G png-bytes identifyMirror', identifyMirror(pngBytes), '(worker: png !== expected jpg => invalid)');
}

console.log('done');
