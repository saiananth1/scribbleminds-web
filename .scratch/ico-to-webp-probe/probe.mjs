import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Mirror of src/tools/image/image-codecs.ts for ico->webp:
// identify: reserved uint16LE@0 ===0, type uint16LE@2 ===1, count uint16LE@4 >0 (and len>=12) => 'ico'
// largestIcoEntry: count at 4; if count<1 or 6+count*16>len return 0; for each entry area=(byteW||256)*(byteH||256),
//   keep index only when area>bestArea (strict >, so first entry wins a tie); else 0.
// readImages: format Ico, frameCount 1 (ico is not animated), frameIndex=largestIcoEntry(bytes); ping+validate, read;
//   per image autoOrient(); icc? transformColorSpace(srgbProfile) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert single image: resizeConversion (fit-inside Lanczos, blank=no-op), encode -> prepareOutput(webp):
//   image.quality = quality ?? 100; setDefine(WebP,'lossless', quality===undefined); setDefine(WebP,'method',3);
//   NO alpha removal for webp (only jpg removes alpha).
// Equivalence limits: Node uses repo x86 magick.wasm bytes; sharp only creates PNG entries and decodes/measures outputs.
// Browser worker uses same WASM code path but byte-equality in browser is a test assertion, not proven here.
// BMP/DIB ICO entries are NOT probed here: fixtures use PNG entries only.

function largestIcoEntry(bytes) {
  if (bytes.length < 8) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  if (count < 1 || 6 + count * 16 > bytes.length) return 0;
  let best = 0; let bestArea = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    const area = (bytes[offset] || 256) * (bytes[offset + 1] || 256);
    if (area > bestArea) { bestArea = area; best = index; }
  }
  return best;
}
function identifyIco(bytes) {
  if (bytes.length < 12) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return (view.getUint16(0, true) === 0 && view.getUint16(2, true) === 1 && view.getUint16(4, true) > 0) ? 'ico' : undefined;
}
function buildIco(entries) {
  // entries: [{width, height, png}]
  const headerLen = 6 + entries.length * 16;
  const total = headerLen + entries.reduce((s, e) => s + e.png.length, 0);
  const buf = Buffer.alloc(total);
  buf.writeUInt16LE(0, 0); buf.writeUInt16LE(1, 2); buf.writeUInt16LE(entries.length, 4);
  let dataOffset = headerLen;
  entries.forEach((e, i) => {
    const o = 6 + i * 16;
    buf[o] = e.width >= 256 ? 0 : e.width;
    buf[o + 1] = e.height >= 256 ? 0 : e.height;
    buf[o + 2] = 0; // colour count
    buf[o + 3] = 0; // reserved
    buf.writeUInt16LE(1, o + 4); // planes
    buf.writeUInt16LE(32, o + 6); // bit count
    buf.writeUInt32LE(e.png.length, o + 8);
    buf.writeUInt32LE(dataOffset, o + 12);
    e.png.copy(buf, dataOffset);
    dataOffset += e.png.length;
  });
  return buf;
}
function parseIco(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  const out = [];
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16;
    out.push({ index: i, byteW: bytes[o], byteH: bytes[o + 1], planes: view.getUint16(o + 4, true), bitCount: view.getUint16(o + 6, true), size: view.getUint32(o + 8, true), offset: view.getUint32(o + 12, true), area: (bytes[o] || 256) * (bytes[o + 1] || 256) });
  }
  return { reserved: view.getUint16(0, true), type: view.getUint16(2, true), count, entries: out };
}

// --- entries via sharp ---
const LW = 64, LH = 32;
const bands = [[200,30,160,255],[30,150,220,255],[240,180,30,128],[0,0,0,0]];
const rawLarge = Buffer.alloc(LW * LH * 4);
for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) rawLarge.set(bands[Math.floor(x / 16)], (y * LW + x) * 4);
const largePng = await sharp(rawLarge, { raw: { width: LW, height: LH, channels: 4 } }).png().toBuffer();

