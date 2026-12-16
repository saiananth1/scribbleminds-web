import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Code-equivalent mirror of src/tools/image/image-codecs.ts for ico -> png:
//  identify ICO branch: len>8 (worker gate len>=12), u16(0)==0, u16(2)==1, u16(4)>0
//  largestIcoEntry: directory scan, area=(bW||256)*(bH||256), strict > (first wins ties)
//  readImages: MagickReadSettings{format:Ico, frameCount:1, frameIndex:largest}; ping;
//    validateFrames (4096/side, 12.5MP); read; autoOrient; icc->sRGB profile else set sRGB;
//    resetPage; strip; depth=8
//  convert(to=png): resizeConversion fit Lanczos (blank=no-op); prepareOutput png=no-op;
//    write Png. Browser worker loads dist/x86/magick.wasm (./magick.wasm export), same as here.

const RED = [200, 40, 40, 255];
const BLUE = [40, 80, 220, 255];
const BLUE_SEMI = [40, 80, 220, 128];
const GREEN = [40, 180, 90, 255];
const GREEN_SEMI = [40, 180, 90, 128];
const ORANGE = [240, 160, 40, 255];
const MAGENTA = [220, 40, 200, 255];

function rawImage(w, h, fill) {
  const raw = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(fill(x, y), (y * w + x) * 4);
  return raw;
}
const pngOf = (raw, w, h) => sharp(raw, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();

const red16Png = await pngOf(rawImage(16, 16, () => RED), 16, 16);
const blue32Png = await pngOf(rawImage(32, 32, (x, y) => {
  if (x === 0 && y === 0) return [0, 0, 0, 0];
  if (x === 31 && y === 31) return BLUE_SEMI;
  return BLUE;
}), 32, 32);
const green48Png = await pngOf(rawImage(48, 48, (x, y) => {
  if (x === 0 && y === 0) return [0, 0, 0, 0];
  return x < 24 ? GREEN : GREEN_SEMI;
}), 48, 48);
const orange48Png = await pngOf(rawImage(48, 48, () => ORANGE), 48, 48);
const white256Png = await pngOf(rawImage(256, 256, (x, y) => (x === 128 && y === 128 ? [10, 20, 30, 255] : [240, 240, 240, 255])), 256, 256);

function buildIco(entries) {
  // entries: { data: Buffer, dirW, dirH, planes=1, bpp=32, colorCount=0 }
  const count = entries.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(count, 4);
  let offset = 6 + count * 16;
  entries.forEach((e, i) => {
    const o = 6 + i * 16;
    header[o] = e.dirW & 0xff; header[o + 1] = e.dirH & 0xff; header[o + 2] = e.colorCount ?? 0; header[o + 3] = 0;
    header.writeUInt16LE(e.planes ?? 1, o + 4); header.writeUInt16LE(e.bpp ?? 32, o + 6);
    header.writeUInt32LE(e.data.length, o + 8); header.writeUInt32LE(offset, o + 12);
    offset += e.data.length;
  });
  return Buffer.concat([header, ...entries.map((e) => e.data)]);
}
const dirOf = (png, w, h) => ({ data: png, dirW: w, dirH: h });

// 32bpp BMP/DIB entry: BITMAPINFOHEADER(40) + XOR BGRA bottom-up + 1-bit AND mask bottom-up, rows padded to 4B.
function buildBmpEntry(w, h, pixelAt) {
  const xorRowBytes = w * 4;
  const andRowBytes = Math.ceil(Math.ceil(w / 8) / 4) * 4;
  const xorSize = xorRowBytes * h, andSize = andRowBytes * h;
  const dib = Buffer.alloc(40 + xorSize + andSize);
  dib.writeUInt32LE(40, 0); dib.writeInt32LE(w, 4); dib.writeInt32LE(h * 2, 8);
  dib.writeUInt16LE(1, 12); dib.writeUInt16LE(32, 14); dib.writeUInt32LE(0, 16);
  dib.writeUInt32LE(xorSize + andSize, 20);
  for (let row = 0; row < h; row++) {
    const y = h - 1 - row; // bottom-up
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = pixelAt(x, y);
      dib.set([b, g, r, a], 40 + row * xorRowBytes + x * 4);
    }
    for (let x = 0; x < w; x++) {
      if (pixelAt(x, y)[3] === 0) { // AND bit 1 = transparent; leftmost pixel = MSB
        dib[40 + xorSize + row * andRowBytes + Math.floor(x / 8)] |= 1 << (7 - (x % 8));
      }
    }
  }
  return dib;
}
const bmp48 = buildBmpEntry(48, 48, (x, y) => {
  if (x === 0 && y === 0) return [220, 40, 200, 0];
  if (x === 47 && y === 47) return [220, 40, 200, 128];
  return MAGENTA;
});

