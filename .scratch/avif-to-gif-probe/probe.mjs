import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for avif->gif:
// readImages: MagickReadSettings{format:Avif, frameCount:1} ping, validate, read;
//   per image: autoOrient(); icc? transform (fixture has no ICC, verified below) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image branch (images.length===1): resizeConversion(images[0], fields); encode -> prepareOutput(gif) is a NO-OP in code (no jpg/webp/avif/tiff branch), then image.write(MagickFormat.Gif).
// Equivalence limits: Node uses the repo x86 magick.wasm bytes with initializeImageMagick (browser variant, same as image-worker.ts); sharp is only used to CREATE the AVIF fixture and to decode/measure outputs in Node, not in the browser path. Browser runs via Worker+WASM URL init; pixel/byte equality in-browser is asserted by tests/avif-to-gif-landing.spec.ts, not proven here.

const W = 64, H = 32;
const raw = Buffer.alloc(W * H * 4);
function setPx(x, y, r, g, b, a) { const o = (y * W + x) * 4; raw[o] = r; raw[o+1] = g; raw[o+2] = b; raw[o+3] = a; }
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (x < 32) setPx(x, y, 220, 36, 34, 255);              // left half opaque red
  else if (y < 16) setPx(x, y, 0, 0, 0, 0);               // top-right fully transparent
  else setPx(x, y, 32, 120, 208, 128);                    // bottom-right semi-transparent (alpha 128)
}
function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o+4)]; }

// 1) Create deterministic AVIF fixture with sharp (libheif 1.23.7 / aom, seen in sharp.versions); lossless attempt first for pixel fidelity.
let avif;
try {
  avif = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).avif({ lossless: true }).toBuffer();
  console.log('sharp AVIF lossless encode OK bytes', avif.length);
} catch (e) {
  console.log('sharp AVIF lossless FAILED', e.message, 'falling back to default avif()');
  avif = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).avif().toBuffer();
  console.log('sharp AVIF default encode bytes', avif.length);
}
console.log('sharp versions heif/aom', sharp.versions?.heif, sharp.versions?.aom);
await writeFile(fileURLToPath(new URL('./rgba.avif', import.meta.url)), avif);
console.log('fixture ftyp brand@8', avif.subarray(8,12).toString('ascii'), 'bytes', avif.length);
console.log('fixture sharp meta', JSON.stringify(await sharp(avif).metadata()));
{
  const d = await sharp(avif).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log('fixture decoded info', JSON.stringify(d.info));
  for (const [x,y] of [[8,16],[40,8],[48,24],[33,17],[63,31],[0,0]]) console.log(`fixture pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
}

// 2) isoFormat mirror (image-codecs.ts:23-32): avis/hevc/hevx/msf1 brands -> sequence error before decode.
function isoBrands(bytes) {
  const ascii = (o,s)=>Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 16 || ascii(4,4) !== 'ftyp') return undefined;
  const end = view.getUint32(0);
  if (end < 16 || end > Math.min(4096, bytes.length)) return undefined;
  const brands = [ascii(8,4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off,4));
  return brands;
}
console.log('fixture brands', isoBrands(avif));
{
  const seq = Buffer.from(avif); seq.write('avis', 8, 'ascii');
  console.log('avis-patched brands', isoBrands(seq), '-> contains avis => code throws sequence (mirrored check:', isoBrands(seq).some(b=>['avis','hevc','hevx','msf1'].includes(b)), ')');
}

// 3) MagickWASM x86 (browser variant) mirror of readImages + convert(gif).
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86 bytes) OK');

function readMirror(bytes) {
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(' ping len', images.length, 'w/h', images[0].width, images[0].height, 'depth', images[0].depth, 'colorSpace', String(images[0].colorSpace), 'profiles', images[0].profileNames, 'hasAlpha?', images[0].hasAlpha);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    console.log(' after autoOrient', image.width, image.height);
    if (image.profileNames.includes('icc')) console.log(' icc present (branch NOT taken for this fixture; code would transform to sRGB profile)');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(' set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    else console.log(' already sRGB, no icc');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(' after strip/depth8', image.width, image.height, 'depth', image.depth, 'hasAlpha', image.hasAlpha);
  }
  return images;
}
function writeGif(images, label, widthField) {
  const image = images[0];
  if (widthField !== undefined && widthField !== null) {
    const scale = Math.min(widthField / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(label, 'resized to', tw, th);
  }
  // prepareOutput(image,'gif'): no branch in code -> no background, no alpha action, no quality/dither/colors set explicitly.
  let out;
  image.write(MagickFormat.Gif, b => { out = Uint8Array.from(b); });
  return out;
}
async function describeGif(bytes, label) {
  console.log(label, 'bytes', bytes.length, 'header', Buffer.from(bytes.subarray(0,6)).toString('ascii'), 'headerHex', [...bytes.subarray(0,13)].map(b=>b.toString(16).padStart(2,'0')).join(' '));
  console.log(label, 'meta', JSON.stringify(await sharp(bytes).metadata()));
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(d.info));
  for (const [x,y] of [[8,16],[0,0],[31,16],[40,8],[48,8],[63,0],[40,24],[48,24],[63,31],[32,16]]) {
    if (x < d.info.width && y < d.info.height) console.log(`${label} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  }
  // palette byte: LSD byte 10 (packed): bit7 GCT flag, bits0-2 GCT size = 2^(n+1)
  const packed = bytes[10];
  console.log(label, 'LSD packed @10', packed.toString(2).padStart(8,'0'), 'GCT flag', (packed>>7)&1, 'GCT size exp', packed&7, 'GCT entries', ((packed>>7)&1) ? 2**((packed&7)+1) : 0);
  // unique RGBA count
  const seen = new Set();
  for (let i=0;i<d.data.length;i+=4) seen.add(`${d.data[i]},${d.data[i+1]},${d.data[i+2]},${d.data[i+3]}`);
  console.log(label, 'unique RGBA decoded', seen.size, [...seen].slice(0,20));
  return d;
}

