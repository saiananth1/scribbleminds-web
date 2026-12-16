import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// TGA fixtures are hand-built byte by byte (18-byte little-endian header, BGR(A) pixels).
// Logical image coordinates: x=0 left, y=0 TOP (display order). RGB pattern depends on
// both axes so a vertical/horizontal flip changes sampled values:
//   R = 20 + 30x, G = 30 + 40y, B = 10 + 15x + 20y   (max 230, 230, 215)
const W = 8, H = 6;
const rgb = (x, y) => [20 + 30 * x, 30 + 40 * y, 10 + 15 * x + 20 * y];
const ALPHAS = [0, 32, 64, 96, 128, 160, 192, 255];

function header({ type = 2, depth = 24, w = W, h = H, descriptor = 0, idLen = 0, cmapType = 0 }) {
  const b = Buffer.alloc(18);
  b[0] = idLen; b[1] = cmapType; b[2] = type;
  b.writeUInt16LE(w, 12); b.writeUInt16LE(h, 14);
  b[16] = depth; b[17] = descriptor;
  return b;
}
const FOOTER = Buffer.concat([Buffer.alloc(8), Buffer.from('TRUEVISION-XFILE.', 'ascii'), Buffer.from([0])]); // 26 bytes

// --- Fixture 1: 24-bit, type 2, descriptor 0x00 = bottom-left origin (bit5=0), left-to-right.
// Stored rows bottom-first, pixels B,G,R.
function bottom24() {
  const parts = [header({ depth: 24, descriptor: 0x00 })];
  for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) { const [r, g, b] = rgb(x, y); parts.push(Buffer.from([b, g, r])); }
  return Buffer.concat(parts);
}
// --- Fixture 2: 32-bit, type 2, descriptor 0x28 = top origin (bit5=1) + 8 alpha bits.
// Stored rows top-first, pixels B,G,R,A with A sweeping by column.
function top32(descriptor = 0x28) {
  const parts = [header({ depth: 32, descriptor })];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [r, g, b] = rgb(x, y); parts.push(Buffer.from([b, g, r, ALPHAS[x]])); }
  return Buffer.concat(parts);
}
// --- Supplementary: same 24-bit logical image stored from the other two corners.
function corner24(descriptor, topFirst, rightFirst) {
  const ys = [...Array(H).keys()]; if (!topFirst) ys.reverse();
  const xs = [...Array(W).keys()]; if (rightFirst) xs.reverse();
  const parts = [header({ depth: 24, descriptor })];
  for (const y of ys) for (const x of xs) { const [r, g, b] = rgb(x, y); parts.push(Buffer.from([b, g, r])); }
  return Buffer.concat(parts);
}
// --- Fixture 3: RLE type 10, 24-bit, bottom origin, 8x4 logical image with runs + raw packets.
const RLE_W = 8, RLE_H = 4;
const rleRgb = [
  [[200, 30, 30], [200, 30, 30], [200, 30, 30], [30, 200, 30], [30, 200, 30], [30, 30, 200], [30, 30, 200], [30, 30, 200]], // y0 top
  [[10, 20, 30], [40, 50, 60], [70, 80, 90], [100, 110, 120], [130, 140, 150], [160, 170, 180], [190, 200, 210], [220, 230, 240]], // y1 raw
  [[15, 225, 60], [15, 225, 60], [15, 225, 60], [15, 225, 60], [15, 225, 60], [15, 225, 60], [15, 225, 60], [15, 225, 60]], // y2 run of 8
  [[250, 128, 0], [1, 2, 3], [4, 5, 6], [7, 8, 9], [111, 112, 113], [111, 112, 113], [111, 112, 113], [111, 112, 113]], // y3 raw4 + run4
];
const bgr = ([r, g, b]) => Buffer.from([b, g, r]);
function rle10(withFooter) {
  const parts = [header({ type: 10, depth: 24, w: RLE_W, h: RLE_H, descriptor: 0x00 })];
  // Stored bottom row first: y3, y2, y1, y0. Packets never cross a row.
  parts.push(Buffer.from([0x03]), ...rleRgb[3].slice(0, 4).map(bgr));            // raw packet, 4 px
  parts.push(Buffer.from([0x83]), bgr(rleRgb[3][4]));                              // run packet, 4 px
  parts.push(Buffer.from([0x87]), bgr(rleRgb[2][0]));                              // run packet, 8 px
  parts.push(Buffer.from([0x07]), ...rleRgb[1].map(bgr));                          // raw packet, 8 px
  parts.push(Buffer.from([0x82]), bgr(rleRgb[0][0]), Buffer.from([0x81]), bgr(rleRgb[0][3]), Buffer.from([0x82]), bgr(rleRgb[0][5]));
  const body = Buffer.concat(parts);
  return withFooter ? Buffer.concat([body, FOOTER]) : body;
}

