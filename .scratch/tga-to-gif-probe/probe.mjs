// Probe for tga-to-gif landing. Mirrors src/tools/image/image-codecs.ts:
// identifyTga/isTgaLike/variantError classification, readImages (frameCount 1,
// autoOrient, ICC->sRGB else set sRGB, resetPage, strip, depth 8), resizeConversion
// (fit within box, Lanczos), convert single-frame encode with NO GIF prepareOutput
// branch, verifyOutput identify(gif)==='gif' (GIF87a/GIF89a header).
// Engine: repo @imagemagick/magick-wasm x86 build (same file the worker imports
// via '@imagemagick/magick-wasm/magick.wasm'). Equivalence limits: browser adds
// ResourceLimits (4096px, 12.5MP area, 176MB) and a 35s timeout (process-image.ts);
// the identify/variantError ports below are reimplementations verified only against
// the hand-built files here, not imported from src.
import { initializeImageMagick, MagickImageCollection, MagickReadSettings, MagickFormat,
  MagickGeometry, FilterType, ColorSpace, ColorProfile } from '@imagemagick/magick-wasm';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = new URL('.', import.meta.url);
const fixturesDir = new URL('../../tests/fixtures/examples/tga-to-gif/', here);
await mkdir(here, { recursive: true });
await mkdir(fixturesDir, { recursive: true });

const wasm = await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', here)));
await initializeImageMagick(wasm);

// ---------- TGA builders ----------
function header({ idLen = 0, cmapType = 0, type = 2, width, height, depth, descriptor = 0, cmapLen = 0, cmapEntry = 0 }) {
  const b = Buffer.alloc(18);
  b[0] = idLen; b[1] = cmapType; b[2] = type;
  b.writeUInt16LE(0, 3); b.writeUInt16LE(cmapLen, 5); b[7] = cmapEntry;
  b.writeUInt16LE(0, 8); b.writeUInt16LE(0, 10);
  b.writeUInt16LE(width, 12); b.writeUInt16LE(height, 14);
  b[16] = depth; b[17] = descriptor;
  return b;
}
const FOOTER = Buffer.concat([Buffer.alloc(8), Buffer.from('TRUEVISION-XFILE.', 'ascii'), Buffer.from([0])]); // 26 bytes
const px32 = (r, g, bl, a) => Buffer.from([bl, g, r, a]); // BGRA
const px24 = (r, g, bl) => Buffer.from([bl, g, r]); // BGR

// display(x,y) given in top-down rows; serialize bottom-first unless topOrigin/rightOrigin.
function buildTrueColor({ width, height, depth, descriptor, id = Buffer.alloc(0), displayPx, footer = false }) {
  const topOrigin = (descriptor & 0x20) !== 0;
  const rightOrigin = (descriptor & 0x10) !== 0;
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) row.push(displayPx(x, y));
    if (rightOrigin) row.reverse();
    rows.push(row);
  }
  if (!topOrigin) rows.reverse();
  const body = Buffer.concat(rows.flat());
  const head = header({ idLen: id.length, type: 2, width, height, depth, descriptor });
  return Buffer.concat([head, id, body, ...(footer ? [FOOTER] : [])]);
}

// ---------- identify ports (image-codecs.ts) ----------
const tgaImageTypes = new Set([0, 1, 2, 3, 9, 10, 11, 32, 33]);
const tgaPixelDepths = new Set([8, 15, 16, 24, 32]);
function viewOf(bytes) { return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }
function isTgaLike(bytes) {
  if (bytes.length < 18) return false;
  const view = viewOf(bytes);
  if (bytes.length >= 30) {
    const footer = String.fromCharCode(...bytes.subarray(bytes.length - 18, bytes.length - 1));
    if (footer === 'TRUEVISION-XFILE.') return true;
  }
  if (bytes[1] !== 0 && bytes[1] !== 1) return false;
  if (!tgaImageTypes.has(bytes[2])) return false;
  if (!tgaPixelDepths.has(bytes[16])) return false;
  const width = view.getUint16(12, true), height = view.getUint16(14, true);
  return width > 0 && height > 0 && width <= 8192 && height <= 8192;
}
function identifyTga(bytes) {
  if (bytes.length < 30) return;
  const view = viewOf(bytes);
  const footer = String.fromCharCode(...bytes.subarray(bytes.length - 18, bytes.length - 1));
  if (footer === 'TRUEVISION-XFILE.') return 'tga';
  if (bytes[1] !== 0 || bytes[2] !== 2) return;
  const bits = bytes[16];
  if (bits !== 24 && bits !== 32) return;
  const width = view.getUint16(12, true), height = view.getUint16(14, true);
  if (!width || !height || width > 4096 || height > 4096) return;
  const pixels = 18 + bytes[0] + width * height * (bits / 8);
  if (bytes.length === pixels || bytes.length === pixels + 26) return 'tga';
}
function classify(bytes) {
  if (identifyTga(bytes) === 'tga') return 'tga';
  if (bytes.length >= 18 && isTgaLike(bytes)) return 'tgaVariant';
  return 'invalid';
}

