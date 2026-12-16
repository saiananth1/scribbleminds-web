import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings } from '@imagemagick/magick-wasm';
// 49 DISTINCT frames (vary first pixel per frame so encoder does not collapse identical frames)
const W = 64, H = 32, frames = 49;
const stack = Buffer.alloc(W * H * 4 * frames);
for (let f = 0; f < frames; f++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (f * W * H + y * W + x) * 4;
  stack[o] = 100 + f; stack[o + 1] = 36; stack[o + 2] = 34; stack[o + 3] = 255;
}
const many = await sharp(stack, { raw: { width: W, height: H * frames, channels: 4, pageHeight: H } }).webp({ lossless: true, delay: 100 }).toBuffer();
console.log('49-distinct webp bytes', many.length, 'sharp pages', (await sharp(many).metadata()).pages);
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
const settings = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
const images = MagickImageCollection.create();
try {
  images.ping(new Uint8Array(many), settings);
  console.log('ping len', images.length, images[0].width, 'x', images[0].height);
  if (images.length > 48) console.log('validateFramesMirror would throw dimensions (>48 frames) BEFORE read/convert');
  images.read(new Uint8Array(many), settings);
  console.log('read len', images.length, '-> no throw (unexpected if >48)');
} catch (e) { console.log('threw:', String(e.message || e).slice(0, 200)); }
images.dispose();
