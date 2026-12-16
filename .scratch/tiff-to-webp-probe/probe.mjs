import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Mirror of src/tools/image/image-codecs.ts for tiff->webp:
// identify(): TIFF branch only when IFD0 photometric (tag 262) === 2 (RGB); DNGVersion (50706) -> dng.
// surveyTiff(): walks IFD chain (max 1000 pages), last-seen photometric wins, maxBitsPerSample over tag 258.
// variantError(): survey photometric !== 2 (when present) OR maxBitsPerSample > 8 -> 'tiffVariant'.
// readImages(tiff): format Tiff, frameCount 1 (only gif/webp inputs are animated), ping -> validateFrames
//   (from==='tiff' && depth>8 -> throw 'tiffVariant'; dims caps) -> read -> per image autoOrient(),
//   icc? transformColorSpace(srgbProfile) : colorSpace!==sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single image: resizeConversion fit-inside Lanczos (blank=no-op), encode -> prepareOutput(webp):
//   image.quality = quality ?? 100; setDefine(WebP,'lossless', quality===undefined); setDefine(WebP,'method',3).
//   NO alpha removal for webp.
// Worker (image-worker.ts): !identify || from!==expected -> throw variantError ?? 'invalid';
//   pageCount = countTiffPages(bytes) for tiff replies -> process-image note "Exported page 1 of N ...".
// Equivalence limits: Node uses repo x86 magick.wasm bytes; sharp only creates fixtures and decodes/measures.
// Browser worker uses same WASM code path but byte-equality in browser is a test assertion, not proven here.

const DIR = (n) => fileURLToPath(new URL(`./${n}`, import.meta.url));
const W = 64, H = 32;
const bands = [[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];
const rawRGBA = Buffer.alloc(W*H*4);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) rawRGBA.set(bands[Math.floor(x/16)], (y*W+x)*4);
const rawRGB = Buffer.alloc(W*H*3);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) rawRGB.set(bands[Math.floor(x/16)].slice(0,3), (y*W+x)*3);
const rawPage2 = Buffer.alloc(W*H*4);
for (let i=0;i<W*H;i++) rawPage2.set([12,200,90,255], i*4);

// --- mirrors of identify() TIFF branch + surveyTiff() + variantError() TIFF part ---
function surveyTiff(bytes) {
  if (bytes.length < 10) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (!littleEndian && view.getUint32(0) !== 0x4d4d002a) return undefined;
  const readShort = (o) => view.getUint16(o, littleEndian);
  const readLong = (o) => view.getUint32(o, littleEndian);
  let next = readLong(4), pages = 0, photometric, maxBitsPerSample = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 1000) {
    const count = readShort(next);
    const entriesEnd = next + 2 + count * 12;
    if (entriesEnd + 4 > bytes.length) return undefined;
    pages += 1;
    for (let entry = next + 2; entry < entriesEnd; entry += 12) {
      const tag = readShort(entry);
      if (tag !== 258 && tag !== 262) continue;
      const type = readShort(entry + 2);
      const total = readLong(entry + 4);
      if (total < 1 || total > 8) continue;
      let values = [];
      if (type === 3 && total <= 2) values = [readShort(entry+8), readShort(entry+10)].slice(0, total);
      else if (type === 4 && total === 1) values = [readLong(entry+8)];
      else if (type === 3) { const at = readLong(entry+8); if (at + total*2 > bytes.length) continue; for (let i=0;i<total;i++) values.push(readShort(at+i*2)); }
      else continue;
      if (tag === 262) photometric = values[0];
      else maxBitsPerSample = Math.max(maxBitsPerSample, ...values);
    }
    next = readLong(entriesEnd);
    if (next === 0) break;
  }
  return pages > 0 ? { pages, photometric, maxBitsPerSample } : undefined;
}
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o,s) => Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (ascii(0,4) === 'RIFF' && ascii(8,4) === 'WEBP') return 'webp';
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    if (ascii(8,4) === 'CR\x02\x00') return 'cr2';
    const ifd = view.getUint32(4, littleEndian);
    if (ifd > bytes.length - 2) return undefined;
    const count = view.getUint16(ifd, littleEndian);
    if (ifd + 2 + count*12 > bytes.length) return undefined;
    let tiffRgb = false;
    for (let i = ifd+2; i < ifd+2+count*12; i += 12) {
      const tag = view.getUint16(i, littleEndian);
      if (tag === 50706) return 'dng';
      if (tag === 262) tiffRgb = view.getUint16(i+8, littleEndian) === 2;
    }
    return tiffRgb ? 'tiff' : undefined;
  }
  return undefined;
}
const variantMirror = (bytes) => {
  const t = surveyTiff(bytes);
  return t && ((t.photometric !== undefined && t.photometric !== 2) || t.maxBitsPerSample > 8) ? 'tiffVariant' : undefined;
};

