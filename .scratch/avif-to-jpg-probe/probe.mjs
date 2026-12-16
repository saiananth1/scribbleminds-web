import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickColors, AlphaAction, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// try import srgbProfile via ts? might fail in node; fallback read file
const src = fileURLToPath(new URL('../../tests/fixtures/image-tools/rgba.avif', import.meta.url));
const bytes = new Uint8Array(await readFile(src));
console.log('fixture bytes', bytes.length);
console.log('sharp meta', JSON.stringify(await sharp(bytes).metadata()));
const raw = await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
console.log('sharp raw info', raw.info);
function px(buf, info, x,y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+info.channels)]; }
// sample corners / centre-ish
for (const [x,y] of [[0,0],[8,12],[12,12],[24,12],[40,12],[47,23],[24,0],[24,23]]) console.log(`src pixel ${x},${y}`, px(raw.data, raw.info, x,y));
// dump unique? counts
// wasm x86 browser variant
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('init OK');

function convertCodeEquivalent(quality) {
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log('ping len', images.length, images[0].width, images[0].height, 'depth', images[0].depth, 'colorSpace', String(images[0].colorSpace), 'profiles', images[0].profileNames, 'alpha?', images[0].hasAlpha ?? '?');
  images.read(bytes, settings);
  for (const image of images) {
    console.log(' before autoOrient', image.width, image.height, String(image.colorSpace), image.profileNames);
    image.autoOrient();
    console.log(' after autoOrient', image.width, image.height);
    if (image.profileNames.includes('icc')) {
      console.log(' icc present -> transform (needs srgbProfile)');
      // srgbProfile imported from ts may be string base64
      const profileStr = srgbProfile;
      console.log(' srgbProfile type', typeof profileStr, profileStr?.length);
      const profile = Uint8Array.from(atob(profileStr), (b)=>b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) {
      console.log(' set sRGB from', String(image.colorSpace));
      image.colorSpace = ColorSpace.sRGB;
    } else console.log(' already sRGB');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(' after strip depth8', image.width, image.height, 'depth', image.depth, 'hasAlpha', image.hasAlpha);
  }
  const image = images[0];
  // prepareOutput jpg
  image.backgroundColor = MagickColors.White;
  image.alpha(AlphaAction.Remove);
  image.quality = quality ?? 92;
  let out;
  image.write(MagickFormat.Jpeg, b=>{out=Uint8Array.from(b);});
  return out;
}

const def = convertCodeEquivalent(undefined);
console.log('DEFAULT jpg bytes', def.length, def.slice(0,3));
await writeFile(fileURLToPath(new URL('./rgba-default92.jpg', import.meta.url)), def);
console.log('default meta', JSON.stringify(await sharp(def).metadata()));
const draw = await sharp(def).ensureAlpha().raw().toBuffer({resolveWithObject:true});
console.log('default raw info', draw.info);
for (const [x,y] of [[0,0],[8,12],[12,12],[24,12],[40,12],[47,23],[24,0],[24,23]]) console.log(`jpg pixel ${x},${y}`, px(draw.data, draw.info, x,y));

for (const q of [75,80,92,100,1]) {
  // need fresh decode each time because convert mutates; convertCodeEquivalent re-reads
  const out = convertCodeEquivalent(q);
  console.log(`QUALITY ${q} bytes`, out.length);
  await writeFile(fileURLToPath(new URL(`./rgba-q${q}.jpg`, import.meta.url)), out);
  const m = await sharp(out).metadata();
  console.log(` q${q} meta`, JSON.stringify(m));
  const r = await sharp(out).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for (const [x,y] of [[8,12],[24,12],[40,12]]) console.log(` q${q} pixel ${x},${y}`, px(r.data, r.info, x,y));
}

// width fit 24 (like siblings) at default
{
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings); images.read(bytes, settings);
  for (const image of images) { image.autoOrient(); if (!image.profileNames.includes('icc') && image.colorSpace!==ColorSpace.sRGB) image.colorSpace=ColorSpace.sRGB; image.resetPage(); image.strip(); image.depth=8; }
  const image=images[0];
  // resizeConversion width 24
  const scale = 24/image.width; const tw=Math.max(1,Math.round(image.width*scale)); const th=Math.max(1,Math.round(image.height*scale));
  image.resize(new MagickGeometry(tw,th), FilterType.Lanczos); image.resetPage();
  image.backgroundColor=MagickColors.White; image.alpha(AlphaAction.Remove); image.quality=92;
  let out; image.write(MagickFormat.Jpeg, b=>{out=Uint8Array.from(b);});
  console.log('WIDTH24 bytes', out.length, tw, th);
  await writeFile(fileURLToPath(new URL('./rgba-w24.jpg', import.meta.url)), out);
}

// sequence rejection check: code in image-codecs isoFormat throws if brands include avis etc before decode. Simulate brand patch like siblings test?
console.log('done');
