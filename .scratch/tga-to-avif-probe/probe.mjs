import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for tga->avif (conversionDefinition('tga','avif')):
// identify(): identifyTga requires length>=30; footer signature 'TRUEVISION-XFILE.' at
//   bytes[len-18..len-1] => 'tga' at once. Otherwise header path: byte1(colorMapType)===0,
//   byte2(imageType)===2, byte16(pixelDepth) in {24,32}, width/height (uint16LE @12/@14) in
//   1..4096, and exact size 18+byte0(idLength)+w*h*(bits/8) or that +26. Descriptor byte17,
//   x/y origins (@8/@10) and color-map spec bytes are NOT checked by identifyTga.
// variantError(): isTgaLike (len>=18; footer, or colorMapType 0|1, imageType in
//   {0,1,2,3,9,10,11,32,33}, pixelDepth in {8,15,16,24,32}, dims 1..8192) => 'tgaVariant'.
// worker: identify mismatch != 'tga' => variantError(...) ?? 'invalid'; readImages is outside
//   the inner try, so a generic decode failure classifies 'invalid' (outer catch), while
//   validateFrames 'dimensions' passes through.
// readImages(): MagickReadSettings{format:Tga, frameCount:1}; ping; validateFrames
//   (1..4096/side, <=12_500_000 px, canvas incl page offsets); read; validate again; per image:
//   autoOrient(); icc? transformColorSpace(sRGB) : colorSpace!==sRGB ? set sRGB; resetPage();
//   strip(); depth=8.
// convert() single-image branch: resizeConversion (fit-inside Lanczos, fields int 1..4096 or
//   'settings'); encode -> prepareOutput(avif): image.quality = quality ?? 85 (no speed define,
//   no lossless branch for AVIF). write(AVIF) with verifyOutput identify(bytes)==='avif'.
// Equivalence limits: Node uses repo x86 magick.wasm (same bytes family as browser worker via
//   URL); ResourceLimits set in image-worker.initialize() are NOT set here, so oversize ping
//   behaviour in browser may classify 'dimensions' earlier than this mirror's manual check.
//   sharp only decodes/measures in Node. Browser agreement is asserted by
//   tests/tga-to-avif-landing.spec.ts, not proven here. Byte counts are probe measurements.

const W = 64, H = 32;

// Logical display image (x left->right, y top->bottom), RGB(A):
const bands24 = (x, y) =>
  x < 16 ? [215, 45, 40, 255]
  : x < 32 ? [30, 90, 215, 255]
  : x < 48 ? [40, 175, 85, 255]
  : y < 16 ? [245, 195, 35, 255]
  : [25, 35, 40, 255];
const bands32 = (x) =>
  x < 16 ? [215, 45, 40, 255]
  : x < 32 ? [12, 24, 36, 0]
  : x < 48 ? [40, 175, 85, 128]
  : [245, 195, 35, 255];