// --- create source TIFFs with sharp (lossless deflate keeps alpha; default jpeg-comp TIFF would drop it) ---
const bandsTiff = await sharp(rawRGBA, { raw: { width: W, height: H, channels: 4 } }).tiff({ compression: 'deflate' }).toBuffer();
const opaqueTiff = await sharp(rawRGB, { raw: { width: W, height: H, channels: 3 } }).tiff({ compression: 'deflate' }).toBuffer();
const page2Tiff = await sharp(rawPage2, { raw: { width: W, height: H, channels: 4 } }).tiff({ compression: 'deflate' }).toBuffer();
await writeFile(DIR('bands.tiff'), bandsTiff);
await writeFile(DIR('opaque.tiff'), opaqueTiff);
console.log('created bands.tiff', bandsTiff.length, 'opaque.tiff', opaqueTiff.length);

async function pxAt(buf, x, y) {
  const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y*r.info.width + x) * r.info.channels;
  return [...r.data.subarray(o, o+4)];
}
async function deviation(label, aBuf, bBuf) {
  const a = await sharp(aBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(bBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let max = 0, maxAlpha = 0, mismatched = 0, n = 0;
  const perCh = [0,0,0,0];
  for (let i=0;i<a.data.length;i++) { const d = Math.abs(a.data[i]-b.data[i]); if (d>max) max=d; const ch=i%4; if (d>perCh[ch]) perCh[ch]=d; if (ch===3 && d>maxAlpha) maxAlpha=d; }
  for (let i=0;i<a.data.length;i+=4) if (a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]||a.data[i+3]!==b.data[i+3]) mismatched++;
  console.log(label, 'maxAbsDiff', max, 'perChannel', perCh, 'maxAlphaDiff', maxAlpha, 'mismatchedPixels', mismatched, 'of', a.info.width*a.info.height, 'dimsEq', a.info.width===b.info.width && a.info.height===b.info.height);
  return { max, maxAlpha, mismatched, perCh };
}
const interior = [[8,16],[24,16],[40,16],[56,16]];
async function samples(label, buf, points = interior) {
  const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'dims', `${r.info.width}x${r.info.height}`, 'channels', r.info.channels);
  for (const [x,y] of points) { const o=(y*r.info.width+x)*r.info.channels; console.log(' ', label, `pixel ${x},${y}`, [...r.data.subarray(o,o+4)]); }
  return r;
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);

// --- genuine variant TIFFs via Magick write (gray photometric 1, CMYK 5, 16-bit depth) ---
function magickWriteVariants() {
  const readOne = (bytes) => { const s = new MagickReadSettings({ format: MagickFormat.Tiff }); const c = MagickImageCollection.create(); c.read(new Uint8Array(bytes), s); return c[0]; };
  const writeOne = (image) => { let out; image.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); }); return Buffer.from(out); };
  const gray = (() => { const im = readOne(bandsTiff); im.colorSpace = ColorSpace.Gray; return writeOne(im); })();
  const cmyk = (() => { const im = readOne(bandsTiff); im.colorSpace = ColorSpace.CMYK; return writeOne(im); })();
  const sixteen = (() => { const im = readOne(bandsTiff); im.depth = 16; return writeOne(im); })();
  // multi-page: page1 = bands, page2 = solid [12,200,90,255]; Zip compression to keep fixture small
  const coll = MagickImageCollection.create();
  for (const b of [bandsTiff, page2Tiff]) { const im = readOne(b); im.settings.compression = CompressionMethod.Zip; coll.push(im); }
  let multi; coll.write(MagickFormat.Tiff, (b) => { multi = Uint8Array.from(b); });
  return { gray, cmyk, sixteen, multi: Buffer.from(multi) };
}
const { gray, cmyk, sixteen, multi } = magickWriteVariants();
await writeFile(DIR('gray.tiff'), gray);
await writeFile(DIR('cmyk.tiff'), cmyk);
await writeFile(DIR('sixteen-bit.tiff'), sixteen);
await writeFile(DIR('multipage.tiff'), multi);
console.log('created gray.tiff', gray.length, 'cmyk.tiff', cmyk.length, 'sixteen-bit.tiff', sixteen.length, 'multipage.tiff', multi.length);

