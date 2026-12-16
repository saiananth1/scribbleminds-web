import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// TGA fixtures: copied starting bytes from tests/fixtures/examples/tga-to-png/ (verified identical
// by sha256 before this probe ran). Same logical 8x6 picture: R=20+30x, G=30+40y, B=10+15x+20y,
// x=0 left, y=0 top. bottom24: type2 24bit desc 0x00 bottom-first. top32: type2 32bit desc 0x28
// top-first, alpha by column [0,32,64,96,128,160,192,255]. rle: type10 24bit 8x4 + 26B footer.
const fixDir = fileURLToPath(new URL('../../tests/fixtures/examples/tga-to-webp/', import.meta.url));
const scrDir = fileURLToPath(new URL('./', import.meta.url));
const bottom24 = await readFile(fixDir + 'bottom-origin-24.tga');
const top32 = await readFile(fixDir + 'top-origin-32.tga');
const rleFooter = await readFile(fixDir + 'rle-footer.tga');
console.log('fixtures:', bottom24.length, top32.length, rleFooter.length);
console.log('bottom hdr', [bottom24[1], bottom24[2], bottom24[16], bottom24[17]], bottom24.readUInt16LE(12), bottom24.readUInt16LE(14));
console.log('top hdr', [top32[1], top32[2], top32[16], top32[17]], [...top32.subarray(18, 22)]);
console.log('rle hdr type', rleFooter[2], 'footer', rleFooter.subarray(rleFooter.length - 18, rleFooter.length - 1).toString('ascii'));

// --- Mirror identifyTga/isTgaLike (image-codecs.ts) ---
const tgaImageTypes = new Set([0, 1, 2, 3, 9, 10, 11, 32, 33]);
const tgaPixelDepths = new Set([8, 15, 16, 24, 32]);
function isTgaLike(bytes, view) {
  if (bytes.length < 18) return false;
  if (bytes.length >= 30) {
    const f = String.fromCharCode(...bytes.subarray(bytes.length - 18, bytes.length - 1));
    if (f === 'TRUEVISION-XFILE.') return true;
  }
  if (bytes[1] !== 0 && bytes[1] !== 1) return false;
  if (!tgaImageTypes.has(bytes[2])) return false;
  if (!tgaPixelDepths.has(bytes[16])) return false;
  const w = view.getUint16(12, true), h = view.getUint16(14, true);
  return w > 0 && h > 0 && w <= 8192 && h <= 8192;
}
function identifyTga(bytes, view) {
  if (bytes.length < 30) return;
  const f = String.fromCharCode(...bytes.subarray(bytes.length - 18, bytes.length - 1));
  if (f === 'TRUEVISION-XFILE.') return 'tga';
  if (bytes[1] !== 0 || bytes[2] !== 2) return;
  const bits = bytes[16];
  if (bits !== 24 && bits !== 32) return;
  const w = view.getUint16(12, true), h = view.getUint16(14, true);
  if (!w || !h || w > 4096 || h > 4096) return;
  const px = 18 + bytes[0] + w * h * (bits / 8);
  if (bytes.length === px || bytes.length === px + 26) return 'tga';
}
const idOf = (b) => identifyTga(b, new DataView(b.buffer, b.byteOffset, b.byteLength));
const variantOf = (b) => isTgaLike(b, new DataView(b.buffer, b.byteOffset, b.byteLength)) ? 'tgaVariant' : 'invalid';

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK', wasm.length);
const MAXD = 4096, MAXP = 12_500_000;
function checkDims(w, h) { if (w < 1 || h < 1 || w > MAXD || h > MAXD || w * h > MAXP) throw new Error('dimensions'); }

function chunks(buf) {
  const out = [];
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return ['NOT-WEBP'];
  let o = 12;
  while (o + 8 <= buf.length) {
    const tag = buf.toString('ascii', o, o + 4);
    const size = buf.readUInt32LE(o + 4);
    out.push(`${tag}(${size})`);
    o += 8 + size + (size % 2);
  }
  return out;
}

