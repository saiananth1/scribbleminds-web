import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for bmp->avif (conversionDefinition('bmp','avif')):
// identify(): 'BM' at 0..2 and length > 54 => 'bmp' (line 157); anything else is not bmp here.
// worker (image-worker.ts): from !== expected('bmp') => variantError(...) ?? 'invalid'.
// readImages(): MagickReadSettings{format:Bmp, frameCount:1}; ping; validateFrames (1..4096 px/side,
//   <=12_500_000 px); read; validateFrames again; per image: autoOrient(); icc profile present?
//   transformColorSpace(sRGB) : colorSpace!==sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image branch: resizeConversion (fit-inside Lanczos, fields 1..4096 int or 'settings');
//   encode -> prepareOutput(avif): image.quality = quality ?? 85  (NO speed define, NO lossless branch
//   for AVIF in code; contrast webp lossless/method defined just below it in the same function).
//   write(MagickFormat.Avif) with verifyOutput: identify(bytes) must === 'avif' (ftyp brand check).
// Equivalence limits: Node uses the repo x86 magick.wasm bytes with initializeImageMagick (the browser
//   variant, as in image-worker.ts via URL). sharp only decodes/measures outputs in Node; it is not in
//   the browser path. Browser pixel agreement within the tolerances logged here is asserted by
//   tests/bmp-to-avif-landing.spec.ts, not proven here. AVIF encode byte counts are probe measurements,
//   not a promise for every runtime/image.

const W = 64, H = 32;

// ---------- hand-built BMP fixtures (Node Buffer, BITMAPINFOHEADER) ----------
function buildBmp({ bpp, topDown = false, pixelFn }) {
  const bytesPerPixel = bpp / 8;
  const rowSize = Math.floor((W * bpp + 31) / 32) * 4; // rows padded to 4 bytes
  const imageSize = rowSize * H;
  const fileSize = 54 + imageSize;
  const buf = Buffer.alloc(fileSize);
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(54, 10); // bfOffBits
  buf.writeUInt32LE(40, 14); // BITMAPINFOHEADER size
  buf.writeInt32LE(W, 18);
  buf.writeInt32LE(topDown ? -H : H, 22); // positive = bottom-up rows, negative = top-down
  buf.writeUInt16LE(1, 26); // planes
  buf.writeUInt16LE(bpp, 28);
  buf.writeUInt32LE(0, 30); // BI_RGB uncompressed
  buf.writeUInt32LE(imageSize, 34);
  buf.writeInt32LE(2835, 38); // 72 dpi-ish, irrelevant to decode
  buf.writeInt32LE(2835, 42);
  // pixel array: BGR(A), bottom-up unless topDown
  for (let stored = 0; stored < H; stored++) {
    const y = topDown ? stored : H - 1 - stored;
    let offset = 54 + stored * rowSize;
    for (let x = 0; x < W; x++) {
      const [r, g, b, a] = pixelFn(x, y);
      buf[offset++] = b; buf[offset++] = g; buf[offset++] = r;
      if (bytesPerPixel === 4) buf[offset++] = a;
    }
  }
  return buf;
}
const bands24 = (x, y) =>
  x < 16 ? [220, 36, 34, 255]
  : x < 32 ? [34, 84, 220, 255]
  : x < 48 ? [36, 180, 90, 255]
  : y < 16 ? [240, 200, 40, 255]   // top-right: yellow
  : [30, 30, 34, 255];             // bottom-right: near-black (proves bottom-up row order)
const bands32 = (x) =>
  x < 16 ? [220, 36, 34, 255]
  : x < 32 ? [10, 20, 30, 0]       // fully transparent, arbitrary RGB in file
  : x < 48 ? [36, 180, 90, 128]    // half transparent
  : [240, 200, 40, 255];