{
  const images = readMirror(new Uint8Array(avif));
  const gif = writeGif(images, 'default');
  await writeFile(fileURLToPath(new URL('./rgba.gif', import.meta.url)), gif);
  await describeGif(gif, 'DEFAULT GIF');
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(avif));
  const gif32 = writeGif(images, 'WIDTH32', 32);
  await writeFile(fileURLToPath(new URL('./rgba-w32.gif', import.meta.url)), gif32);
  console.log('WIDTH32 GIF bytes', gif32.length, 'header', Buffer.from(gif32.subarray(0,6)).toString('ascii'));
  console.log('WIDTH32 meta', JSON.stringify(await sharp(gif32).metadata()));
  const d = await sharp(gif32).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x,y] of [[4,8],[20,4],[24,12]]) if (x<d.info.width&&y<d.info.height) console.log(`WIDTH32 pixel ${x},${y}`, pxFrom(d.data,d.info,x,y));
  images.dispose();
}

// 4) Many-colours check: 256x16 horizontal rgb(x, 128, 255-x) PNG -> magick GIF directly (quantizer behaviour only; input is PNG, encoder is the same MagickFormat.Gif write with no explicit colors setting in code).
{
  const gw = 256, gh = 16; const graw = Buffer.alloc(gw*gh*4);
  for (let y=0;y<gh;y++) for (let x=0;x<gw;x++){ const o=(y*gw+x)*4; graw[o]=x; graw[o+1]=128; graw[o+2]=255-x; graw[o+3]=255; }
  const png = await sharp(graw, { raw:{width:gw,height:gh,channels:4} }).png().toBuffer();
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(new Uint8Array(png), settings); images.read(new Uint8Array(png), settings);
  const image = images[0]; let out; image.write(MagickFormat.Gif, b=>{out=Uint8Array.from(b);});
  console.log('GRADIENT PNG->GIF bytes', out.length, 'header', Buffer.from(out.subarray(0,6)).toString('ascii'));
  const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const seen = new Set(); for (let i=0;i<d.data.length;i+=4) seen.add(`${d.data[i]},${d.data[i+1]},${d.data[i+2]},${d.data[i+3]}`);
  console.log('GRADIENT unique RGBA decoded', seen.size);
  console.log('GRADIENT pixels x=0,64,128,192,255 @y0', [0,64,128,192,255].map(x=>pxFrom(d.data,d.info,x,0)));
  images.dispose();
}
console.log('done');