// --- Mirror of src/tools/image/image-codecs.ts identifyTga / isTgaLike / variantError (tga branch) ---
const tgaImageTypes = new Set([0, 1, 2, 3, 9, 10, 11, 32, 33]);
const tgaPixelDepths = new Set([8, 15, 16, 24, 32]);
function isTgaLike(bytes, view) {
  if (bytes.length < 18) return false;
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
function identifyTga(bytes, view) {
  if (bytes.length < 30) return;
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
function variantKind(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (isTgaLike(bytes, view)) return 'tgaVariant';
  return 'invalid';
}
const identifyMirror = (bytes) => identifyTga(bytes, new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));

// --- Fixtures to disk ---
const fixDir = fileURLToPath(new URL('../../tests/fixtures/examples/tga-to-png/', import.meta.url));
const scrDir = fileURLToPath(new URL('./', import.meta.url));
const fixtures = {
  'bottom-origin-24.tga': bottom24(),
  'top-origin-32.tga': top32(),
  'rle-footer.tga': rle10(true),
};
for (const [name, buf] of Object.entries(fixtures)) await writeFile(fixDir + name, buf);
await writeFile(scrDir + 'rle-no-footer.tga', rle10(false));
await writeFile(scrDir + 'top-origin-32-alpha0.tga', top32(0x20)); // 32-bit but descriptor declares 0 alpha bits
console.log('fixtures written:', Object.entries(fixtures).map(([n, b]) => `${n}=${b.length}B`).join(' '));
console.log('rle-no-footer bytes', rle10(false).length, 'rle-footer bytes', rle10(true).length);

// --- Mirror read: image-codecs readImages (frameCount 1, ping+read, autoOrient, icc->sRGB else force sRGB,
// resetPage, strip, depth 8) then convert(to=png): prepareOutput png = no-op; optional fit-resize Lanczos.
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);
const MAXD = 4096, MAXP = 12_500_000;
function checkDims(w, h) { if (w < 1 || h < 1 || w > MAXD || h > MAXD || w * h > MAXP) throw new Error('dimensions'); }

function magickConvert(bytes, fitWidth) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(bytes, settings);
    checkDims(images[0].width, images[0].height); // validateFrames ping pass
    console.log(` ping ${images[0].width}x${images[0].height} depth=${images[0].depth} alpha=${images[0].hasAlpha} orient=${images[0].orientation} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)}`);
    images.read(bytes, settings);
    checkDims(images[0].width, images[0].height);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
      } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    if (fitWidth !== undefined) {
      const scale = Math.min(fitWidth / image.width, Infinity);
      const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(` resize fit width=${fitWidth} -> ${tw}x${th}`);
    }
    let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
    return out;
  } finally { images.dispose(); }
}

async function decodedPngPng(buffer) {
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return r;
}
function px(r, x, y) { const o = (y * r.info.width + x) * r.info.channels; return [...r.data.subarray(o, o + 4)]; }