const fixture24 = buildBmp({ bpp: 24, pixelFn: bands24 });
console.log('fixture24 bytes', fixture24.length, 'sig', fixture24.subarray(0, 2).toString('ascii'),
  'offBits', fixture24.readUInt32LE(10), 'dibSize', fixture24.readUInt32LE(14),
  'w', fixture24.readInt32LE(18), 'h', fixture24.readInt32LE(22), 'bpp', fixture24.readUInt16LE(28),
  'compression', fixture24.readUInt32LE(30));
await mkdir(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-avif', import.meta.url)), { recursive: true });
await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-avif/bands.bmp', import.meta.url)), fixture24);
await writeFile(fileURLToPath(new URL('./bands.bmp', import.meta.url)), fixture24);
console.log('wrote tests/fixtures/examples/bmp-to-avif/bands.bmp');

// ---------- code mirrors ----------
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  if (ascii(0, 2) === 'BM' && bytes.length > 54) return 'bmp';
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
console.log('identifyMirror(fixture24)', identifyMirror(fixture24));
console.log("identifyMirror('not a bmp file at all')", identifyMirror(Buffer.from('not a bmp file at all')));
console.log("identifyMirror('BM'+60 zero bytes)", identifyMirror(Buffer.concat([Buffer.from('BM'), Buffer.alloc(60)])));

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping: len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha}`);
  // validateFrames mirror: 1..4096 per side, <=12_500_000 total
  if (p.width < 1 || p.height < 1 || p.width > 4096 || p.height > 4096 || p.width * p.height > 12_500_000) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    const before = `${image.width}x${image.height}`;
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) console.log(`${label} icc present: code transforms to sRGB profile`);
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no icc profile`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
  }
  return images;
}

function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  // resizeConversion mirror
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  // prepareOutput(avif) mirror: only image.quality assignment; no speed/lossless define in code.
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

async function describeAvif(bytes, label, sourceFn, srcW = W, srcH = H) {
  console.log(`${label} AVIF bytes=${bytes.length} brand@8=${Buffer.from(bytes.subarray(8, 12)).toString('ascii')}`);
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space} depth=${meta.depth}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  // full-image deviation vs source, only meaningful when dims match source
  if (d.info.width === srcW && d.info.height === srcH) {
    let maxRgb = 0, maxAlpha = 0, sumRgb = 0, n = 0;
    for (let y = 0; y < srcH; y++) for (let x = 0; x < srcW; x++) {
      const src = sourceFn(x, y), got = px(x, y);
      for (let c = 0; c < 3; c++) { const diff = Math.abs(src[c] - got[c]); if (diff > maxRgb) maxRgb = diff; sumRgb += diff; n++; }
      maxAlpha = Math.max(maxAlpha, Math.abs(src[3] - got[3]));
    }
    console.log(`${label} deviation vs source: maxAbsRGB=${maxRgb} meanAbsRGB=${(sumRgb / n).toFixed(3)} maxAbsAlpha=${maxAlpha}`);
  }
  return { meta, px, raw: d };
}

// ---------- case A: default quality (blank = 85), blank size, 24-bit ----------
{
  const images = readMirror(new Uint8Array(fixture24), 'A24');
  // decoded pixel check via PNG transport BEFORE encode steps (fresh read)
  const png = pngTransport(images[0]);
  const pd = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ppx = (x, y) => { const o = (y * pd.info.width + x) * pd.info.channels; return [...pd.data.subarray(o, o + 4)]; };
  console.log('A24 decoded(via PNG) pixels: (8,16)=[' + ppx(8, 16) + '] (24,16)=[' + ppx(24, 16) + '] (40,16)=[' + ppx(40, 16) + '] (56,8)=[' + ppx(56, 8) + '] (56,24)=[' + ppx(56, 24) + ']');
  const avif = convertMirror(images, 'A24-default85');
  await writeFile(fileURLToPath(new URL('./bands.avif', import.meta.url)), avif);
  const r = await describeAvif(avif, 'A24-default85', bands24);
  for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 8], [56, 24], [15, 16], [16, 16], [47, 16], [48, 16]]) {
    console.log(`A24-default85 pixel ${x},${y} source=[${bands24(x, y)}] got=[${r.px(x, y)}]`);
  }
  images.dispose();
}