const TOP = 0x20, RIGHT = 0x10; // descriptor bit5 top-to-bottom, bit4 right-to-left
function storedCoords(descriptor) {
  const topDown = (descriptor & TOP) !== 0;
  const rightToLeft = (descriptor & RIGHT) !== 0;
  const rows = [];
  for (let s = 0; s < H; s++) {
    const y = topDown ? s : H - 1 - s;
    const row = [];
    for (let c = 0; c < W; c++) row.push([rightToLeft ? W - 1 - c : c, y]);
    rows.push(row);
  }
  return rows;
}
function header({ colorMapType = 0, imageType = 2, colorMapStart = 0, colorMapLength = 0, colorMapEntrySize = 0, pixelDepth = 24, descriptor = TOP, id = Buffer.alloc(0) }) {
  const buf = Buffer.alloc(18);
  buf[0] = id.length;
  buf[1] = colorMapType;
  buf[2] = imageType;
  buf.writeUInt16LE(colorMapStart, 3);
  buf.writeUInt16LE(colorMapLength, 5);
  buf[7] = colorMapEntrySize;
  buf.writeUInt16LE(0, 8);  // xOrigin
  buf.writeUInt16LE(0, 10); // yOrigin
  buf.writeUInt16LE(W, 12);
  buf.writeUInt16LE(H, 14);
  buf[16] = pixelDepth;
  buf[17] = descriptor;
  return Buffer.concat([buf, id]);
}
function pixelBytes([r, g, b, a], depth) {
  return depth === 32 ? Buffer.from([b, g, r, a]) : Buffer.from([b, g, r]);
}
const FOOTER = Buffer.concat([Buffer.alloc(8), Buffer.from('TRUEVISION-XFILE.', 'ascii'), Buffer.from([0])]); // 26 B
function buildTga({ depth = 24, descriptor = TOP, pixelFn = bands24, footer = false, id = Buffer.alloc(0) }) {
  const parts = [header({ pixelDepth: depth, descriptor, id })];
  for (const row of storedCoords(descriptor)) for (const [x, y] of row) parts.push(pixelBytes(pixelFn(x, y), depth));
  if (footer) parts.push(FOOTER);
  return Buffer.concat(parts);
}
function buildRle10({ footer = false } = {}) {
  // One run packet per 16px band per stored row (never crossing a scanline): header 0x8F,
  // then one BGR pixel. Stored top-down (descriptor 0x20).
  const parts = [header({ imageType: 10, pixelDepth: 24, descriptor: TOP })];
  for (const row of storedCoords(TOP)) {
    for (let band = 0; band < 4; band++) {
      const [x, y] = row[band * 16];
      parts.push(Buffer.from([0x80 | 15]), pixelBytes(bands24(x, y), 24));
    }
  }
  if (footer) parts.push(FOOTER);
  return Buffer.concat(parts);
}
const CMAP = [[215, 45, 40], [30, 90, 215], [40, 175, 85], [245, 195, 35], [25, 35, 40]];
function buildColormap1({ footer = false } = {}) {
  const parts = [header({ colorMapType: 1, imageType: 1, colorMapLength: CMAP.length, colorMapEntrySize: 24, pixelDepth: 8, descriptor: TOP })];
  for (const [r, g, b] of CMAP) parts.push(Buffer.from([b, g, r]));
  for (const row of storedCoords(TOP)) for (const [x, y] of row) {
    const idx = x < 16 ? 0 : x < 32 ? 1 : x < 48 ? 2 : y < 16 ? 3 : 4;
    parts.push(Buffer.from([idx]));
  }
  if (footer) parts.push(FOOTER);
  return Buffer.concat(parts);
}