async function checkExact(label, tgaBytes, logicalRgba, w, h, fitWidth) {
  const id = identifyMirror(tgaBytes);
  console.log(`\n[${label}] identify=${id ?? variantKind(tgaBytes)} bytes=${tgaBytes.length}`);
  if (id !== 'tga') { console.log(` [${label}] NOT identified -> worker refusal kind=${variantKind(tgaBytes)}`); return null; }
  let png;
  try { png = magickConvert(new Uint8Array(tgaBytes), fitWidth); }
  catch (e) { console.log(` [${label}] magick threw: ${e.message}`); return null; }
  const meta = await sharp(png).metadata();
  console.log(` [${label}] PNG bytes=${png.length} meta=${JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, channels: meta.channels, hasAlpha: meta.hasAlpha })}`);
  const r = await decodedPngPng(png);
  console.log(` [${label}] raw channels=${r.info.channels} (after ensureAlpha)`);
  let mismatches = 0; const samples = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const got = px(r, x, y), want = logicalRgba(x, y);
    if (JSON.stringify(got) !== JSON.stringify(want)) { if (mismatches < 6) samples.push(`(${x},${y}) got ${got} want ${want}`); mismatches++; }
  }
  console.log(` [${label}] FULL-IMAGE exact compare ${w * h} px, mismatches=${mismatches} ${samples.join('; ')}`);
  for (const [x, y] of [[0, 0], [7, 0], [0, 5], [7, 5], [4, 2], [3, 3]].filter(([x, y]) => x < w && y < h))
    console.log(`  sample (${x},${y}) = ${px(r, x, y)} expected ${logicalRgba(x, y)}`);
  return png;
}

const logical24 = (x, y) => [...rgb(x, y), 255];
const logical32 = (x, y) => [...rgb(x, y), ALPHAS[x]];
const logicalRle = (x, y) => [...rleRgb[y][x], 255];

const p1 = await checkExact('bottom24 descriptor0x00', fixtures['bottom-origin-24.tga'], logical24, W, H);
if (p1) await writeFile(scrDir + 'bottom24-magick.png', p1);
const p2 = await checkExact('top32 descriptor0x28', fixtures['top-origin-32.tga'], logical32, W, H);
if (p2) await writeFile(scrDir + 'top32-magick.png', p2);
const p3 = await checkExact('rle10+footer descriptor0x00', fixtures['rle-footer.tga'], logicalRle, RLE_W, RLE_H);
if (p3) await writeFile(scrDir + 'rle-footer-magick.png', p3);

// Identification-only / refusal probes (no decode attempted, mirroring worker order: identify first)
console.log('\n--- refusal identification ---');
for (const [label, buf] of [
  ['rle10-no-footer', rle10(false)],
  ['garbage-bytes', Buffer.from('not a tga at all, plain text')],
  ['truncated-bottom24 (last 3 bytes cut)', bottom24().subarray(0, bottom24().length - 3)],
  ['bottom24 + 1 trailing junk byte', Buffer.concat([bottom24(), Buffer.from([0])])],
]) {
  const id = identifyMirror(buf);
  console.log(` ${label}: identify=${id ?? 'undefined'} -> ${id ? 'would decode' : 'refusal kind=' + variantKind(buf)} bytes=${buf.length}`);
}

// Supplementary decode probes (NOT planned as landing claims unless exact):
await checkExact('SUPP bottom-right 24 descriptor0x10', corner24(0x10, false, true), logical24, W, H);
await checkExact('SUPP top-right 24 descriptor0x30', corner24(0x30, true, true), logical24, W, H);
await checkExact('SUPP top32 descriptor0x20 (0 alpha bits declared)', top32(0x20), logical32, W, H);

// Resize dims probe on bottom24 (gradient: no exact-pixel claim planned)
console.log('\n--- resize probe (dims/bytes only) ---');
try {
  const fitted = magickConvert(new Uint8Array(bottom24()), 4);
  const m = await sharp(fitted).metadata();
  console.log(` width=4 fit -> ${m.width}x${m.height} bytes=${fitted.length}`);
} catch (e) { console.log(' resize threw', e.message); }

// Dimension-cap probe: footer-identified 4097x2 24-bit (identify bypasses its own 4096 check via footer;
// validateFrames checkDimensions in readImages must refuse) — mirror ping only, no full decode claim.
console.log('\n--- dimension cap probe (footer 4097x2) ---');
{
  const wide = Buffer.concat([header({ depth: 24, w: 4097, h: 2, descriptor: 0x00 }), Buffer.alloc(4097 * 2 * 3, 128), FOOTER]);
  console.log(' identify=', identifyMirror(wide));
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(wide), settings);
    console.log(` ping ${images[0].width}x${images[0].height}`);
    try { checkDims(images[0].width, images[0].height); console.log(' checkDims PASSED (unexpected)'); }
    catch (e) { console.log(' checkDims threw', e.message, '-> dimensions refusal'); }
  } catch (e) { console.log(' ping threw:', e.message); } finally { images.dispose(); }
}
console.log('\ndone');