const SW = 16, SH = 16;
const smallColour = [20, 180, 170, 255];
const rawSmall = Buffer.alloc(SW * SH * 4);
for (let i = 0; i < SW * SH; i++) rawSmall.set(smallColour, i * 4);
const smallPng = await sharp(rawSmall, { raw: { width: SW, height: SH, channels: 4 } }).png().toBuffer();

console.log('large PNG entry', LW + 'x' + LH, largePng.length, 'bytes, sig', largePng.subarray(0, 8).toString('hex'));
console.log('small PNG entry', SW + 'x' + SH, smallPng.length, 'bytes, sig', smallPng.subarray(0, 8).toString('hex'));

// main fixture: small first, large second
const ico = buildIco([{ width: SW, height: SH, png: smallPng }, { width: LW, height: LH, png: largePng }]);
console.log('ICO fixture bytes', ico.length);
console.log('ICONDIR parse', JSON.stringify(parseIco(ico)));
console.log('identify mirror', identifyIco(ico), 'largestIcoEntry mirror', largestIcoEntry(ico));
for (const e of parseIco(ico).entries) {
  const payload = ico.subarray(e.offset, e.offset + e.size);
  console.log(` entry ${e.index} payload PNG sig ok=${payload.subarray(0,4).equals(Buffer.from([0x89,0x50,0x4e,0x47]))} payloadLen=${payload.length} entrySize=${e.size}`);
}
const reversed = buildIco([{ width: LW, height: LH, png: largePng }, { width: SW, height: SH, png: smallPng }]);
console.log('reversed ICO bytes', reversed.length, 'parse', JSON.stringify(parseIco(reversed)), 'largest', largestIcoEntry(reversed));
const single = buildIco([{ width: LW, height: LH, png: largePng }]);
console.log('single-entry ICO bytes', single.length, 'parse', JSON.stringify(parseIco(single)), 'largest', largestIcoEntry(single));

// Tie probe: two 32x32 entries, different solids. Strict > in code => index 0.
async function solidPng(w, h, rgba) {
  const raw = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) raw.set(rgba, i * 4);
  return sharp(raw, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
const tieA = await solidPng(32, 32, [120, 60, 180, 255]);
const tieB = await solidPng(32, 32, [160, 220, 40, 255]);
const tieIco = buildIco([{ width: 32, height: 32, png: tieA }, { width: 32, height: 32, png: tieB }]);
console.log('tie ICO bytes', tieIco.length, 'parse', JSON.stringify(parseIco(tieIco)), 'largest (expect 0)', largestIcoEntry(tieIco));

function px(buf, info, x, y) { const o = (y * info.width + x) * info.channels; return [...buf.subarray(o, o + 4)]; }
async function samples(label, buffer, points) {
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x, y] of points) console.log(' ', label, `pixel ${x},${y}`, px(r.data, r.info, x, y));
  return r;
}
async function deviation(label, aBuf, bBuf, aIsRawInfo) {
  const a = aIsRawInfo ? aBuf : await sharp(aBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(bBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let max = 0, sum = 0, n = 0; const perCh = [0,0,0,0];
  const aData = a.data ?? a; const aInfo = a.info ?? aIsRawInfo;
  for (let i = 0; i < b.data.length; i++) { const d = Math.abs(aData[i] - b.data[i]); if (d > max) max = d; sum += d; n++; if (d > perCh[i % 4]) perCh[i % 4] = d; }
  console.log(label, 'vs large-entry raw maxAbsDiff', max, 'perChannel RGBA', perCh, 'meanAbs', (sum / n).toFixed(4), 'dimsEq', aInfo.width === b.info.width && aInfo.height === b.info.height);
  return { max, perCh };
}

const interior = [[8,16],[24,16],[40,16],[56,16],[8,4],[24,28],[40,4],[56,28]];
const edges = [[15,16],[16,16],[31,16],[32,16],[47,16],[48,16],[0,0],[63,31]];
await samples('large PNG entry (sharp)', largePng, [...interior, ...edges]);
await samples('small PNG entry (sharp)', smallPng, [[8,8],[0,0],[15,15]]);

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);

function magickConvert({ bytes, width, quality } = {}) {
  const idx = largestIcoEntry(bytes);
  const settings = new MagickReadSettings({ format: MagickFormat.Ico, frameCount: 1, frameIndex: idx });
  const images = MagickImageCollection.create();
  images.ping(new Uint8Array(bytes), settings);
  console.log(` ping frameIndex=${idx} len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)} hasAlpha=${images[0].hasAlpha}`);
  images.read(new Uint8Array(bytes), settings);
  console.log(` read len=${images.length} ${images[0].width}x${images[0].height}`);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(` decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)}`);
  }
  const image = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  image.quality = quality ?? 100;
  image.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
  image.settings.setDefine(MagickFormat.WebP, 'method', 3);
  console.log(` prepareOutput webp quality-field=${quality} -> image.quality=${image.quality} lossless=${quality===undefined} method=3`);
  let out; image.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  images.dispose();
  return Buffer.from(out);
}
async function riffInfo(buf, label) {
  console.log(label, 'bytes', buf.length, 'riff', buf.subarray(0, 4).toString('ascii'), buf.subarray(8, 12).toString('ascii'), 'firstChunk@12', buf.subarray(12, 16).toString('ascii'), 'headerHex0-32', [...buf.subarray(0, 32)].map(b => b.toString(16).padStart(2, '0')).join(' '));
  console.log(label, 'meta', JSON.stringify(await sharp(buf).metadata()));
}
const largeRawInfo = { width: LW, height: LH };

