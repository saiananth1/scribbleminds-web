import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod, ResourceLimits } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for tga->tiff:
// identify(): identifyTga(bytes):
//   - if length>=30 and footer subarray(len-18,len-1)==='TRUEVISION-XFILE.' -> 'tga' (any header)
//   - else header path: byte1(colorMapType)===0 && byte2(type)===2 && byte16(depth) in {24,32}
//     && width/height LE16 at 12/14 in 1..4096 && length === 18+byte0(idLen)+w*h*(depth/8)
//     (or +26). Descriptor (byte17, origin/alpha bits) is NOT checked by identify.
// variantError(): isTgaLike (footer, or byte1 in {0,1}, byte2 in {0,1,2,3,9,10,11,32,33},
//   byte16 in {8,15,16,24,32}, dims 1..8192) -> 'tgaVariant' when identify() fails.
// readImages(from=tga): format=Tga, frameCount=1, ping -> validateFrames (4096/side, 12.5MP)
//   -> read -> validate; per image autoOrient(); icc? transformColorSpace(srgb) :
//   colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single: resizeConversion fit-inside Lanczos (blank=no-op; settings if not 1..4096 int);
// encode -> prepareOutput(tiff): settings.compression = CompressionMethod.Zip ONLY.
// Equivalence limits: Node init with repo x86 magick.wasm + worker ResourceLimits, same build the
//   worker loads. Sharp decodes/measures TIFF (and probe PNG mirror reads) only. Browser Worker
//   byte equality is NOT proven by this probe alone; live spec asserts Chromium-only byte lengths
//   and, for every project, TIFF header/tags, format, dimensions and exact pixels.

// ---------- hand-built TGA builders (logical RGB(A) -> stored BGR(A), storage order by descriptor) ----------
function buildTga({ width, height, depth, type = 2, colorMapType = 0, descriptor = 0, id = '', pixel }) {
  const idBytes = Buffer.from(id, 'ascii');
  const bytesPerPixel = depth / 8;
  const header = Buffer.alloc(18);
  header[0] = idBytes.length;
  header[1] = colorMapType;
  header[2] = type;
  header.writeUInt16LE(width, 12);
  header.writeUInt16LE(height, 14);
  header[16] = depth;
  header[17] = descriptor;
  const topOrigin = (descriptor & 0x20) !== 0; // bit5: 1 = upper-left origin, 0 = lower-left
  const rightOrigin = (descriptor & 0x10) !== 0; // bit4: 1 = right origin
  const data = Buffer.alloc(width * height * bytesPerPixel);
  let o = 0;
  for (let sy = 0; sy < height; sy++) {
    const y = topOrigin ? sy : height - 1 - sy;
    for (let sx = 0; sx < width; sx++) {
      const x = rightOrigin ? width - 1 - sx : sx;
      const p = pixel(x, y); // [R,G,B] or [R,G,B,A]
      data[o++] = p[2]; data[o++] = p[1]; data[o++] = p[0];
      if (depth === 32) data[o++] = p[3];
    }
  }
  return Buffer.concat([header, idBytes, data]);
}
const FOOTER26 = Buffer.concat([Buffer.alloc(8), Buffer.from('TRUEVISION-XFILE.\0', 'ascii')]);

// logical bands image: 4 bands 16px wide; third band green top half / purple bottom half.
function bandsPixel(x, y) {
  if (x < 16) return [220, 36, 34];
  if (x < 32) return [34, 84, 220];
  if (x < 48) return y < 16 ? [36, 180, 90] : [120, 50, 160];
  return [240, 200, 40];
}
function alphaPixel(x, y) {
  if (x < 16) return [220, 36, 34, 255];
  if (x < 32) return [34, 84, 220, 255];
  if (x < 48) return [36, 180, 90, 128];
  return [0, 0, 0, 0];
}

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/tga-to-tiff/', import.meta.url));
await mkdir(fixtureDir, { recursive: true });

