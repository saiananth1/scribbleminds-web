// Probe: psd-to-gif at tool defaults via code-equivalent path.
// Mirrors src/tools/image/image-codecs.ts for from='psd', to='gif':
//  identify(): 8BPS + version 1 + depth 8 (@22) + color mode 3 RGB (@24); else undefined.
//  variantError(): 8BPS prefix or expected 'psd'/.psd name -> 'psdVariant'.
//  readImages(): MagickReadSettings{format:Psd, frameCount:1}; ping, validate, read;
//    per image: autoOrient(); icc? transform to sRGB profile : colorSpace!=sRGB ? set sRGB;
//    resetPage(); strip(); depth=8.
//  convert(): single-image branch: resizeConversion (fit inside, Lanczos); encode ->
//    prepareOutput(image,'gif') is a NO-OP in code (branches exist only for jpg/avif/webp/tiff),
//    then image.write(MagickFormat.Gif) + verifyOutput re-identify as gif.
// Engine: repo @imagemagick/magick-wasm x86 build (browser variant, same bytes image-worker.ts
// loads via ?url). sharp is used only to MEASURE outputs in Node, never in the mirror path.
// Equivalence limits: browser runs the same WASM in a Worker; byte/pixel equality in-browser
// is asserted by tests/psd-to-gif-landing.spec.ts, not proven here.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try {
  // Mirror image-worker.ts ResourceLimits (caps that make ping throw on oversize headers).
  ResourceLimits.width = 4096n; ResourceLimits.height = 4096n;
  ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n;
  ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n;
  ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n;
} catch (e) { log('limits fail', e.message); }
log('init x86 (browser variant) OK, wasm bytes', wasm.length);

// --- replicate identify() psd branch + variantError() psd rules (image-codecs.ts:109-164) ---
function identifyPsd(bytes) {
  if (bytes.length < 26) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  if (ascii(0, 4) === '8BPS' && view.getUint16(4) === 1 && view.getUint16(22) === 8 && view.getUint16(24) === 3) return 'psd';
  return undefined;
}
function variantPsd(bytes, filename, expected) {
  if (bytes.length >= 4) {
    const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
    if (ascii(0, 4) === '8BPS') return 'psdVariant';
  }
  if (expected === 'psd' || (filename !== undefined && /\.psd$/i.test(filename))) return 'psdVariant';
  return undefined;
}
function header(bytes, label) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  log(`${label} header: sig=${ascii(0, 4)} version=${view.getUint16(4)} channels=${view.getUint16(12)} height=${view.getUint32(14)} width=${view.getUint32(18)} depth=${view.getUint16(22)} colorMode=${view.getUint16(24)}`);
  log(`${label} sections: colorModeDataLen=${view.getUint32(26)} imageResourcesLen=${view.getUint32(30)} layerMaskLen=${view.getUint32(34)}`);
  log(`${label} identifyPsd=${identifyPsd(bytes)} variantPsd(x.psd,expected=psd)=${variantPsd(bytes, 'x.psd', 'psd')}`);
}