function pxOf(raw, info, x, y) { const o = (y * info.width + x) * info.channels; return [...raw.subarray(o, o + 4)]; }
async function decodedRaw(buffer) { return sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); }
async function samples(label, buffer, points) {
  const r = await decodedRaw(buffer);
  console.log(label, `info=${JSON.stringify(r.info)}`);
  for (const [x, y] of points) console.log(' ', label, `pixel ${x},${y}`, JSON.stringify(pxOf(r.data, r.info, x, y)));
  return r;
}
async function rawBuffersEqual(a, b) {
  const [ra, rb] = [await decodedRaw(a), await decodedRaw(b)];
  return ra.info.width === rb.info.width && ra.info.height === rb.info.height && ra.data.equals(rb.data);
}

console.log('entry PNG sizes: red16', red16Png.length, 'blue32', blue32Png.length, 'green48', green48Png.length, 'orange48', orange48Png.length, 'white256', white256Png.length);
await samples('entry-red16(sharp)', red16Png, [[8, 8], [0, 0]]);
await samples('entry-blue32(sharp)', blue32Png, [[0, 0], [16, 16], [31, 31]]);
await samples('entry-green48(sharp)', green48Png, [[0, 0], [12, 24], [23, 24], [24, 24], [36, 24], [47, 24], [47, 47]]);

const triple = buildIco([dirOf(red16Png, 16, 16), dirOf(blue32Png, 32, 32), dirOf(green48Png, 48, 48)]);
const reversed = buildIco([dirOf(green48Png, 48, 48), dirOf(blue32Png, 32, 32), dirOf(red16Png, 16, 16)]);
const single = buildIco([dirOf(blue32Png, 32, 32)]);
const bmpSingle = buildIco([{ data: bmp48, dirW: 48, dirH: 48 }]);
console.log('ICO sizes: triple', triple.length, 'reversed', reversed.length, 'single', single.length, 'bmpSingle', bmpSingle.length, 'bmpDibBytes', bmp48.length);
console.log('triple header', [...triple.subarray(0, 6)], 'entries(dirW,dirH,off,size):',
  [0, 1, 2].map((i) => { const o = 6 + i * 16; return [triple[o], triple[o + 1], triple.readUInt32LE(o + 12), triple.readUInt32LE(o + 8)]; }));

// mirror of largestIcoEntry (image-codecs.ts:184-201)
function largestIcoEntry(bytes) {
  if (bytes.length < 8) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  if (count < 1 || 6 + count * 16 > bytes.length) return 0;
  let best = 0, bestArea = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    const area = (bytes[offset] || 256) * (bytes[offset + 1] || 256);
    if (area > bestArea) { bestArea = area; best = index; }
  }
  return best;
}
// mirror of ICO identify branch (image-codecs.ts:158); worker additionally requires len>=12.
console.log('identify-mirror triple=', (() => { const v = new DataView(triple.buffer, triple.byteOffset, triple.byteLength); return triple.length > 8 && v.getUint16(0, true) === 0 && v.getUint16(2, true) === 1 && v.getUint16(4, true) > 0 ? 'ico' : undefined; })());
console.log('identify-mirror CUR-type2=', (() => { const c = Buffer.from(triple); c.writeUInt16LE(2, 2); const v = new DataView(c.buffer, c.byteOffset, c.byteLength); return c.length > 8 && v.getUint16(0, true) === 0 && v.getUint16(2, true) === 1 && v.getUint16(4, true) > 0 ? 'ico' : undefined; })());
console.log('largestIcoEntry triple', largestIcoEntry(triple), 'reversed', largestIcoEntry(reversed), 'single', largestIcoEntry(single));

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);

function mirrorConvert(bytes, width, label) {
  const idx = largestIcoEntry(bytes);
  const settings = new MagickReadSettings({ format: MagickFormat.Ico, frameCount: 1, frameIndex: idx });
  const images = MagickImageCollection.create();
  const u8 = new Uint8Array(bytes);
  try {
    images.ping(u8, settings);
    const p0 = images[0];
    console.log(`${label}: frameIndex=${idx} ping len=${images.length} ${p0.width}x${p0.height} page=${p0.page.width}x${p0.page.height} depth=${p0.depth} cs=${p0.colorSpace} profiles=${JSON.stringify(p0.profileNames)} hasAlpha=${p0.hasAlpha}`);
    // validateFrames mirror (maxDimension 4096, maxPixels 12.5MP)
    for (const im of images) {
      if (im.width > 4096 || im.height > 4096 || im.width * im.height > 12_500_000) throw new Error('dimensions');
    }
    images.read(u8, settings);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
      } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    if (width !== undefined) {
      const scale = Math.min(width / image.width, Infinity);
      const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(` ${label}: resize width=${width} -> ${tw}x${th}`);
    }
    let out; image.write(MagickFormat.Png, (b) => { out = Buffer.from(b); });
    console.log(`${label}: PNG bytes=${out.length} magic=${[...out.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`);
    return out;
  } finally { images.dispose(); }
}
async function attempt(label, fn) {
  try { return await fn(); } catch (e) { console.log(`${label}: THREW ${e?.constructor?.name}: ${e?.message}`); return undefined; }
}