const bandsBottom = buildTga({ width: 64, height: 32, depth: 24, descriptor: 0x00, pixel: bandsPixel }); // lower-left origin
const bandsTop = buildTga({ width: 64, height: 32, depth: 24, descriptor: 0x20, pixel: bandsPixel }); // upper-left origin
const bandsAlpha = buildTga({ width: 64, height: 32, depth: 32, descriptor: 0x28, pixel: alphaPixel }); // upper-left + 8 attribute bits
await writeFile(`${fixtureDir}/bands-bottom.tga`, bandsBottom);
await writeFile(`${fixtureDir}/bands-top.tga`, bandsTop);
await writeFile(`${fixtureDir}/bands-alpha.tga`, bandsAlpha);
for (const [n, b] of [['bands-bottom.tga', bandsBottom], ['bands-top.tga', bandsTop], ['bands-alpha.tga', bandsAlpha]]) {
  console.log(`fixture ${n} len=${b.length} byte0(idLen)=${b[0]} byte1(cmapType)=${b[1]} byte2(type)=${b[2]} w=${b.readUInt16LE(12)} h=${b.readUInt16LE(14)} depth=${b[16]} descriptor=0x${b[17].toString(16)} firstPixelBytes(BGR)=${[...b.subarray(18, 21)]} expectedExact=${18 + b[0] + b.readUInt16LE(12) * b.readUInt16LE(14) * (b[16] / 8)}`);
  try { console.log(' sharp meta on TGA source:', JSON.stringify(await sharp(b).metadata())); } catch (e) { console.log(' sharp cannot decode TGA source:', e.message.slice(0, 120)); }
}
console.log('footer26 len', FOOTER26.length, 'sig17', FOOTER26.subarray(8, 25).toString('ascii'));

// ---------- mirror of identify / variantError ----------
const tgaImageTypes = new Set([0, 1, 2, 3, 9, 10, 11, 32, 33]);
const tgaPixelDepths = new Set([8, 15, 16, 24, 32]);
function isTgaLike(bytes) {
  if (bytes.length < 18) return false;
  if (bytes.length >= 30) {
    const footer = Buffer.from(bytes.subarray(bytes.length - 18, bytes.length - 1)).toString('latin1');
    if (footer === 'TRUEVISION-XFILE.') return true;
  }
  if (bytes[1] !== 0 && bytes[1] !== 1) return false;
  if (!tgaImageTypes.has(bytes[2])) return false;
  if (!tgaPixelDepths.has(bytes[16])) return false;
  const width = bytes.readUInt16LE(12), height = bytes.readUInt16LE(14);
  return width > 0 && height > 0 && width <= 8192 && height <= 8192;
}
function identifyTgaMirror(bytes) {
  if (bytes.length < 30) return undefined;
  const footer = Buffer.from(bytes.subarray(bytes.length - 18, bytes.length - 1)).toString('latin1');
  if (footer === 'TRUEVISION-XFILE.') return 'tga';
  if (bytes[1] !== 0 || bytes[2] !== 2) return undefined;
  const bits = bytes[16];
  if (bits !== 24 && bits !== 32) return undefined;
  const width = bytes.readUInt16LE(12), height = bytes.readUInt16LE(14);
  if (!width || !height || width > 4096 || height > 4096) return undefined;
  const pixels = 18 + bytes[0] + width * height * (bits / 8);
  if (bytes.length === pixels || bytes.length === pixels + 26) return 'tga';
  return undefined;
}
function classification(label, bytes) {
  const id = identifyTgaMirror(bytes);
  console.log(`classify ${label}: len=${bytes.length} identifyTga=${id ?? 'undefined'} isTgaLike=${isTgaLike(bytes)} -> workerWouldSay=${id ? '(proceeds to Magick read)' : isTgaLike(bytes) ? 'tgaVariant' : 'invalid'}`);
}
classification('bands-bottom', bandsBottom);
classification('bands-top', bandsTop);
classification('bands-alpha', bandsAlpha);
classification('bands-bottom+footer26', Buffer.concat([bandsBottom, FOOTER26]));
classification('bad-text', Buffer.from('not a tga, just text........'));
classification('truncated-bottom-first100', bandsBottom.subarray(0, 100));

// ---------- Magick mirror ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n;
ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n;
console.log('magick wasm x86 init OK bytes', wasm.length, 'CompressionMethod.Zip =', CompressionMethod.Zip);