for (const [label, buf] of [['bands', bandsTiff], ['opaque', opaqueTiff], ['gray', gray], ['cmyk', cmyk], ['sixteen-bit', sixteen], ['multipage', multi]]) {
  console.log(label, 'identifyMirror=', identifyMirror(new Uint8Array(buf)), 'survey=', JSON.stringify(surveyTiff(new Uint8Array(buf))), 'variantError=', variantMirror(new Uint8Array(buf)));
  try { console.log(label, 'sharp meta', JSON.stringify(await sharp(buf).metadata().then(m => ({ format: m.format, width: m.width, height: m.height, pages: m.pages, space: m.space, channels: m.channels, depth: m.depth, bitsPerSample: m.bitsPerSample, hasAlpha: m.hasAlpha })))); } catch (e) { console.log(label, 'sharp meta ERROR', e.message); }
}
await samples('bands-decoded(sharp)', bandsTiff);
await samples('multipage-decoded(sharp, default page)', multi);
console.log('page2 solid pixel (8,16) of page2-only tiff', await pxAt(page2Tiff, 8, 16));

// --- mirror decode+encode for accepted TIFFs ---
function magickConvert(bytes, { width, quality } = {}, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tiff, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(`${label} ping len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)} hasAlpha=${images[0].hasAlpha}`);
  if (images[0].depth > 8) { console.log(`${label} validateFrames would throw tiffVariant (depth>8)`); images.dispose(); return null; }
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) { const p = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0)); image.transformColorSpace(new ColorProfile(p)); }
    else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(` ${label} decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)}`);
  }
  const image = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` ${label} resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  image.quality = quality ?? 100;
  image.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
  image.settings.setDefine(MagickFormat.WebP, 'method', 3);
  console.log(` ${label} prepareOutput webp quality-field=${quality} -> image.quality=${image.quality} lossless=${quality===undefined} method=3`);
  let out; image.write(MagickFormat.WebP, (b) => { if (identifyMirror(b) !== 'webp') throw new Error('encode'); out = Uint8Array.from(b); });
  images.dispose();
  return Buffer.from(out);
}
async function riffInfo(buf, label) {
  console.log(label, 'bytes', buf.length, 'riff', buf.subarray(0,4).toString('ascii'), buf.subarray(8,12).toString('ascii'), 'firstChunk@12', buf.subarray(12,16).toString('ascii'));
  console.log(label, 'meta', JSON.stringify(await sharp(buf).metadata().then(m => ({ format: m.format, width: m.width, height: m.height, hasAlpha: m.hasAlpha, space: m.space, channels: m.channels }))));
}

{ const out = magickConvert(new Uint8Array(bandsTiff), {}, 'bands-blank'); await writeFile(DIR('bands-magick.webp'), out); await riffInfo(out, 'MAGICK WEBP bands blank'); await samples('magick-bands-blank', out, [...interior, [15,16],[16,16],[48,16],[0,0],[63,31]]); await deviation('blank lossless vs bands.tiff', bandsTiff, out); }
{ const out = magickConvert(new Uint8Array(bandsTiff), { width: 32 }, 'bands-w32'); await writeFile(DIR('bands-magick-w32.webp'), out); await riffInfo(out, 'MAGICK WEBP bands w32 blank'); await samples('magick-bands-w32', out, [[4,8],[12,8],[20,8],[28,8]]); }
for (const q of [75, 100]) {
  const out = magickConvert(new Uint8Array(bandsTiff), { quality: q }, `bands-q${q}`);
  await writeFile(DIR(`bands-magick-q${q}.webp`), out);
  await riffInfo(out, `MAGICK WEBP bands q${q}`);
  await samples(`magick-bands-q${q}`, out, [...interior, [15,16],[48,16]]);
  await deviation(`lossy q${q} vs bands.tiff`, bandsTiff, out);
}
{ const out = magickConvert(new Uint8Array(opaqueTiff), {}, 'opaque-blank'); await writeFile(DIR('opaque-magick.webp'), out); await riffInfo(out, 'MAGICK WEBP opaque blank'); await samples('magick-opaque-blank', out); await deviation('opaque blank vs opaque.tiff', opaqueTiff, out); }
{ const out = magickConvert(new Uint8Array(multi), {}, 'multipage-blank'); await writeFile(DIR('multipage-magick.webp'), out); await riffInfo(out, 'MAGICK WEBP multipage blank'); await samples('magick-multipage-blank', out); await deviation('multipage blank vs bands.tiff(page1)', bandsTiff, out); console.log('multipage webp equals bands webp bytes?', out.equals(await readFile(DIR('bands-magick.webp')))); }
{ const out = magickConvert(new Uint8Array(sixteen), {}, 'sixteen-bit-blank'); console.log('sixteen-bit convert result', out === null ? 'null (tiffVariant at validate)' : `bytes ${out.length}`); }
console.log('done');