// Mirror readImages + convert(webp): prepareOutput: quality=typed??100; lossless define = (typed===undefined); method 3
function magickToWebp(bytes, { quality, fitWidth } = {}) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(bytes, settings);
    checkDims(images[0].width, images[0].height);
    console.log(` ping ${images[0].width}x${images[0].height} depth=${images[0].depth} hasAlpha=${images[0].hasAlpha} orient=${images[0].orientation} cs=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)}`);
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
      console.log(` resize fit ${fitWidth} -> ${tw}x${th}`);
    }
    image.quality = quality ?? 100;
    image.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
    image.settings.setDefine(MagickFormat.WebP, 'method', 3);
    let out; image.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
    return out;
  } finally { images.dispose(); }
}

const rgb = (x, y) => [20 + 30 * x, 30 + 40 * y, 10 + 15 * x + 20 * y];
const ALPHAS = [0, 32, 64, 96, 128, 160, 192, 255];
const logical24 = (x, y) => [...rgb(x, y), 255];
const logical32 = (x, y) => [...rgb(x, y), ALPHAS[x]];
const rleRgb = [
  [[200,30,30],[200,30,30],[200,30,30],[30,200,30],[30,200,30],[30,30,200],[30,30,200],[30,30,200]],
  [[10,20,30],[40,50,60],[70,80,90],[100,110,120],[130,140,150],[160,170,180],[190,200,210],[220,230,240]],
  Array(8).fill([15,225,60]),
  [[250,128,0],[1,2,3],[4,5,6],[7,8,9],[111,112,113],[111,112,113],[111,112,113],[111,112,113]],
];
const logicalRle = (x, y) => [...rleRgb[y][x], 255];

async function inspect(label, bytes, opts, logical, w, h) {
  console.log(`\n[${label}] identify=${idOf(bytes) ?? variantOf(bytes)} opts=${JSON.stringify(opts)}`);
  let out;
  try { out = magickToWebp(new Uint8Array(bytes), opts); } catch (e) { console.log(' threw:', e.message); return null; }
  const meta = await sharp(out).metadata();
  console.log(` [${label}] WEBP bytes=${out.length} chunks=${chunks(out).join(' ')} meta=${JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, channels: meta.channels, hasAlpha: meta.hasAlpha })}`);
  const r = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * r.info.width + x) * r.info.channels; return [...r.data.subarray(o, o + 4)]; };
  let maxDiff = 0, maxAlphaDiff = 0, mismatches = 0; const worst = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const got = px(x, y), want = logical(x, y);
    const d = Math.max(...got.map((v, i) => Math.abs(v - want[i])));
    const da = Math.abs(got[3] - want[3]);
    if (d > maxDiff) maxDiff = d;
    if (da > maxAlphaDiff) maxAlphaDiff = da;
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      mismatches++;
      if (worst.length < 5) worst.push(`(${x},${y}) got ${got} want ${want}`);
    }
  }
  console.log(` [${label}] compare ${w*h}px mismatches=${mismatches} maxChannelDiff=${maxDiff} maxAlphaDiff=${maxAlphaDiff} ${worst.join('; ')}`);
  for (const [x, y] of [[0,0],[7,0],[4,2],[0,h-1],[7,h-1],[3,3]].filter(([x,y]) => x < w && y < h))
    console.log(`  (${x},${y})=${px(x,y)} want=${logical(x,y)}`);
  return out;
}

const bBlank = await inspect('bottom24 blank(lossless)', bottom24, {}, logical24, 8, 6);
if (bBlank) await writeFile(scrDir + 'bottom24-blank.webp', bBlank);
const tBlank = await inspect('top32 blank(lossless)', top32, {}, logical32, 8, 6);
if (tBlank) await writeFile(scrDir + 'top32-blank.webp', tBlank);
const rBlank = await inspect('rle-footer blank(lossless)', rleFooter, {}, logicalRle, 8, 4);
if (rBlank) await writeFile(scrDir + 'rle-blank.webp', rBlank);