// ---------- readImages / resize / encode mirrors ----------
const sRGBProfileBytes = null; // TGA carries no ICC; branch not exercised (colorSpace check below mirrors code)
function readMirror(bytes) {
  const images = MagickImageCollection.create();
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  try {
    images.ping(bytes, settings);
    images.read(bytes, settings);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        // not expected for TGA; would transform with repo sRGB profile
        image.transformColorSpace(new ColorProfile(sRGBProfileBytes ?? new Uint8Array(0)));
      } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage();
      image.strip();
      image.depth = 8;
    }
    return images;
  } catch (e) { images.dispose(); throw e; }
}
function resizeMirror(image, width, height) {
  if (width === undefined && height === undefined) return;
  const scale = Math.min(width === undefined ? Infinity : width / image.width,
    height === undefined ? Infinity : height / image.height);
  const tw = Math.max(1, Math.round(image.width * scale));
  const th = Math.max(1, Math.round(image.height * scale));
  if (tw === image.width && th === image.height) return;
  image.resize(new MagickGeometry(tw, th), FilterType.Lanczos);
  image.resetPage();
}
function encodeGifMirror(bytes, { width, height } = {}) {
  const images = readMirror(bytes);
  try {
    resizeMirror(images[0], width, height);
    // prepareOutput has no gif branch in image-codecs.ts
    const out = images[0].write(MagickFormat.Gif, (b) => Uint8Array.from(b));
    return Buffer.from(out);
  } finally { images.dispose(); }
}
function readPixelsMirror(bytes) {
  const images = readMirror(bytes);
  try {
    const img = images[0];
    const rgba = img.getPixels((p) => p.toByteArray(0, 0, img.width, img.height, 'RGBA'));
    return { width: img.width, height: img.height, colorSpace: String(img.colorSpace), hasAlpha: img.hasAlpha, depth: img.depth, rgba: Buffer.from(rgba) };
  } finally { images.dispose(); }
}
async function sharpPixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}
function parseGif(buf) {
  const packed = buf[10];
  const gctEntries = (packed & 0x80) ? 2 ** ((packed & 0x07) + 1) : 0;
  let gce = null;
  for (let i = 0; i + 7 < buf.length; i++) {
    if (buf[i] === 0x21 && buf[i + 1] === 0xf9 && buf[i + 2] === 4) { gce = { packed: buf[i + 3], transIndex: buf[i + 6] }; break; }
  }
  return { header: buf.subarray(0, 6).toString('ascii'), width: buf.readUInt16LE(6), height: buf.readUInt16LE(8),
    packedByte: packed.toString(16).padStart(2, '0'), gctEntries, gce, bytes: buf.length };
}
const log = [];
const note = (s) => { log.push(s); console.log(s); };

// ---------- Fixture 1: main 64x32 32-bit bottom-origin ----------
function mainDisplay(x, y) {
  if (y < 16 && x < 32) return px32(220, 36, 34, 255);
  if (y < 16) return px32(0, 0, 0, 0);
  if (x < 32) return px32(32, 120, 208, 255);
  return px32(24, 190, 96, 128);
}
const mainTga = buildTrueColor({ width: 64, height: 32, depth: 32, descriptor: 0x08, displayPx: mainDisplay });
note(`main rgba.tga bytes=${mainTga.length} classify=${classify(mainTga)} (expect 18+64*32*4=${18 + 64 * 32 * 4})`);
const mainRead = readPixelsMirror(mainTga);
const mp = (x, y) => [...mainRead.rgba.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4)];
note(`main decoded TGA ${mainRead.width}x${mainRead.height} colorSpace=${mainRead.colorSpace} hasAlpha=${mainRead.hasAlpha} depth=${mainRead.depth}`);
note(`main TGA pixels display: (8,16)=${mp(8, 16)} (40,8)=${mp(40, 8)} (48,24)=${mp(48, 24)}`);
const mainGif = encodeGifMirror(mainTga);
note(`main GIF ${JSON.stringify(parseGif(mainGif))}`);
note(`main GIF pixels: (8,16)=${await sharpPixel(mainGif, 8, 16)} (40,8)=${await sharpPixel(mainGif, 40, 8)} (48,24)=${await sharpPixel(mainGif, 48, 24)}`);
note(`main GIF meta ${JSON.stringify(await sharp(mainGif).metadata().then(m => ({ format: m.format, width: m.width, height: m.height, pages: m.pages, hasAlpha: m.hasAlpha, isPalette: m.isPalette })))}`);
const mainSmall = encodeGifMirror(mainTga, { width: 32 });
note(`main GIF width32 ${JSON.stringify(parseGif(mainSmall))} pixels (4,8)=${await sharpPixel(mainSmall, 4, 8)} (20,4)=${await sharpPixel(mainSmall, 20, 4)} (24,12)=${await sharpPixel(mainSmall, 24, 12)}`);

