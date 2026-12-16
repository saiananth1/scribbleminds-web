// Probe mirroring the circle-crop processor:
//   src/tools/suite/registry.ts (slug circle-crop: single file field, accept image/*, action "Crop Circle", no other fields)
//   src/tools/suite/images-workbench-suite.ts lines 362-378:
//     side = Math.min(bitmap.width, bitmap.height); h = side
//     canvas = side x h (makeCanvas: throws "Image dimensions exceed the 40-megapixel browser canvas limit." if side*h > 40,000,000)
//     radius = side / 2; ctx.roundRect(0, 0, side, h, radius); ctx.clip()
//     sx = (bitmap.width - side) / 2; sy = (bitmap.height - side) / 2
//     drawImage(bitmap, sx, sy, side, h, 0, 0, side, h); PNG out, filename `${stem}-circle-crop.png`
//     meta `Exported transparent PNG (${side} × ${h} px).`
//     file read via createImageBitmap(file) with no options (line 268); no file -> "Choose an image file first." (line 252)
// Sharp equivalent stated honestly: centred extract() of the side x side square, then a computed
// circular alpha mask (4x supersampled per pixel for edge coverage) composited with dest-in.
// The browser uses a canvas roundRect clip, so exact edge alpha and PNG bytes may differ slightly;
// dimensions, corner alpha 0, and interior pixels are the invariants checked by the Playwright test.
import sharp from 'sharp';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/circle-crop/', import.meta.url));
const outDir = fileURLToPath(new URL('.', import.meta.url));
await mkdir(fixtureDir, { recursive: true });

const RED = [224, 49, 49, 255];
const BLUE = [37, 99, 235, 255];
const AMBER = [245, 180, 0, 255];
const GREEN = [22, 163, 74, 255];

// Deterministic quadrant source: TL red, TR blue, BL amber, BR green, all fully opaque,
// so any transparent output pixel can only come from the circle clip, never from the source.
async function quadrantPng(width, height) {
  const raw = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const c = y < height / 2 ? (x < width / 2 ? RED : BLUE) : (x < width / 2 ? AMBER : GREEN);
      raw.set(c, (y * width + x) * 4);
    }
  }
  return sharp(raw, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

// 4x-supersampled circular alpha mask: coverage of each pixel by the inscribed circle.
async function circleMask(side) {
  const SS = 4;
  const raw = Buffer.alloc(side * side * 4);
  const c = side / 2;
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      let inside = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const px = x + (sx + 0.5) / SS - c;
          const py = y + (sy + 0.5) / SS - c;
          if (px * px + py * py <= c * c) inside += 1;
        }
      }
      const o = (y * side + x) * 4;
      raw[o] = 255; raw[o + 1] = 255; raw[o + 2] = 255;
      raw[o + 3] = Math.round((inside / (SS * SS)) * 255);
    }
  }
  return sharp(raw, { raw: { width: side, height: side, channels: 4 } }).png().toBuffer();
}

async function runCircleCrop(label, source, width, height) {
  const side = Math.min(width, height);
  const left = Math.round((width - side) / 2);
  const top = Math.round((height - side) / 2);
  const overCanvasLimit = side * side > 40_000_000;
  const circle = await sharp(source)
    .ensureAlpha()
    .extract({ left, top, width: side, height: side })
    .composite([{ input: await circleMask(side), blend: 'dest-in' }])
    .png()
    .toBuffer();
  await writeFile(new URL(`${label}.png`, `file://${outDir}`), circle);
  return {
    label,
    input: { width, height, bytes: source.length },
    centredSquare: { left, top, side },
    output: {
      bytes: circle.length,
      ...(await sharp(circle).metadata()),
      pixels: side * side,
      overCanvasLimit,
    },
    filename: 'photo-circle-crop.png',
    metaText: `Exported transparent PNG (${side} × ${side} px).`,
    pixels: {
      cornerTL: await pixel(circle, 0, 0),
      cornerTR: await pixel(circle, side - 1, 0),
      cornerBL: await pixel(circle, 0, side - 1),
      cornerBR: await pixel(circle, side - 1, side - 1),
      nearCornerOutside: await pixel(circle, 10, 10),
      nearCornerInside: await pixel(circle, 30, 30),
      centreLeft: await pixel(circle, 59, 59),
      centre: await pixel(circle, 60, 60),
      rightInterior: await pixel(circle, 90, 90),
      midTopEdge: await pixel(circle, 60, 0),
      midLeftEdge: await pixel(circle, 0, 60),
    },
    sourcePixelsAtCropCorners: {
      topLeftOfSquare: await pixel(source, left, top),
      innerNearCorner: await pixel(source, left + 10, top + 10),
      centreSource: await pixel(source, left + 60, top + 60),
    },
  };
}

const wide = await quadrantPng(240, 120);
const tall = await quadrantPng(120, 240);
await writeFile(new URL('wide-photo.png', `file://${fixtureDir}`), wide);
await writeFile(new URL('tall-photo.png', `file://${fixtureDir}`), tall);

const results = [
  await runCircleCrop('wide-240x120', wide, 240, 120),
  await runCircleCrop('tall-120x240', tall, 120, 240),
];
console.log(JSON.stringify(results, null, 2));
console.log('canvas-limit check: side 6324 ->', 6324 * 6324, 'px (passes); side 6325 ->', 6325 * 6325, 'px > 40,000,000 (refused)');