const t75 = await inspect('top32 typed q75', top32, { quality: 75 }, logical32, 8, 6);
if (t75) await writeFile(scrDir + 'top32-q75.webp', t75);
const b75 = await inspect('bottom24 typed q75', bottom24, { quality: 75 }, logical24, 8, 6);
if (b75) await writeFile(scrDir + 'bottom24-q75.webp', b75);
const t100 = await inspect('top32 typed q100', top32, { quality: 100 }, logical32, 8, 6);
if (t100) await writeFile(scrDir + 'top32-q100.webp', t100);

const fitted = await inspect('bottom24 blank width-fit4', bottom24, { fitWidth: 4 },
  // resized gradient: only dims/bytes claimed; compare fn still reports (informational)
  (x, y) => logical24(Math.min(7, x * 2), Math.min(5, y * 2)), 4, 3);
if (fitted) await writeFile(scrDir + 'bottom24-fit4.webp', fitted);

console.log('\n--- refusals (identify mirror) ---');
const rleNoFooter = rleFooter.subarray(0, rleFooter.length - 26);
await writeFile(scrDir + 'rle-no-footer.tga', rleNoFooter);
for (const [label, buf] of [
  ['rle-no-footer', rleNoFooter],
  ['garbage text', Buffer.from('not a tga at all, plain text')],
  ['truncated bottom24 -3', bottom24.subarray(0, bottom24.length - 3)],
  ['bottom24 +1 junk', Buffer.concat([bottom24, Buffer.from([0])])],
]) console.log(` ${label}: identify=${idOf(buf) ?? 'undefined'} -> ${idOf(buf) ? 'would decode' : 'kind=' + variantOf(buf)} bytes=${buf.length}`);

console.log('\n--- supplementary corners (informational, not landing claims unless exact) ---');
const W = 8, H = 6;
function header({ type = 2, depth = 24, w = W, h = H, descriptor = 0 }) {
  const b = Buffer.alloc(18); b[2] = type; b.writeUInt16LE(w, 12); b.writeUInt16LE(h, 14); b[16] = depth; b[17] = descriptor; return b;
}
function corner24(descriptor, topFirst, rightFirst) {
  const ys = [...Array(H).keys()]; if (!topFirst) ys.reverse();
  const xs = [...Array(W).keys()]; if (rightFirst) xs.reverse();
  const parts = [header({ descriptor })];
  for (const y of ys) for (const x of xs) { const [r, g, b] = rgb(x, y); parts.push(Buffer.from([b, g, r])); }
  return Buffer.concat(parts);
}
await inspect('SUPP bottom-right 24 desc0x10 blank', corner24(0x10, false, true), {}, logical24, 8, 6);
await inspect('SUPP top-right 24 desc0x30 blank', corner24(0x30, true, true), {}, logical24, 8, 6);
// 32-bit declaring 0 alpha bits
function top32desc(d) {
  const parts = [header({ depth: 32, descriptor: d })];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [r,g,b] = rgb(x,y); parts.push(Buffer.from([b,g,r,ALPHAS[x]])); }
  return Buffer.concat(parts);
}
await inspect('SUPP top32 desc0x20 (0 alpha bits) blank', top32desc(0x20), {}, logical32, 8, 6);

console.log('\n--- dimension cap (footer 4097x2 ping+check) ---');
{
  const FOOTER = Buffer.concat([Buffer.alloc(8), Buffer.from('TRUEVISION-XFILE.', 'ascii'), Buffer.from([0])]);
  const wide = Buffer.concat([header({ depth: 24, w: 4097, h: 2 }), Buffer.alloc(4097 * 2 * 3, 128), FOOTER]);
  console.log(' identify=', idOf(wide), 'bytes=', wide.length);
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(wide), settings);
    console.log(` ping ${images[0].width}x${images[0].height}`);
    try { checkDims(images[0].width, images[0].height); console.log(' checkDims PASSED unexpected'); }
    catch (e) { console.log(' checkDims threw', e.message, '-> dimensions'); }
  } catch (e) { console.log(' ping threw:', e.message); } finally { images.dispose(); }
}
console.log('\ndone');