function checkDimensionsMirror(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > 4096 || h > 4096 || w * h > 12500000) throw new Error('dimensions');
}
function pxAt(buf, info, x, y) { const o = (y * info.width + x) * info.channels; return [...buf.subarray(o, o + info.channels)]; }
async function samples(label, buffer, points) {
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x, y] of points) console.log(' ', label, `pixel ${x},${y}`, pxAt(r.data, r.info, x, y));
  return r;
}
function surveyTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  console.log(' TIFF header hex', Buffer.from(bytes.subarray(0, 8)).toString('hex'), 'le=', le, 'magic=', le ? view.getUint16(2, true) : view.getUint16(2, false));
  const tags = {}; let next = view.getUint32(4, le); let pages = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = view.getUint16(next, le); pages++;
    console.log(`  IFD${pages} @${next} entries=${count}`);
    for (let e = next + 2; e < next + 2 + count * 12; e += 12) {
      const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), total = view.getUint32(e + 4, le);
      let val;
      if (type === 3) val = total <= 2 ? [view.getUint16(e + 8, le), view.getUint16(e + 10, le)].slice(0, total) : (() => { const at = view.getUint32(e + 8, le); const a = []; for (let i = 0; i < total; i++) a.push(view.getUint16(at + i * 2, le)); return a; })();
      else if (type === 4) val = total === 1 ? [view.getUint32(e + 8, le)] : (() => { const at = view.getUint32(e + 8, le); const a = []; for (let i = 0; i < total; i++) a.push(view.getUint32(at + i * 4, le)); return a; })();
      else if (type === 1 || type === 7) {
        // BYTE/UNDEFINED: inline when total<=4 else at offset; read total bytes
        if (total <= 4) { val = []; for (let i = 0; i < total; i++) val.push(view.getUint8(e + 8 + i)); }
        else { const at = view.getUint32(e + 8, le); val = []; for (let i = 0; i < total; i++) val.push(view.getUint8(at + i)); }
      } else val = `type${type} total${total} raw@${view.getUint32(e + 8, le)}`;
      const names = { 256: 'ImageWidth', 257: 'ImageLength', 258: 'BitsPerSample', 259: 'Compression', 262: 'Photometric', 273: 'StripOffsets', 277: 'SamplesPerPixel', 278: 'RowsPerStrip', 279: 'StripByteCounts', 284: 'PlanarConfig', 317: 'Predictor', 338: 'ExtraSamples', 339: 'SampleFormat' };
      tags[tag] = val;
      console.log(`    tag ${tag} ${names[tag] || ''} type=${type} =`, val);
    }
    next = view.getUint32(next + 2 + count * 12, le);
    if (next === 0) break;
  }
  console.log('  pages', pages, 'tags', JSON.stringify(tags));
  return tags;
}
function magickRead(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(new Uint8Array(bytes), settings);
  console.log(`${label}: ping len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} hasAlpha=${images[0].hasAlpha} profiles=${JSON.stringify(images[0].profileNames)} format=${images[0].format}`);
  checkDimensionsMirror(images[0].width, images[0].height);
  images.read(new Uint8Array(bytes), settings);
  checkDimensionsMirror(images[0].width, images[0].height);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(`${label}: icc branch`);
    } else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(`${label}: set sRGB`); }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}