// ---------- case B: width 32 fit ----------
{
  const images = readMirror(new Uint8Array(fixture24), 'B24');
  const avif = convertMirror(images, 'B24-w32-q85', { width: 32 });
  await writeFile(fileURLToPath(new URL('./bands-w32.avif', import.meta.url)), avif);
  const r = await describeAvif(avif, 'B24-w32-q85', bands24);
  for (const [x, y] of [[4, 8], [12, 8], [20, 8], [28, 4], [28, 12]]) {
    console.log(`B24-w32 pixel ${x},${y} got=[${r.px(x, y)}] (source zones: scaled centres)`);
  }
  images.dispose();
}

// ---------- case C/D: quality 100 and 50 branches ----------
for (const q of [100, 50]) {
  const images = readMirror(new Uint8Array(fixture24), `Q${q}`);
  const avif = convertMirror(images, `Q${q}`, { quality: q });
  await writeFile(fileURLToPath(new URL(`./bands-q${q}.avif`, import.meta.url)), avif);
  const r = await describeAvif(avif, `Q${q}`, bands24);
  for (const [x, y] of [[8, 16], [24, 16], [56, 8]]) {
    console.log(`Q${q} pixel ${x},${y} source=[${bands24(x, y)}] got=[${r.px(x, y)}]`);
  }
  images.dispose();
}

// ---------- case E: 32-bit alpha through Magick ----------
{
  const fixture32 = buildBmp({ bpp: 32, pixelFn: (x, y) => bands32(x) });
  console.log('fixture32 bytes', fixture32.length, 'bpp', fixture32.readUInt16LE(28), 'identifyMirror', identifyMirror(fixture32));
  await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-avif/alpha32.bmp', import.meta.url)), fixture32);
  const images = readMirror(new Uint8Array(fixture32), 'E32');
  const png = pngTransport(images[0]);
  const pd = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ppx = (x, y) => { const o = (y * pd.info.width + x) * pd.info.channels; return [...pd.data.subarray(o, o + 4)]; };
  console.log(`E32 decoded(via PNG): (8,16)=[${ppx(8, 16)}] (24,16)=[${ppx(24, 16)}] (40,16)=[${ppx(40, 16)}] (56,16)=[${ppx(56, 16)}]`);
  const avif = convertMirror(images, 'E32-default85');
  await writeFile(fileURLToPath(new URL('./alpha32.avif', import.meta.url)), avif);
  const r = await describeAvif(avif, 'E32-default85', (x) => bands32(x));
  for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 16]]) {
    console.log(`E32-default85 pixel ${x},${y} source=[${bands32(x)}] got=[${r.px(x, y)}]`);
  }
  images.dispose();
}

// ---------- case F: top-down (negative height) row order ----------
{
  const td = buildBmp({ bpp: 24, topDown: true, pixelFn: bands24 });
  const images = readMirror(new Uint8Array(td), 'F-topdown');
  const png = pngTransport(images[0]);
  const pd = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ppx = (x, y) => { const o = (y * pd.info.width + x) * pd.info.channels; return [...pd.data.subarray(o, o + 4)]; };
  console.log(`F-topdown decoded(via PNG): (56,8)=[${ppx(56, 8)}] expect yellow [240,200,40,255]; (56,24)=[${ppx(56, 24)}] expect [30,30,34,255]`);
  images.dispose();
}

// ---------- case G: corrupt BM-magic bytes -> ping/read failure ----------
{
  const corrupt = Buffer.concat([Buffer.from('BM'), Buffer.alloc(120, 0xff)]);
  console.log('G corrupt identifyMirror', identifyMirror(corrupt));
  try {
    const images = readMirror(new Uint8Array(corrupt), 'G-corrupt');
    images.dispose();
    console.log('G-corrupt readMirror unexpectedly succeeded');
  } catch (e) {
    console.log('G-corrupt readMirror threw:', String(e?.message ?? e).slice(0, 300));
  }
}

console.log('done');