// ---------- Fixture 2: origin pair 8x4 24-bit ----------
const originRows = [
  [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]],
  [[255, 255, 0], [0, 255, 255], [255, 0, 255], [0, 0, 0]],
  [[128, 0, 0], [0, 128, 0], [0, 0, 128], [128, 128, 0]],
  [[200, 180, 20], [20, 180, 200], [200, 20, 180], [90, 90, 90]],
];
const originDisplay = (x, y) => px24(...originRows[y][x % 4]);
const bottomTga = buildTrueColor({ width: 8, height: 4, depth: 24, descriptor: 0x00, displayPx: originDisplay });
const topTga = buildTrueColor({ width: 8, height: 4, depth: 24, descriptor: 0x20, displayPx: originDisplay });
note(`origin-bottom bytes=${bottomTga.length} classify=${classify(bottomTga)}; origin-top bytes=${topTga.length} classify=${classify(topTga)}`);
const bottomGif = encodeGifMirror(bottomTga);
const topGif = encodeGifMirror(topTga);
note(`origin GIFs: bottom ${JSON.stringify(parseGif(bottomGif))} top ${JSON.stringify(parseGif(topGif))} identicalBytes=${bottomGif.equals(topGif)}`);
for (const [x, y] of [[0, 0], [3, 0], [0, 3], [5, 2], [7, 1]]) {
  note(`origin pixel (${x},${y}): bottom=${await sharpPixel(bottomGif, x, y)} top=${await sharpPixel(topGif, x, y)} expected=${[...originRows[y][x % 4], 255]}`);
}
const topRightTga = buildTrueColor({ width: 8, height: 4, depth: 24, descriptor: 0x30, displayPx: originDisplay });
note(`origin-top-right(0x30) classify=${classify(topRightTga)} gifIdentical=${encodeGifMirror(topRightTga).equals(bottomGif)}`);

// ---------- Fixture 3: 24-bit RGB 16x16 ----------
const rgb24 = buildTrueColor({
  width: 16, height: 16, depth: 24, descriptor: 0x00,
  displayPx: (x) => x < 8 ? px24(200, 200, 40) : px24(40, 40, 200),
});
note(`rgb24 bytes=${rgb24.length} classify=${classify(rgb24)}`);
const rgb24Gif = encodeGifMirror(rgb24);
note(`rgb24 GIF ${JSON.stringify(parseGif(rgb24Gif))} meta=${JSON.stringify(await sharp(rgb24Gif).metadata().then(m => ({ hasAlpha: m.hasAlpha, isPalette: m.isPalette, pages: m.pages })))} pixels (4,8)=${await sharpPixel(rgb24Gif, 4, 8)} (12,8)=${await sharpPixel(rgb24Gif, 12, 8)}`);

// ---------- Alpha sweep 15x1 ----------
const sweepAlphas = [0, 1, 16, 32, 64, 96, 110, 120, 127, 128, 160, 192, 224, 254, 255];
const sweep = buildTrueColor({
  width: 15, height: 1, depth: 32, descriptor: 0x28,
  displayPx: (x) => px32(200, 40, 160, sweepAlphas[x]),
});
note(`sweep classify=${classify(sweep)} decodedAlphas=${[...readPixelsMirror(sweep).rgba.filter((_, i) => i % 4 === 3)]}`);
const sweepGif = encodeGifMirror(sweep);
const sweepOut = [];
for (let x = 0; x < 15; x++) sweepOut.push(`${sweepAlphas[x]}->${(await sharpPixel(sweepGif, x, 0))[3]}`);
note(`alpha sweep in->GIF alpha: ${sweepOut.join(' ')}`);
note(`sweep GIF ${JSON.stringify(parseGif(sweepGif))} pixel0=${await sharpPixel(sweepGif, 0, 0)} pixel14=${await sharpPixel(sweepGif, 14, 0)}`);