const outA = await attempt('A triple blank', async () => {
  const out = mirrorConvert(triple, undefined, 'A triple blank');
  await writeFile(fileURLToPath(new URL('./triple-magick.png', import.meta.url)), out);
  await samples('A-out', out, [[0, 0], [12, 24], [23, 24], [24, 24], [36, 24], [47, 47]]);
  console.log('A-out rawEqual green48entry', await rawBuffersEqual(out, green48Png), '| bytesEqual green48entry', out.equals(green48Png), '| entryBytes', green48Png.length);
  return out;
});
const outB = await attempt('B reversed blank', async () => {
  const out = mirrorConvert(reversed, undefined, 'B reversed blank');
  console.log('B-out bytesEqual A-out', out.equals(outA), '| rawEqual green48entry', await rawBuffersEqual(out, green48Png));
  await samples('B-out', out, [[0, 0], [12, 24], [36, 24]]);
  return out;
});
const outC = await attempt('C single blank', async () => {
  const out = mirrorConvert(single, undefined, 'C single blank');
  await samples('C-out', out, [[0, 0], [16, 16], [31, 31]]);
  console.log('C-out rawEqual blue32entry', await rawBuffersEqual(out, blue32Png), '| entryBytes', blue32Png.length);
  return out;
});
await attempt('D triple width24', async () => {
  const out = mirrorConvert(triple, 24, 'D triple width24');
  await writeFile(fileURLToPath(new URL('./triple-magick-w24.png', import.meta.url)), out);
  await samples('D-out', out, [[6, 12], [12, 12], [18, 12], [23, 12], [6, 6]]);
  return out;
});
await attempt('E1 tie green-first', async () => {
  const ico = buildIco([dirOf(green48Png, 48, 48), dirOf(orange48Png, 48, 48), dirOf(red16Png, 16, 16)]);
  const out = mirrorConvert(ico, undefined, 'E1 tie green-first');
  await samples('E1-out', out, [[12, 24], [36, 24]]);
});
await attempt('E2 tie orange-first', async () => {
  const ico = buildIco([dirOf(orange48Png, 48, 48), dirOf(green48Png, 48, 48)]);
  const out = mirrorConvert(ico, undefined, 'E2 tie orange-first');
  await samples('E2-out', out, [[12, 24], [36, 24]]);
});
await attempt('F 256-zero-byte dir', async () => {
  const ico = buildIco([dirOf(green48Png, 48, 48), { data: white256Png, dirW: 0, dirH: 0 }]);
  console.log('F ico bytes', ico.length, 'largest', largestIcoEntry(ico));
  const out = mirrorConvert(ico, undefined, 'F 256-zero');
  await samples('F-out', out, [[10, 10], [128, 128]]);
});
await attempt('G dir/IHDR mismatch (16px PNG, 48 dir, vs 32 blue)', async () => {
  const ico = buildIco([dirOf(red16Png, 48, 48), dirOf(blue32Png, 32, 32)]);
  const out = mirrorConvert(ico, undefined, 'G mismatch');
  await samples('G-out', out, [[8, 8], [0, 0]]);
});
await attempt('H bmp48 single', async () => {
  const out = mirrorConvert(bmpSingle, undefined, 'H bmp48 single');
  await writeFile(fileURLToPath(new URL('./bmp-magick.png', import.meta.url)), out);
  await samples('H-out', out, [[0, 0], [24, 24], [47, 47], [12, 24]]);
  return out;
});
await attempt('I mixed PNG16 + BMP48 (BMP largest)', async () => {
  const ico = buildIco([dirOf(red16Png, 16, 16), { data: bmp48, dirW: 48, dirH: 48 }]);
  const out = mirrorConvert(ico, undefined, 'I mixed');
  await samples('I-out', out, [[0, 0], [24, 24], [47, 47]]);
});
await attempt('J oversized PNG entry 4097x4 (dir 0=256)', async () => {
  const widePng = await pngOf(Buffer.alloc(4097 * 4 * 4, 255), 4097, 4);
  const ico = buildIco([{ data: widePng, dirW: 0, dirH: 0 }]);
  console.log('J widePng bytes', widePng.length, 'ico bytes', ico.length);
  const out = mirrorConvert(ico, undefined, 'J oversized');
  if (out) await samples('J-out', out, [[0, 0]]);
});
await attempt('K truncated triple (first 24B)', async () => {
  const out = mirrorConvert(triple.subarray(0, 24), undefined, 'K truncated');
  if (out) console.log('K out bytes', out.length);
});
await attempt('K2 bad bytes via Magick Ico direct', async () => {
  const out = mirrorConvert(Buffer.from('not an ico file at all'), undefined, 'K2 badbytes');
  if (out) console.log('K2 out bytes', out.length);
});

await writeFile(fileURLToPath(new URL('./triple.ico', import.meta.url)), triple);
await writeFile(fileURLToPath(new URL('./largest-first.ico', import.meta.url)), reversed);
await writeFile(fileURLToPath(new URL('./single.ico', import.meta.url)), single);
await writeFile(fileURLToPath(new URL('./bmp.ico', import.meta.url)), bmpSingle);
console.log('wrote triple.ico largest-first.ico single.ico bmp.ico');
console.log('done');
