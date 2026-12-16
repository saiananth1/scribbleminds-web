import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Deterministic 64x32 RGBA source: four 16px vertical bands.
//  x 0-15 opaque red (220,36,34,255); x 16-31 opaque blue (34,84,220,255);
//  x 32-47 semi-transparent green (36,180,90,128); x 48-63 transparent (0,0,0,0).
const W = 64, H = 32;
const bands = [[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];
const raw = Buffer.alloc(W*H*4);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) raw.set(bands[Math.floor(x/16)], (y*W+x)*4);

// Fixture creation: sharp/libheif AVIF encode with lossless:true (libheif available in this env).
const avif = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).avif({ lossless: true }).toBuffer();
await writeFile(fileURLToPath(new URL('./bands.avif', import.meta.url)), avif);
console.log('fixture method: sharp .avif({lossless:true}) from raw RGBA bands');
console.log('AVIF bytes', avif.length, 'brand(8..12)', avif.subarray(8,12).toString('ascii'), 'ftyp box size', avif.readUInt32BE(0));
console.log('AVIF sharp meta', JSON.stringify(await sharp(avif).metadata()));

function px(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+info.channels)]; }
async function samples(label, buffer, points){
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `pixel ${x},${y}`, px(r.data, r.info, x, y));
  return r;
}
const interior = [[8,16],[24,16],[40,16],[56,16],[8,4],[24,28],[40,4],[56,28]];
const edges = [[15,16],[16,16],[31,16],[32,16],[47,16],[48,16],[0,0],[63,31]];
await samples('AVIF-decoded(sharp)', avif, [...interior, ...edges]);

// Cross-check encoder: sharp PNG from the same decoded AVIF. Bytes differ by encoder; pixels should not.
const sharpPng = await sharp(avif).png().toBuffer();
await writeFile(fileURLToPath(new URL('./bands-sharp.png', import.meta.url)), sharpPng);
console.log('sharp PNG bytes', sharpPng.length, 'meta', JSON.stringify(await sharp(sharpPng).metadata()));
await samples('sharp-PNG', sharpPng, interior);

// Code-equivalent mirror of src/tools/image/image-codecs.ts via repo @imagemagick/magick-wasm x86 build
// (the same build the worker imports as magick.wasm?url -> dist/x86/magick.wasm):
//  readImages: MagickReadSettings{format:Avif, frameCount:1}; ping+read; autoOrient();
//  icc -> transform to bundled sRGB profile, else set colorSpace sRGB; resetPage(); strip(); depth=8.
//  convert(to=png): resizeConversion (blank = no-op; width=32 below mirrors Lanczos fit), encode writes Png.
//  prepareOutput for png does nothing (no alpha removal, no quality) -- alpha is preserved.
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);

function magickConvert(width) {
  const bytes = new Uint8Array(avif);
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(` ping(len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)} hasAlpha=${images[0].hasAlpha})`);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) {
      image.colorSpace = ColorSpace.sRGB;
    }
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(` decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)}`);
  }
  const image = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  let out; image.write(MagickFormat.Png, (b)=>{ out = Uint8Array.from(b); });
  return out;
}

const magickPng = magickConvert(undefined);
await writeFile(fileURLToPath(new URL('./bands-magick.png', import.meta.url)), magickPng);
console.log('MAGICK PNG (code-equivalent, blank size) bytes', magickPng.length, 'magic', [...magickPng.subarray(0,4)]);
console.log(' magick PNG meta', JSON.stringify(await sharp(magickPng).metadata()));
await samples('magick-PNG', magickPng, [...interior, ...edges]);

const fitted = magickConvert(32);
await writeFile(fileURLToPath(new URL('./bands-magick-w32.png', import.meta.url)), fitted);
console.log('MAGICK PNG width=32 bytes', fitted.length);
console.log(' fitted meta', JSON.stringify(await sharp(fitted).metadata()));
await samples('fitted(w32)-PNG', fitted, [[4,8],[12,8],[20,8],[28,8],[4,4],[20,12],[28,12]]);

// Dimension cap probe: a 4097x4 AVIF pings at 4097 wide; image-codecs checkDimensions refuses >4096 (and >12.5MP).
const wideRaw = Buffer.alloc(4097*4*4, 255);
const wideAvif = await sharp(wideRaw, { raw: { width: 4097, height: 4, channels: 4 } }).avif({ lossless: true }).toBuffer();
console.log('wide 4097x4 AVIF bytes', wideAvif.length, 'sharp meta dims', JSON.stringify(await sharp(wideAvif).metadata().then(m=>({width:m.width,height:m.height}))));
{
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(new Uint8Array(wideAvif), settings);
  console.log(` magick ping wide: ${images[0].width}x${images[0].height} -> exceeds maxDimension 4096: ${images[0].width > 4096}`);
  images.dispose();
}
console.log('done');
