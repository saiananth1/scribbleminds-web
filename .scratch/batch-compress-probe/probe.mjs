// Probe for batch-compress landing worked example.
// Honest equivalent: the live tool (slug 'batch-compress' in
// src/tools/suite/registry.ts) is handled by processImagesExtras in
// src/tools/suite/images-extras.ts: it decodes with createImageBitmap,
// draws each file 1:1 onto a canvas, and encodes with canvas.toBlob at the
// shared Format (default jpg) and Quality (default 70, clamped 1-100).
// Node has no canvas here, so this probe uses sharp at the same dimensions,
// target format (JPG) and quality (70) to record per-file output
// format/dimensions/bytes. Browser canvas byte counts will differ; pixel
// presence, dimensions and shrink/grow direction are the checkable patterns.
// One file -> single download named <stem>.<ext>; 2+ files -> one ZIP named
// converted-images.zip with one <stem>.<ext> entry per input (no renumbering).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const fixtureDir = new URL('../../tests/fixtures/examples/batch-compress/', import.meta.url);
const outDir = new URL('./out/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
await mkdir(outDir, { recursive: true });

// Deterministic LCG noise (no Math.random): same pixels on every run.
function noisyRaw(w, h) {
  let seed = 0x12345678;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed >>> 16) & 0xff;
  };
  const data = Buffer.alloc(w * h * 3);
  for (let i = 0; i < data.length; i += 1) data[i] = next();
  return { data, info: { width: w, height: h, channels: 3 } };
}
function gradientRaw(w, h) {
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const o = (y * w + x) * 3;
      const inBlock = x >= 96 && x < 144 && y >= 40 && y < 80;
      data[o] = inBlock ? 255 : Math.round((x / (w - 1)) * 255);
      data[o + 1] = inBlock ? 51 : Math.round((y / (h - 1)) * 255);
      data[o + 2] = inBlock ? 204 : 128;
    }
  }
  return { data, info: { width: w, height: h, channels: 3 } };
}
function solidRaw(w, h, [r, g, b]) {
  const data = Buffer.alloc(w * h * 3);
  for (let i = 0; i < data.length; i += 3) {
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
  return { data, info: { width: w, height: h, channels: 3 } };
}

const fromRaw = (raw) => sharp(raw.data, { raw: raw.info }).png().toBuffer();
const inputs = [
  { name: 'noisy-photo.png', make: () => fromRaw(noisyRaw(240, 160)) },
  { name: 'gradient-scene.png', make: () => fromRaw(gradientRaw(240, 120)) },
  { name: 'tiny-solid.png', make: () => fromRaw(solidRaw(48, 32, [224, 49, 49])) },
];

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}

const rows = [];
for (const input of inputs) {
  const bytes = await input.make();
  await writeFile(new URL(input.name, fixtureDir), bytes);
  const inMeta = await sharp(bytes).metadata();
  const stem = input.name.replace(/\.[^.]+$/, '');
  // Live tool defaults: Format=jpg, Quality=70. Dimensions unchanged (1:1 draw).
  const jpg = await sharp(bytes).jpeg({ quality: 70 }).toBuffer();
  const jpgMeta = await sharp(jpg).metadata();
  await writeFile(new URL(`${stem}.jpg`, outDir), jpg);
  const webp = await sharp(bytes).webp({ quality: 70 }).toBuffer();
  const png = await sharp(bytes).png().toBuffer();
  const row = {
    input: input.name,
    inputBytes: bytes.length,
    inputFormat: inMeta.format,
    inputDims: `${inMeta.width}x${inMeta.height}`,
    output: `${stem}.jpg`,
    outputBytes: jpg.length,
    outputFormat: jpgMeta.format,
    outputDims: `${jpgMeta.width}x${jpgMeta.height}`,
    changePct: Math.round(((jpg.length - bytes.length) / bytes.length) * 1000) / 10,
    webp70Bytes: webp.length,
    pngBytes: png.length,
  };
  rows.push(row);
  console.log(JSON.stringify(row));
}

// Spot pixels: noisy centre varies (just log), gradient block + tiny solid exact-ish after JPG.
console.log('gradient-scene.jpg pixel(120,60) magenta block', await pixel(await readFile(new URL('gradient-scene.jpg', outDir)), 120, 60));
console.log('gradient-scene.jpg pixel(10,10) gradient corner', await pixel(await readFile(new URL('gradient-scene.jpg', outDir)), 10, 10));
console.log('tiny-solid.jpg pixel(24,16) solid red', await pixel(await readFile(new URL('tiny-solid.jpg', outDir)), 24, 16));
console.log('noisy-photo.jpg pixel(120,80)', await pixel(await readFile(new URL('noisy-photo.jpg', outDir)), 120, 80));

// Bad-file probe: mirroring loadBitmaps Promise.all(createImageBitmap) behaviour
// at the sharp level only proves a decode throws; the live tool has no per-file
// catch, so the whole run stops with the decoder error and no download.
try {
  await sharp(Buffer.from('not an image')).metadata();
  console.log('bad-file: UNEXPECTEDLY decoded');
} catch (e) {
  console.log('bad-file: sharp decode throws:', e.message);
}

await writeFile(new URL('./probe-rows.json', import.meta.url), JSON.stringify(rows, null, 2));
console.log('fixtures written to tests/fixtures/examples/batch-compress/');