// --- mirror readImages() psd branch + normalize loop ---
function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  log(`${label} ping count=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} profiles=${JSON.stringify(images[0].profileNames)}`);
  images.read(bytes, settings);
  log(`${label} read count=${images.length}`);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      log(`${label} icc present -> transformed to sRGB`);
    } else if (image.colorSpace !== ColorSpace.sRGB) {
      image.colorSpace = ColorSpace.sRGB;
      log(`${label} no icc, colorSpace was ${String(image.colorSpace)} -> set sRGB`);
    } else log(`${label} already sRGB, no icc`);
    image.resetPage(); image.strip(); image.depth = 8;
    log(`${label} after normalize ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
  }
  return images;
}
// --- mirror convert() single-image branch for gif: resize fit, prepareOutput gif = no-op ---
function writeGif(images, label, widthField) {
  const image = images[0];
  if (widthField !== undefined && widthField !== null) {
    const scale = Math.min(widthField / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    log(`${label} resized to ${tw}x${th}`);
  }
  // prepareOutput(image,'gif'): NO branch in code -> no background/alpha/quality/colors set.
  let out;
  image.write(MagickFormat.Gif, (b) => { out = Uint8Array.from(b); });
  return out;
}
async function px(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}
async function report(label, out, points) {
  const meta = await sharp(out).metadata();
  const hdr = Buffer.from(out.subarray(0, 13));
  log(` ${label}: bytes=${out.length} header=${hdr.subarray(0, 6).toString('ascii')} w=${out[6] | (out[7] << 8)} h=${out[8] | (out[9] << 8)} packed=0x${out[10].toString(16).padStart(2, '0')} gctEntries=${out[10] & 0x80 ? 2 ** ((out[10] & 7) + 1) : 0} meta=${JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, pages: meta.pages, hasAlpha: meta.hasAlpha, isPalette: meta.isPalette })}`);
  for (const [x, y] of points) log(`   pixel (${x},${y})`, await px(out, x, y));
  // distinct colours in decoded output (to confirm <=256 exactness claim scope)
  const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const seen = new Set();
  for (let i = 0; i < raw.data.length; i += 4) seen.add([...raw.data.subarray(i, i + 4)].join(','));
  log(`   distinct RGBA colours: ${seen.size} ${[...seen].slice(0, 6).join(' | ')}`);
  return out;
}

// ============ A) repo fixture layers.psd (real Photoshop file) ============
const repoPsdPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/layers.psd', import.meta.url));
const repoBytes = new Uint8Array(await readFile(repoPsdPath));
log('\n=== A) repo layers.psd === bytes', repoBytes.length);
header(repoBytes, 'layers');
// layer/mask section parse (correct offsets): section at 38, u32 layerInfoLen, then '8BIM', i16 signed count
{
  const v = new DataView(repoBytes.buffer, repoBytes.byteOffset, repoBytes.byteLength);
  const lmLen = v.getUint32(34);
  const liLen = v.getUint32(38);
  const ascii = (o, s) => String.fromCharCode(...repoBytes.subarray(o, o + s));
  log(` layers layerMaskLen=${lmLen} layerInfoLen=${liLen} sig@42=${ascii(42, 4)} signedLayerCount=${v.getInt16(46)} imageDataAt=${38 + lmLen} compression=${v.getUint16(38 + lmLen)}`);
}
{
  const images = readMirror(repoBytes, 'layers tool-path');
  // composite truth via PNG intermediate (alpha kept)
  let png; images[0].write(MagickFormat.Png, (b) => { png = Uint8Array.from(b); });
  await writeFile(here('./layers-composite.png'), png);
  const cmeta = await sharp(png).metadata();
  log(` layers composite PNG: ${png.length} bytes meta=${JSON.stringify({ format: cmeta.format, width: cmeta.width, height: cmeta.height, hasAlpha: cmeta.hasAlpha })}`);
  for (const [x, y] of [[8, 12], [24, 12], [40, 12], [0, 0], [47, 23]]) log(`  composite pixel (${x},${y})`, await px(png, x, y));
  const gif = writeGif(images, 'layers default', null);
  await writeFile(here('./layers.gif'), gif);
  await report('layers GIF default', gif, [[8, 12], [24, 12], [40, 12], [0, 0], [47, 23]]);
  const images2 = readMirror(repoBytes, 'layers width24');
  const gif24 = writeGif(images2, 'layers width24', 24);
  await writeFile(here('./layers-w24.gif'), gif24);
  await report('layers GIF width24', gif24, [[4, 6], [23, 6], [12, 6]]);
}

// ============ B) header gates (identify mirror + ping limits) ============
log('\n=== B) header gates ===');
const patched = (mutate) => { const c = Uint8Array.from(repoBytes); mutate(new DataView(c.buffer, c.byteOffset, c.byteLength)); return c; };
for (const [label, bytes] of [
  ['depth16', patched((v) => v.setUint16(22, 16))],
  ['modeCMYK(4)', patched((v) => v.setUint16(24, 4))],
  ['version2(PSB)', patched((v) => v.setUint16(4, 2))],
  ['width4097', patched((v) => v.setUint32(18, 4097))],
]) {
  log(`${label}: identify=${identifyPsd(bytes)} variant=${variantPsd(bytes, 'layers.psd', 'psd')}`);
  if (label === 'width4097') {
    try {
      const s = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
      const coll = MagickImageCollection.create();
      coll.ping(bytes, s);
      log(` width4097 ping unexpectedly OK: ${coll[0].width}x${coll[0].height} (limits line recorded)`);
    } catch (e) { log(` width4097 ping throws: ${e.message}`); }
  }
}
log(` non-psd bytes: identify=${identifyPsd(new Uint8Array(Buffer.from('not a psd at all')))} variant(named .psd, expected psd)=${variantPsd(new Uint8Array(Buffer.from('not a psd at all')), 'notes.psd', 'psd')}`);

// ============ C) hand-built semi-transparent PSD (raw, compression 0, 4ch) ============
// Layout (all big-endian): 26B header (8BPS, v1, reserved 6B zero, channels=4, H, W, depth 8, mode 3)
// + u32 colorModeLen=0 + u32 imageResourcesLen=0 + u32 layerMaskLen=0
// + image data: u16 compression=0 + planar R plane, G, B, A (each W*H bytes, row-major).
// Pattern 64x32 mirrors avif sibling zones: left half opaque 220,36,34;
// top-right fully transparent (0,0,0,0); bottom-right 32,120,208 at alpha 128.
log('\n=== C) hand-built semi.psd (64x32 raw) ===');
function buildSemiPsd() {
  const W = 64, H = 32, CH = 4;
  const planes = [new Uint8Array(W * H), new Uint8Array(W * H), new Uint8Array(W * H), new Uint8Array(W * H)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let r, g, b, a;
    if (x < 32) { r = 220; g = 36; b = 34; a = 255; }
    else if (y < 16) { r = 0; g = 0; b = 0; a = 0; }
    else { r = 32; g = 120; b = 208; a = 128; }
    planes[0][i] = r; planes[1][i] = g; planes[2][i] = b; planes[3][i] = a;
  }
  const head = Buffer.alloc(26 + 12);
  head.write('8BPS', 0, 'ascii');
  head.writeUInt16BE(1, 4);
  // bytes 6..11 reserved zero (already)
  head.writeUInt16BE(CH, 12);
  head.writeUInt32BE(H, 14);
  head.writeUInt32BE(W, 18);
  head.writeUInt16BE(8, 22);
  head.writeUInt16BE(3, 24);
  head.writeUInt32BE(0, 26); head.writeUInt32BE(0, 30); head.writeUInt32BE(0, 34);
  const comp = Buffer.alloc(2); comp.writeUInt16BE(0, 0);
  return Buffer.concat([head, comp, ...planes.map((p) => Buffer.from(p))]);
}
const semiBytes = buildSemiPsd();
await writeFile(here('./semi.psd'), semiBytes);
log(` semi.psd built bytes=${semiBytes.length} expected=${26 + 12 + 2 + 4 * 64 * 32}`);
header(new Uint8Array(semiBytes), 'semi');
try {
  const images = readMirror(new Uint8Array(semiBytes), 'semi tool-path');
  let png; images[0].write(MagickFormat.Png, (b) => { png = Uint8Array.from(b); });
  await writeFile(here('./semi-composite.png'), png);
  log(` semi composite PNG: ${png.length} bytes`);
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [33, 17], [63, 31]]) log(`  semi composite pixel (${x},${y})`, await px(png, x, y));
  const gif = writeGif(images, 'semi default', null);
  await writeFile(here('./semi.gif'), gif);
  await report('semi GIF default', gif, [[8, 16], [40, 8], [48, 24], [33, 17], [63, 31]]);
  const images2 = readMirror(new Uint8Array(semiBytes), 'semi width32');
  const gif32 = writeGif(images2, 'semi width32', 32);
  await writeFile(here('./semi-w32.gif'), gif32);
  await report('semi GIF width32', gif32, [[4, 8], [20, 4], [24, 12]]);
} catch (e) {
  log(' semi hand-built FAILED:', e.message);
  // Fallback provenance: Magick-written PSD from the same raw pixels, then mirror-read it.
  log(' fallback: writing PSD via Magick from raw RGBA, then mirror-reading...');
  const W = 64, H = 32;
  const raw = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    if (x < 32) { raw[o] = 220; raw[o + 1] = 36; raw[o + 2] = 34; raw[o + 3] = 255; }
    else if (y < 16) { raw[o] = 0; raw[o + 1] = 0; raw[o + 2] = 0; raw[o + 3] = 0; }
    else { raw[o] = 32; raw[o + 1] = 120; raw[o + 2] = 208; raw[o + 3] = 128; }
  }
  const seed = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  const coll = MagickImageCollection.create();
  coll.read(new Uint8Array(seed), new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 }));
  let psdOut; coll[0].write(MagickFormat.Psd, (b) => { psdOut = Uint8Array.from(b); });
  await writeFile(here('./semi-magick.psd'), psdOut);
  log(` semi-magick.psd bytes=${psdOut.length}`);
  header(psdOut, 'semi-magick');
  const images = readMirror(psdOut, 'semi-magick tool-path');
  let png; images[0].write(MagickFormat.Png, (b) => { png = Uint8Array.from(b); });
  log(` semi-magick composite PNG: ${png.length} bytes`);
  for (const [x, y] of [[8, 16], [40, 8], [48, 24]]) log(`  semi-magick composite pixel (${x},${y})`, await px(png, x, y));
  const gif = writeGif(images, 'semi-magick default', null);
  await writeFile(here('./semi.gif'), gif);
  await report('semi-magick GIF default', gif, [[8, 16], [40, 8], [48, 24]]);
}
log('\nDONE');
