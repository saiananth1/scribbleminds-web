// Probe 2: can a PSD file carry semi-transparent composite pixels through the mirror read?
// Author a PSD with Magick's own PSD writer from a known RGBA image (same 64x32 zones:
// left opaque 220,36,34; top-right 0,0,0,0; bottom-right 32,120,208 @ alpha 128),
// then mirror-read it exactly as image-codecs.ts readImages('psd') does and GIF-encode.
// Provenance is stated honestly: this PSD is probe-authored by Magick's writer, NOT a
// Photoshop save. It is only used to measure alpha handling IF the mirror read preserves it.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
log('init x86 OK');

function header(bytes, label) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  log(`${label}: sig=${ascii(0, 4)} ver=${view.getUint16(4)} ch=${view.getUint16(12)} h=${view.getUint32(14)} w=${view.getUint32(18)} depth=${view.getUint16(22)} mode=${view.getUint16(24)} cmdLen=${view.getUint32(26)} irLen=${view.getUint32(30)} lmLen=${view.getUint32(34)} bytes=${bytes.length}`);
}
async function px(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}
function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  log(`${label} ping count=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} hasAlpha=${images[0].hasAlpha} profiles=${JSON.stringify(images[0].profileNames)}`);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
    log(`${label} after normalize ${image.width}x${image.height} hasAlpha=${image.hasAlpha}`);
  }
  return images;
}
function writeGif(images, label, widthField) {
  const image = images[0];
  if (widthField !== undefined && widthField !== null) {
    const scale = Math.min(widthField / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    log(`${label} resized to ${tw}x${th}`);
  }
  let out; image.write(MagickFormat.Gif, (b) => { out = Uint8Array.from(b); });
  return out;
}
async function report(label, out, points) {
  const meta = await sharp(out).metadata();
  log(` ${label}: bytes=${out.length} header=${Buffer.from(out.subarray(0, 6)).toString('ascii')} w=${out[6] | (out[7] << 8)} h=${out[8] | (out[9] << 8)} packed=0x${out[10].toString(16).padStart(2, '0')} gct=${out[10] & 0x80 ? 2 ** ((out[10] & 7) + 1) : 0} meta=${JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, pages: meta.pages, hasAlpha: meta.hasAlpha, isPalette: meta.isPalette })}`);
  for (const [x, y] of points) log(`   pixel (${x},${y})`, await px(out, x, y));
  const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const seen = new Set();
  for (let i = 0; i < raw.data.length; i += 4) seen.add([...raw.data.subarray(i, i + 4)].join(','));
  log(`   distinct RGBA: ${seen.size} ${[...seen].slice(0, 8).join(' | ')}`);
  return out;
}

// --- author seed PNG -> Magick PNG read -> PSD write (single image) ---
const W = 64, H = 32;
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  if (x < 32) { raw[o] = 220; raw[o + 1] = 36; raw[o + 2] = 34; raw[o + 3] = 255; }
  else if (y < 16) { raw[o] = 0; raw[o + 1] = 0; raw[o + 2] = 0; raw[o + 3] = 0; }
  else { raw[o] = 32; raw[o + 1] = 120; raw[o + 2] = 208; raw[o + 3] = 128; }
}
const seedPng = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
log('seed PNG', seedPng.length, 'pixels', await px(seedPng, 8, 16), await px(seedPng, 40, 8), await px(seedPng, 48, 24));
const coll = MagickImageCollection.create();
coll.read(new Uint8Array(seedPng), new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 }));
let psdOut; coll[0].write(MagickFormat.Psd, (b) => { psdOut = Uint8Array.from(b); });
await writeFile(here('./semi-magick.psd'), psdOut);
log('semi-magick.psd written', psdOut.length);
header(psdOut, 'semi-magick');
try {
  const images = readMirror(psdOut, 'semi-magick tool-path');
  let png; images[0].write(MagickFormat.Png, (b) => { png = Uint8Array.from(b); });
  await writeFile(here('./semi-magick-composite.png'), png);
  log(`semi-magick composite PNG ${png.length} bytes`);
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [33, 17], [63, 31]]) log(` composite pixel (${x},${y})`, await px(png, x, y));
  const gif = writeGif(images, 'semi-magick default', null);
  await writeFile(here('./semi-magick.gif'), gif);
  await report('semi-magick GIF default', gif, [[8, 16], [40, 8], [48, 24], [33, 17], [63, 31]]);
  const images2 = readMirror(psdOut, 'semi-magick width32');
  const gif32 = writeGif(images2, 'semi-magick width32', 32);
  await writeFile(here('./semi-magick-w32.gif'), gif32);
  await report('semi-magick GIF width32', gif32, [[4, 8], [20, 4], [24, 12]]);
} catch (e) { log('semi-magick mirror FAILED:', e.message); }
log('DONE2');
