import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Corresponding relative points at fitted Width 1200 (coded path, same mirror as probe.mjs)
const bytes = new Uint8Array(await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/cr2-to-png/canon-eos-20d.cr2', import.meta.url))));
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
const settings = new MagickReadSettings({ format: MagickFormat.Cr2, frameCount: 1 });
settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true);
const images = MagickImageCollection.create();
images.ping(bytes, settings); images.read(bytes, settings);
for (const image of images) {
  image.autoOrient();
  if (image.profileNames.includes('icc')) image.transformColorSpace(new ColorProfile(Uint8Array.from(atob(srgbProfile), b => b.charCodeAt(0))));
  else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
  image.resetPage(); image.strip(); image.depth = 8;
}
const image = images[0];
const scale = Math.min(1200 / image.width, Infinity);
const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
let out; image.write(MagickFormat.Png, b => { out = Uint8Array.from(b); });
console.log('fitted PNG', tw + 'x' + th, out.length + ' bytes');
const r = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (const [x, y] of [[600, 400], [300, 200], [900, 600]]) {
  const o = (y * r.info.width + x) * r.info.channels;
  console.log(` fitted pixel ${x},${y}`, [...r.data.subarray(o, o + 4)]);
}
