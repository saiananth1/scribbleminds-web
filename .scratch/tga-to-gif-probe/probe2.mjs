// Follow-up probes: ID-field GIF difference, resize interior pixel, color-mapped+footer.
import { initializeImageMagick, MagickImageCollection, MagickReadSettings, MagickFormat,
  MagickGeometry, FilterType, ColorSpace } from '@imagemagick/magick-wasm';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const here = new URL('.', import.meta.url);
const wasm = await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', here)));
await initializeImageMagick(wasm);
async function sharpPixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}
function readMirror(bytes) {
  const images = MagickImageCollection.create();
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  images.ping(bytes, settings); images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}
function gifOf(bytes, width) {
  const images = readMirror(bytes);
  try {
    if (width) {
      const scale = Math.min(width / images[0].width, Infinity);
      images[0].resize(new MagickGeometry(Math.max(1, Math.round(images[0].width * scale)), Math.max(1, Math.round(images[0].height * scale))), FilterType.Lanczos);
      images[0].resetPage();
    }
    return Buffer.from(images[0].write(MagickFormat.Gif, (b) => Uint8Array.from(b)));
  } finally { images.dispose(); }
}
const bottom = await readFile(new URL('../../tests/fixtures/examples/tga-to-gif/origin-bottom.tga', here));
// rebuild with-id variant: insert idlen 4 + 'test' after 18-byte header
const withId = Buffer.concat([Buffer.from(bottom.subarray(0, 18)), Buffer.from('test'), bottom.subarray(18)]);
withId[0] = 4;
const g1 = gifOf(bottom), g2 = gifOf(withId);
console.log(`withId gif bytes plain=${g1.length} withId=${g2.length} containsTest=${g2.includes(Buffer.from('test'))} pixel(0,0)=${await sharpPixel(g2, 0, 0)} pixel(7,3)=${await sharpPixel(g2, 7, 3)}`);
const firstDiff = g1.findIndex((b, i) => b !== g2[i]);
console.log(`id gif firstDiffAt=${firstDiff} plainAround=${g1.subarray(Math.max(0, firstDiff - 2), firstDiff + 8)} idAround=${g2.subarray(Math.max(0, firstDiff - 2), firstDiff + 8)}`);
// resize interior pixels of main fixture
const main = await readFile(new URL('../../tests/fixtures/examples/tga-to-gif/rgba.tga', here));
const small = gifOf(main, 32);
console.log(`small bytes=${small.length} (4,4)=${await sharpPixel(small, 4, 4)} (12,4)=${await sharpPixel(small, 12, 4)} (4,12)=${await sharpPixel(small, 4, 12)} (20,4)=${await sharpPixel(small, 20, 4)} (24,12)=${await sharpPixel(small, 24, 12)}`);
// color-mapped type 1 with footer: cmap 2 entries 24-bit, indices bottom-origin
const FOOTER = Buffer.concat([Buffer.alloc(8), Buffer.from('TRUEVISION-XFILE.', 'ascii'), Buffer.from([0])]);
function header(o) { const b = Buffer.alloc(18); b[0] = o.idLen ?? 0; b[1] = o.cmapType; b[2] = o.type; b.writeUInt16LE(o.cmapLen ?? 0, 5); b[7] = o.cmapEntry ?? 0; b.writeUInt16LE(o.width, 12); b.writeUInt16LE(o.height, 14); b[16] = o.depth; b[17] = o.descriptor ?? 0; return b; }
const cmapHead = header({ cmapType: 1, type: 1, cmapLen: 2, cmapEntry: 24, width: 4, height: 2, depth: 8, descriptor: 0x00 });
const cmapData = Buffer.concat([Buffer.from([0, 0, 255, 0, 255, 0]), Buffer.from([0, 0, 0, 1, 0, 1, 0, 1, 0, 1])]); // entries BGR: red, green; bottom row idx0,1... 
for (const [label, bytes] of [['cmap-footer', Buffer.concat([cmapHead, cmapData, FOOTER])], ['cmap-nofooter', Buffer.concat([cmapHead, cmapData])]]) {
  try {
    const gif = gifOf(bytes);
    console.log(`${label}: decoded ok bytes=${gif.length} (0,0)=${await sharpPixel(gif, 0, 0)} (0,1)=${await sharpPixel(gif, 0, 1)}`);
  } catch (e) { console.log(`${label}: Magick error ${String(e.message ?? e).split('\n')[0]}`); }
}