function magickConvert(bytes, { label, resizeWidth } = {}) {
  const images = magickRead(bytes, label);
  try {
    const image = images[0];
    console.log(`${label}: decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
    if (resizeWidth !== undefined) {
      const scale = resizeWidth / image.width;
      const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`${label}: resize width=${resizeWidth} -> ${tw}x${th} Lanczos`);
    }
    image.settings.compression = CompressionMethod.Zip;
    console.log(`${label}: prepareOutput compression=${image.settings.compression} quality=${image.quality} hasAlpha=${image.hasAlpha}`);
    let out; image.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
    return out;
  } finally { images.dispose(); }
}
async function mirrorReadPng(label, bytes, points) {
  const images = magickRead(bytes, label + '-pngMirror');
  try {
    let out; images[0].write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
    console.log(`${label}-pngMirror PNG bytes`, out.length);
    await samples(label + '-PNG', out, points);
  } finally { images.dispose(); }
}

// mirror-read first: verify hand-built logical pixels through Magick decode (PNG side channel)
await mirrorReadPng('bands-bottom', bandsBottom, [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8], [0, 0], [63, 31]]);
await mirrorReadPng('bands-top', bandsTop, [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8], [0, 0], [63, 31]]);
await mirrorReadPng('bands-alpha', bandsAlpha, [[8, 16], [24, 16], [40, 16], [56, 16]]);

// 24-bit bottom origin blank + width32
const tBottom = magickConvert(bandsBottom, { label: 'bands-bottom24' });
console.log('bands-bottom24 MAGICK TIFF bytes', tBottom.length);
surveyTiff(tBottom);
console.log(' sharp meta', JSON.stringify(await sharp(Buffer.from(tBottom)).metadata()));
await samples('bands-bottom-TIFF', Buffer.from(tBottom), [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8], [0, 0], [63, 31]]);

const tBottomFit = magickConvert(bandsBottom, { label: 'bands-bottom24-fit', resizeWidth: 32 });
console.log('bands-bottom24 fit32 TIFF bytes', tBottomFit.length);
surveyTiff(tBottomFit);
console.log(' sharp meta', JSON.stringify(await sharp(Buffer.from(tBottomFit)).metadata()));
await samples('bands-bottom-fit-TIFF', Buffer.from(tBottomFit), [[4, 4], [12, 4], [20, 4], [28, 4], [20, 12], [0, 0], [31, 15]]);

// 24-bit top origin blank (must match bottom-origin logical image)
const tTop = magickConvert(bandsTop, { label: 'bands-top24' });
console.log('bands-top24 MAGICK TIFF bytes', tTop.length, 'identicalBytesToBottom?', Buffer.from(tTop).equals(Buffer.from(tBottom)));
surveyTiff(tTop);
await samples('bands-top-TIFF', Buffer.from(tTop), [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8]]);

// footer-carrying bottom file
const tFooter = magickConvert(Buffer.concat([bandsBottom, FOOTER26]), { label: 'bands-bottom-footer' });
console.log('bands-bottom+footer MAGICK TIFF bytes', tFooter.length, 'identicalBytesToNoFooter?', Buffer.from(tFooter).equals(Buffer.from(tBottom)));

// 32-bit alpha blank + fit32
const tAlpha = magickConvert(bandsAlpha, { label: 'bands-alpha32' });
console.log('bands-alpha32 MAGICK TIFF bytes', tAlpha.length);
surveyTiff(tAlpha);
console.log(' sharp meta', JSON.stringify(await sharp(Buffer.from(tAlpha)).metadata()));
await samples('bands-alpha-TIFF', Buffer.from(tAlpha), [[8, 16], [24, 16], [40, 16], [56, 16], [8, 0], [63, 31]]);
const tAlphaFit = magickConvert(bandsAlpha, { label: 'bands-alpha32-fit', resizeWidth: 32 });
console.log('bands-alpha32 fit32 TIFF bytes', tAlphaFit.length);
surveyTiff(tAlphaFit);
await samples('bands-alpha-fit-TIFF', Buffer.from(tAlphaFit), [[4, 8], [12, 8], [20, 8], [28, 8]]);

// 32-bit descriptor attribute nibble 0 variant (header byte only changed 0x28 -> 0x20)
const alphaNoAttr = Buffer.from(bandsAlpha); alphaNoAttr[17] = 0x20;
classification('bands-alpha descriptor0x20(top,0 attr bits)', alphaNoAttr);
try {
  const t = magickConvert(alphaNoAttr, { label: 'bands-alpha-attr0' });
  console.log('alpha attr0 TIFF bytes', t.length); surveyTiff(t);
  await samples('alpha-attr0-TIFF', Buffer.from(t), [[8, 16], [40, 16], [56, 16]]);
} catch (e) { console.log('alpha attr0 mirror error:', e.message?.slice(0, 160)); }

// right-origin variant (top+right 0x30), same logical image, probe-only
const bandsTopRight = buildTga({ width: 64, height: 32, depth: 24, descriptor: 0x30, pixel: bandsPixel });
classification('bands-top-right descriptor0x30 (probe-only)', bandsTopRight);
try {
  const t = magickConvert(bandsTopRight, { label: 'bands-top-right24' });
  console.log('top-right TIFF bytes', t.length, 'identicalToTop?', Buffer.from(t).equals(Buffer.from(tTop)));
  await samples('top-right-TIFF', Buffer.from(t), [[8, 8], [40, 8], [40, 24], [56, 8]]);
} catch (e) { console.log('top-right mirror error:', e.message?.slice(0, 160)); }

// ---------- refusal / variant probes ----------
function rleTga() {
  // 4x2, type 10, 24-bit, top origin; one raw packet of 4 red pixels(BGR 0,0,255), one run packet header 0x81? keep simple: two raw packets of 4
  const header = Buffer.alloc(18); header[2] = 10; header.writeUInt16LE(4, 12); header.writeUInt16LE(2, 14); header[16] = 24; header[17] = 0x20;
  const pkt = Buffer.from([0x03, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 255]);
  return Buffer.concat([header, pkt, pkt]);
}
const rle = rleTga();
classification('rle-type10-nofooter (probe-only)', rle);
classification('rle-type10+footer (probe-only)', Buffer.concat([rle, FOOTER26]));
try { const t = magickConvert(rle, { label: 'rle-directMagick' }); console.log('rle DIRECT Magick (bypassing identify gate) TIFF bytes', t.length); surveyTiff(t); await samples('rle-direct-TIFF', Buffer.from(t), [[0, 0], [3, 1]]); }
catch (e) { console.log('rle direct Magick error:', e.message?.slice(0, 160)); }
try { const t = magickConvert(Buffer.concat([rle, FOOTER26]), { label: 'rle-footer-direct' }); console.log('rle+footer Magick TIFF bytes', t.length, 'identicalToRleDirect? see above'); }
catch (e) { console.log('rle+footer Magick error:', e.message?.slice(0, 160)); }

const gray16 = buildTga({ width: 4, height: 2, depth: 16, type: 2, descriptor: 0x20, pixel: () => [255, 0, 0] }); // builder writes 2 bytes/px loosely; header depth is what classification reads
classification('depth16-type2 (probe-only)', gray16);
const cmap = buildTga({ width: 4, height: 2, depth: 8, type: 1, colorMapType: 1, descriptor: 0x20, pixel: () => [255, 0, 0] });
classification('colormap-type1-depth8 (probe-only)', cmap);
const gray8 = buildTga({ width: 4, height: 2, depth: 8, type: 3, descriptor: 0x20, pixel: () => [255, 0, 0] });
classification('gray-type3-depth8 (probe-only)', gray8);

try { magickConvert(bandsBottom.subarray(0, 100), { label: 'truncated100-direct' }); console.log(' truncated direct: NO ERROR'); }
catch (e) { console.log(' truncated direct Magick error:', e.message?.slice(0, 200)); }

function wideTga(width) {
  return buildTga({ width, height: 4, depth: 24, descriptor: 0, pixel: () => [255, 255, 255] });
}
const wide = wideTga(4097);
classification('wide4097-nofooter', wide);
classification('wide4097+footer', Buffer.concat([wide, FOOTER26]));
try { magickConvert(wide, { label: 'wide4097-fullmirror' }); console.log(' wide full mirror: NO ERROR'); }
catch (e) { console.log(' wide full mirror (with worker ResourceLimits) error:', e.message?.slice(0, 220), 'related', e.relatedErrors?.map(r => r.message?.slice(0, 120))); }

const idTga = buildTga({ width: 4, height: 2, depth: 24, descriptor: 0x20, id: 'corners', pixel: (x, y) => x === 0 && y === 0 ? [255, 0, 0] : x === 3 && y === 1 ? [11, 22, 33] : [70, 80, 90] });
classification('idfield-corners4x2 (probe-only)', idTga);
try { const t = magickConvert(idTga, { label: 'idfield' }); console.log('idfield TIFF bytes', t.length); await samples('idfield-TIFF', Buffer.from(t), [[0, 0], [3, 1], [1, 0]]); }
catch (e) { console.log('idfield mirror error:', e.message?.slice(0, 160)); }

console.log('\ndone');