const out1 = magickConvert({ bytes: ico });
await writeFile(fileURLToPath(new URL('./icon-magick.webp', import.meta.url)), out1);
await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/ico-to-webp/icon.ico', import.meta.url)), ico);
await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/ico-to-webp/icon.webp', import.meta.url)), out1);
await riffInfo(out1, 'MAGICK WEBP blank-quality');
await samples('magick-WebP-blank', out1, [...interior, ...edges]);
await deviation('blank-quality lossless WebP', { data: rawLarge, info: largeRawInfo }, out1, true);

const outRev = magickConvert({ bytes: reversed });
await writeFile(fileURLToPath(new URL('./icon-reversed-magick.webp', import.meta.url)), outRev);
await riffInfo(outRev, 'MAGICK WEBP reversed-entry-order blank');
await samples('magick-WebP-reversed', outRev, [...interior, ...edges]);
console.log('reversed output equals main output?', outRev.equals(out1), 'revBytes', outRev.length, 'mainBytes', out1.length);

const outSingle = magickConvert({ bytes: single });
await writeFile(fileURLToPath(new URL('./icon-single-magick.webp', import.meta.url)), outSingle);
await riffInfo(outSingle, 'MAGICK WEBP single-entry blank');
await samples('magick-WebP-single', outSingle, [...interior, ...edges]);
console.log('single output equals main output?', outSingle.equals(out1));

const outTie = magickConvert({ bytes: tieIco });
await writeFile(fileURLToPath(new URL('./icon-tie-magick.webp', import.meta.url)), outTie);
await riffInfo(outTie, 'MAGICK WEBP tie blank');
await samples('magick-WebP-tie', outTie, [[16,16],[0,0],[31,31]]);

const outW32 = magickConvert({ bytes: ico, width: 32 });
await writeFile(fileURLToPath(new URL('./icon-magick-w32.webp', import.meta.url)), outW32);
await riffInfo(outW32, 'MAGICK WEBP width32 blank');
await samples('magick-WebP-w32', outW32, [[4,8],[12,8],[20,8],[28,8],[4,4],[20,12],[28,12]]);

for (const q of [75]) {
  const out = magickConvert({ bytes: ico, quality: q });
  await writeFile(fileURLToPath(new URL(`./icon-magick-q${q}.webp`, import.meta.url)), out);
  await riffInfo(out, `MAGICK WEBP quality=${q}`);
  await samples(`magick-WebP-q${q}`, out, [...interior, ...edges]);
  await deviation(`lossy q${q} WebP`, { data: rawLarge, info: largeRawInfo }, out, true);
}
console.log('done');