// ---------- Descriptor alpha-bits probe: 32-bit descriptor 0x00 vs 0x08 ----------
// displayPx is 32-bit BGRA with alphas [0,128,255,255]; descriptor low nibble 0 vs 8.
for (const descriptor of [0x00, 0x08]) {
  const tga = buildTrueColor({
    width: 4, height: 1, depth: 32, descriptor,
    displayPx: (x) => px32(200, 40, 160, [0, 128, 255, 255][x]),
  });
  const r = readPixelsMirror(tga);
  note(`desc 0x${descriptor.toString(16).padStart(2, '0')} classify=${classify(tga)} decodedRGBA alphas=${[0, 1, 2, 3].map(i => r.rgba[i * 4 + 3]).join(',')} hasAlpha=${r.hasAlpha}`);
}

// ---------- RLE / variant probes ----------
function rleFile({ type = 10, depth = 24, width = 8, height = 2, footer = false, rows }) {
  const head = header({ type, width, height, depth, descriptor: 0x00 });
  const packets = rows.map((c) => Buffer.concat([Buffer.from([0x80 | (width - 1)]), px24(...c)]));
  return Buffer.concat([head, ...packets, ...(footer ? [FOOTER] : [])]);
}
const rleRows = [[255, 0, 0], [0, 0, 255]];
for (const [label, bytes] of [
  ['rle-nofooter', rleFile({ rows: rleRows })],
  ['rle-footer', rleFile({ rows: rleRows, footer: true })],
]) {
  note(`${label} bytes=${bytes.length} classify=${classify(bytes)}`);
  try {
    const gif = encodeGifMirror(bytes);
    note(`${label} Magick GIF ${JSON.stringify(parseGif(gif))} pixels (0,0)=${await sharpPixel(gif, 0, 0)} (0,1)=${await sharpPixel(gif, 0, 1)}`);
  } catch (e) { note(`${label} Magick error: ${String(e.message ?? e).split('\n')[0]}`); }
}
// 16-bit true-color, grayscale, truncated exact-size, bad bytes, ID field
const t16 = buildTrueColor({ width: 4, height: 2, depth: 16, descriptor: 0x00, displayPx: () => Buffer.from([0xff, 0x7f]) });
note(`16bit bytes=${t16.length} classify=${classify(t16)} (expect tgaVariant)`);
const gray = (() => { const h = header({ type: 3, width: 4, height: 2, depth: 8 }); return Buffer.concat([h, Buffer.alloc(8, 128)]); })();
note(`gray8 bytes=${gray.length} classify=${classify(gray)} (expect tgaVariant)`);
const truncated = Buffer.from(bottomTga.subarray(0, bottomTga.length - 3));
note(`truncated-24bit bytes=${truncated.length} classify=${classify(truncated)} (expect tgaVariant)`);
note(`bad-bytes classify=${classify(Buffer.from('not a tga file at all......'))} (expect invalid)`);
const withId = buildTrueColor({ width: 8, height: 4, depth: 24, descriptor: 0x00, id: Buffer.from('test'), displayPx: originDisplay });
note(`with-id bytes=${withId.length} classify=${classify(withId)} gifIdenticalToBottom=${encodeGifMirror(withId).equals(bottomGif)}`);
const withFooter = buildTrueColor({ width: 64, height: 32, depth: 32, descriptor: 0x08, displayPx: mainDisplay, footer: true });
note(`main+footer bytes=${withFooter.length} classify=${classify(withFooter)} gifIdentical=${encodeGifMirror(withFooter).equals(mainGif)}`);

// ---------- Publish fixtures ----------
await writeFile(new URL('rgba.tga', fixturesDir), mainTga);
await writeFile(new URL('rgba.gif', fixturesDir), mainGif);
await writeFile(new URL('origin-bottom.tga', fixturesDir), bottomTga);
await writeFile(new URL('origin-top.tga', fixturesDir), topTga);
await writeFile(new URL('probe-log.md', here), `# tga-to-gif probe log\n\n${log.join('\n')}\n`);
note('fixtures written: tests/fixtures/examples/tga-to-gif/{rgba.tga,rgba.gif,origin-bottom.tga,origin-top.tga}');