// ---------- code mirrors ----------
const TGA_TYPES = new Set([0, 1, 2, 3, 9, 10, 11, 32, 33]);
const TGA_DEPTHS = new Set([8, 15, 16, 24, 32]);
function isTgaLike(bytes) {
  if (bytes.length < 18) return false;
  if (bytes.length >= 30 && Buffer.from(bytes.subarray(bytes.length - 18, bytes.length - 1)).toString('ascii') === 'TRUEVISION-XFILE.') return true;
  if (bytes[1] !== 0 && bytes[1] !== 1) return false;
  if (!TGA_TYPES.has(bytes[2])) return false;
  if (!TGA_DEPTHS.has(bytes[16])) return false;
  const w = bytes.readUInt16LE(12), h = bytes.readUInt16LE(14);
  return w > 0 && h > 0 && w <= 8192 && h <= 8192;
}
function identifyTgaMirror(bytes) {
  if (bytes.length < 30) return undefined;
  if (Buffer.from(bytes.subarray(bytes.length - 18, bytes.length - 1)).toString('ascii') === 'TRUEVISION-XFILE.') return 'tga';
  if (bytes[1] !== 0 || bytes[2] !== 2) return undefined;
  const bits = bytes[16];
  if (bits !== 24 && bits !== 32) return undefined;
  const w = bytes.readUInt16LE(12), h = bytes.readUInt16LE(14);
  if (!w || !h || w > 4096 || h > 4096) return undefined;
  const pixels = 18 + bytes[0] + w * h * (bits / 8);
  return bytes.length === pixels || bytes.length === pixels + 26 ? 'tga' : undefined;
}
function variantMirror(bytes) {
  return bytes.length >= 18 && isTgaLike(bytes) ? 'tgaVariant' : undefined;
}
function classifyMirror(bytes, label) {
  const id = identifyTgaMirror(bytes);
  console.log(`${label}: len=${bytes.length} type=${bytes[2]} cmap=${bytes[1]} depth=${bytes[16]} desc=0x${bytes[17].toString(16)} identifyTga=${id} isTgaLike=${isTgaLike(bytes)} pipelineResult=${id === 'tga' ? 'decode' : (variantMirror(bytes) ?? 'invalid')}`);
  return id;
}
function isoBrands(raw) {
  const bytes = Buffer.from(raw);
  const ascii = (o, s) => bytes.subarray(o, o + s).toString('ascii');
  if (bytes.length < 16 || ascii(4, 4) !== 'ftyp') return undefined;
  const end = bytes.readUInt32BE(0);
  const brands = [ascii(8, 4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
  return brands;
}

// ---------- fixtures ----------
const fixDir = fileURLToPath(new URL('../../tests/fixtures/examples/tga-to-avif', import.meta.url));
await mkdir(fixDir, { recursive: true });
const fx = {
  top24: buildTga({ depth: 24, descriptor: TOP }),
  bottom24: buildTga({ depth: 24, descriptor: 0x00 }),
  rightTop24: buildTga({ depth: 24, descriptor: TOP | RIGHT }), // decode-only probe case
  alpha32: buildTga({ depth: 32, descriptor: TOP | 8, pixelFn: (x) => bands32(x) }),
  rleNoFooter: buildRle10(),
  rleFooter: buildRle10({ footer: true }),
  cmapNoFooter: buildColormap1(),
  cmapFooter: buildColormap1({ footer: true }),
};
for (const [name, bytes] of Object.entries(fx)) classifyMirror(bytes, name);
for (const [name, file] of [['top24', 'bands.tga'], ['bottom24', 'origin-bottom.tga'], ['alpha32', 'alpha32.tga'], ['rleNoFooter', 'rle10.tga'], ['rleFooter', 'rle10-footer.tga'], ['cmapFooter', 'colormap1-footer.tga']]) {
  await writeFile(`${fixDir}/${file}`, fx[name]);
  console.log(`wrote tests/fixtures/examples/tga-to-avif/${file} (${fx[name].length} B)`);
}
// boundary mirrors (no decode claim)
classifyMirror(Buffer.from('not a tga file at all'), 'text');
classifyMirror(buildTga({ depth: 24, descriptor: TOP }).subarray(0, 21), 'truncated-but-header-ok?no-len<30-declared64x32');
{ // genuine tiny 1x1 type2 file: 21 B total
  const tiny = header({ pixelDepth: 24, descriptor: TOP });
  tiny.writeUInt16LE(1, 12); tiny.writeUInt16LE(1, 14);
  classifyMirror(Buffer.concat([tiny, Buffer.from([1, 2, 3])]), 'tiny1x1-nofooter');
}
{ // 16-bit depth mutation of an otherwise valid header (classification only)
  const m = Buffer.from(fx.top24); m[16] = 16;
  classifyMirror(m, 'depth16-mutant');
}
{ // type2 + 26 trailing zero bytes (no signature): header-path +26 allowance
  classifyMirror(Buffer.concat([fx.top24, Buffer.alloc(26)]), 'type2+26zeros');
}
console.log('FOOTER len', FOOTER.length, 'sig-check', Buffer.from(FOOTER.subarray(8, 25)).toString('ascii'));

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping: len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha} page=(${p.page.x},${p.page.y},${p.page.width}x${p.page.height})`);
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
function convertMirror(images, label, { width, quality } = {}) {
  const image = images[0];
  if (width !== undefined) {
    const scale = width / image.width;
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  image.quality = quality ?? 85;
  let out;
  image.write(MagickFormat.Avif, (b) => { out = Uint8Array.from(b); });
  console.log(`${label} quality=${image.quality} verify brands=${JSON.stringify(isoBrands(out))}`);
  return out;
}
async function decodedPixels(images, label) {
  let png; images[0].write(MagickFormat.Png, (b) => { png = Uint8Array.from(b); });
  const d = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  console.log(`${label} decoded(via PNG) ${d.info.width}x${d.info.height}: (8,16)=[${px(8, 16)}] (24,16)=[${px(24, 16)}] (40,16)=[${px(40, 16)}] (56,8)=[${px(56, 8)}] (56,24)=[${px(56, 24)}]`);
  return px;
}
async function describeAvif(bytes, label, sourceFn, srcW = W, srcH = H) {
  console.log(`${label} AVIF bytes=${bytes.length} brand@8=${Buffer.from(bytes.subarray(8, 12)).toString('ascii')}`);
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} mediaType=${meta.mediaType}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  if (d.info.width === srcW && d.info.height === srcH) {
    let maxRgb = 0, maxA = 0, sum = 0, n = 0;
    for (let y = 0; y < srcH; y++) for (let x = 0; x < srcW; x++) {
      const s = sourceFn(x, y), g = px(x, y);
      for (let c = 0; c < 3; c++) { const diff = Math.abs(s[c] - g[c]); maxRgb = Math.max(maxRgb, diff); sum += diff; n++; }
      maxA = Math.max(maxA, Math.abs(s[3] - g[3]));
    }
    console.log(`${label} deviation: maxAbsRGB=${maxRgb} meanAbsRGB=${(sum / n).toFixed(3)} maxAbsAlpha=${maxA}`);
  }
  return px;
}
async function runCase(label, bytes, { quality, width, sourceFn = bands24, decoded = true } = {}) {
  try {
    const images = readMirror(new Uint8Array(bytes), label);
    if (decoded) await decodedPixels(images, label);
    const avif = convertMirror(images, label, { quality, width });
    const px = await describeAvif(avif, label, sourceFn);
    for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 8], [56, 24]]) console.log(`${label} pixel ${x},${y} source=[${sourceFn(x, y)}] got=[${px(x, y)}]`);
    images.dispose();
    return avif;
  } catch (e) {
    console.log(`${label} THREW: ${String(e?.message ?? e).slice(0, 300)}`);
    return undefined;
  }
}

await runCase('A-top24-default85', fx.top24);
await runCase('B-bottom24-default85', fx.bottom24);
await runCase('B2-righttop24-default85(decode-probe)', fx.rightTop24);
await runCase('C-top24-w32', fx.top24, { width: 32 });
for (const q of [100, 50]) await runCase(`D-top24-q${q}`, fx.top24, { quality: q });
await runCase('E-alpha32-default85', fx.alpha32, { sourceFn: (x) => bands32(x) });
await runCase('F-rle10-footer-default85', fx.rleFooter);
await runCase('F2-rle10-nofooter-MagickOnly(no pipeline!)', fx.rleNoFooter);
await runCase('G-cmap1-footer-default85', fx.cmapFooter);
await runCase('G2-cmap1-nofooter-MagickOnly(no pipeline!)', fx.cmapNoFooter);
{ // truncated footered type2: identify passes via footer, decode should fail
  const trunc = Buffer.concat([fx.top24.subarray(0, 118), FOOTER]);
  classifyMirror(trunc, 'truncated-footered');
  await runCase('H-truncated-footered', trunc);
}
console.log('done');
