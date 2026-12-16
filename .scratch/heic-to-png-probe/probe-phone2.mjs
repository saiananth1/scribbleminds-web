import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits } from '@imagemagick/magick-wasm';
// replicate repo exactly: read srgbProfile base64 from src
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const p = fileURLToPath(new URL('../../tests/fixtures/image-tools/phone-size.heic', import.meta.url));
const bytes = new Uint8Array(await readFile(p));
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
ResourceLimits.width=4096n; ResourceLimits.height=4096n; ResourceLimits.listLength=49n; ResourceLimits.area=12500000n; ResourceLimits.disk=0n; ResourceLimits.memory=176n*1024n*1024n; ResourceLimits.maxMemoryRequest=100n*1024n*1024n;
const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
const images = MagickImageCollection.create();
images.ping(bytes, settings); images.read(bytes, settings);
for (const image of images) {
  image.autoOrient();
  if (image.profileNames.includes('icc')) {
    const profile = Uint8Array.from(atob(srgbProfile), (byte) => byte.charCodeAt(0));
    image.transformColorSpace(new ColorProfile(profile));
    console.log('transformed icc -> srgb profile (repo path)');
  } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
  image.resetPage(); image.strip(); image.depth = 8;
}
const t0=Date.now();
let png; images[0].write(MagickFormat.Png, b=>{png=Uint8Array.from(b);});
console.log('PNG phone (repo-exact replicate) bytes', png.length, 'ms', Date.now()-t0);
console.log('meta', JSON.stringify(await sharp(png).metadata()));
await writeFile(fileURLToPath(new URL('./phone-size.png', import.meta.url)), png);
