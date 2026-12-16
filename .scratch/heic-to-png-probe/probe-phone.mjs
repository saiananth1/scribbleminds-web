import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ResourceLimits } from '@imagemagick/magick-wasm';
const p = fileURLToPath(new URL('../../tests/fixtures/image-tools/phone-size.heic', import.meta.url));
const bytes = new Uint8Array(await readFile(p));
console.log('phone-size.heic bytes', bytes.length);
try { console.log('sharp meta heic', JSON.stringify(await sharp(bytes).metadata())); } catch(e){ console.log('sharp heic meta fail', e.message);}
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width=4096n; ResourceLimits.height=4096n; ResourceLimits.listLength=49n; ResourceLimits.area=12500000n; ResourceLimits.disk=0n; ResourceLimits.memory=176n*1024n*1024n; ResourceLimits.maxMemoryRequest=100n*1024n*1024n; }catch(e){console.log('limits fail',e.message)}
const t0=Date.now();
const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
const images = MagickImageCollection.create();
images.ping(bytes, settings);
console.log('ping', images.length, images[0]?.width, images[0]?.height, 'profiles', images[0]?.profileNames, 'colorSpace', images[0]?.colorSpace);
images.read(bytes, settings);
for (const image of images) {
  console.log('before', image.width, image.height, 'orientation', image.orientation);
  image.autoOrient();
  console.log('after autoOrient', image.width, image.height);
  if (image.profileNames.includes('icc')) console.log('icc present -> repo transforms via srgb profile (probe: set via ColorProfile not replicated)');
  else if (image.colorSpace !== ColorSpace.sRGB) { console.log('not sRGB', image.colorSpace, '-> set sRGB (probe approx; repo may transform if icc)'); image.colorSpace = ColorSpace.sRGB; }
  image.resetPage(); image.strip(); image.depth = 8;
}
let png; images[0].write(MagickFormat.Png, b=>{png=Uint8Array.from(b);});
console.log('PNG phone bytes', png.length, 'elapsed ms', Date.now()-t0);
console.log('meta', JSON.stringify(await sharp(png).metadata()));
