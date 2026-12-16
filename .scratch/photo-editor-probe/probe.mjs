// Photo Editor probe.
//
// The browser processor (src/tools/image/image-edits.ts, `photo` case) cannot be
// imported directly in Node: image-worker/image-codecs import
// '@imagemagick/magick-wasm/magick.wasm?url' and overlayText uses OffscreenCanvas.
// So this probe replicates the exact processor calls for the tone controls with
// the same @imagemagick/magick-wasm version the site ships:
//   - readImages preprocessing (image-codecs.ts): autoOrient(), strip(), depth = 8
//   - if (brightness || contrast) image.brightnessContrast(new Percentage(b),
//       new Percentage(c), Channels.RGB)
//   - if (saturation !== 100) image.modulate(new Percentage(100),
//       new Percentage(saturation), new Percentage(100))
//   - encode(image, 'png')  -> PNG bytes
// Caption overlay is NOT reproduced here (it needs a browser canvas); no caption
// claims in the landing rely on this probe.
//
// Worked edit: Brightness 10, Contrast 10, Saturation 0 (grayscale).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  initializeImageMagickx64,
  ImageMagick,
  MagickFormat,
  Percentage,
  Channels,
} from '@imagemagick/magick-wasm';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixture = `${root}tests/fixtures/image-tools/scene.png`;
const outDirProbe = `${root}.scratch/photo-editor-probe/`;
const outDirPublic = `${root}public/examples/photo-editor/`;
await mkdir(outDirPublic, { recursive: true });

const wasmPath = `${root}node_modules/@imagemagick/magick-wasm/dist/x64/magick.wasm`;
await initializeImageMagickx64(await readFile(wasmPath));

const bytes = await readFile(fixture);

function editPhoto(input, { brightness, contrast, saturation }) {
  let out;
  ImageMagick.read(input, MagickFormat.Png, (image) => {
    // readImages() preprocessing from image-codecs.ts
    image.autoOrient();
    image.strip();
    image.depth = 8;
    // photo case from image-edits.ts (lines 214-220), caption omitted (see header)
    if (brightness || contrast) {
      image.brightnessContrast(new Percentage(brightness), new Percentage(contrast), Channels.RGB);
    }
    if (saturation !== 100) {
      image.modulate(new Percentage(100), new Percentage(saturation), new Percentage(100));
    }
    out = image.write(MagickFormat.Png, (data) => Buffer.from(data));
  });
  return out;
}

// Genuine "before": the fixture re-encoded as PNG by the same writer (no tone edit).
const before = editPhoto(bytes, { brightness: 0, contrast: 0, saturation: 100 });
const after = editPhoto(bytes, { brightness: 10, contrast: 10, saturation: 0 });

await writeFile(`${outDirPublic}scene.png`, before);
await writeFile(`${outDirPublic}scene-photo.png`, after);
await writeFile(`${outDirProbe}scene.png`, before);
await writeFile(`${outDirProbe}scene-photo.png`, after);

async function describe(label, buf) {
  const meta = await sharp(buf).metadata();
  const stats = await sharp(buf).stats();
  const raw = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Compute RGB means from raw pixels: a grayscale PNG reports a single sharp
  // channel, so stats channel means cannot be averaged across R/G/B there.
  const sums = [0, 0, 0];
  for (let i = 0; i < raw.data.length; i += 4) {
    sums[0] += raw.data[i];
    sums[1] += raw.data[i + 1];
    sums[2] += raw.data[i + 2];
  }
  const count = raw.info.width * raw.info.height;
  const means = sums.map((sum) => sum / count);
  const overall = means.reduce((a, b) => a + b, 0) / 3;
  const px = (x, y) => {
    const o = (y * raw.info.width + x) * 4;
    return [...raw.data.subarray(o, o + 4)];
  };
  console.log(JSON.stringify({
    label,
    bytes: buf.length,
    format: meta.format,
    width: meta.width,
    height: meta.height,
    hasAlpha: meta.hasAlpha,
    space: meta.space,
    sharpStatsChannels: stats.channels.length,
    channelMeansRGBFromRaw: means.map((m) => Math.round(m * 100) / 100),
    overallMeanRGB: Math.round(overall * 100) / 100,
    pixel_10_10: px(10, 10),
    pixel_50_35: px(50, 35),
    pixel_60_40: px(60, 40),
    pixel_100_65: px(100, 65),
  }, null, 2));
  return { overall, px };
}

const b = await describe('before (fixture, re-encoded PNG, no tone edit)', before);
const a = await describe('after (Brightness 10, Contrast 10, Saturation 0)', after);
console.log(`mean RGB change: ${b.overall.toFixed(2)} -> ${a.overall.toFixed(2)} (delta ${(a.overall - b.overall).toFixed(2)})`);
console.log(`original fixture bytes on disk: ${(await readFile(fixture)).length}`);
console.log(`wrote ${outDirPublic}scene.png (${before.length} bytes) and scene-photo.png (${after.length} bytes)`);

// Transparency check (scratch only): same tone edit on a fixture with a
// transparent pixel, to verify alpha is untouched by the RGB/modulate calls.
const transparentBytes = await readFile(`${root}tests/fixtures/red-and-transparent.png`);
const transparentAfter = editPhoto(transparentBytes, { brightness: 10, contrast: 10, saturation: 0 });
await writeFile(`${outDirProbe}transparent-photo.png`, transparentAfter);
{
  const raw = await sharp(transparentAfter).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => {
    const o = (y * raw.info.width + x) * 4;
    return [...raw.data.subarray(o, o + 4)];
  };
  console.log(JSON.stringify({
    label: 'transparent fixture after Brightness 10, Contrast 10, Saturation 0',
    bytes: transparentAfter.length,
    width: raw.info.width,
    height: raw.info.height,
    pixel_8_8_opaque: px(8, 8),
    pixel_40_8_transparent: px(40, 8),
    note: 'original transparent pixel was [0,0,0,0]; opaque pixel was [220,35,35,255]',
  }, null, 2));
}
