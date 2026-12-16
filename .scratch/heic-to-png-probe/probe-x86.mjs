import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace } from '@imagemagick/magick-wasm';
const stillPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url));
const bytes = new Uint8Array(await readFile(stillPath));
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('init OK');
const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
const images = MagickImageCollection.create();
images.ping(bytes, settings); images.read(bytes, settings);
for (const image of images) {
  image.autoOrient();
  if (image.profileNames.includes('icc')) console.log('icc present');
  else if (image.colorSpace !== ColorSpace.sRGB) { console.log('set sRGB from', image.colorSpace); image.colorSpace = ColorSpace.sRGB; }
  image.resetPage(); image.strip(); image.depth = 8;
}
let png; images[0].write(MagickFormat.Png, b=>{png=Uint8Array.from(b);});
console.log('PNG x86 bytes', png.length);
console.log('meta', JSON.stringify(await sharp(png).metadata()));
await writeFile(fileURLToPath(new URL('./still-x86.png', import.meta.url)), png);
const x64 = await readFile(fileURLToPath(new URL('../../public/examples/heic-to-png/still.png', import.meta.url)));
console.log('equals x64 still.png?', Buffer.compare(Buffer.from(png), x64)===0);
