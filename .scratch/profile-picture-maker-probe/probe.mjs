// Probe mirroring the profile-picture-maker processor:
//   src/tools/suite/registry.ts lines 1969-1984 (slug profile-picture-maker, suite social):
//     fields: file (image/*, label "Choose photo"), shape select circle|square (initial circle,
//     label "Frame shape"), size number (initial 512, min 128, max 1024, step 64; label "Output size (px)")
//     action "Create Avatar"; instructions select photo / download cropped avatar PNG.
//   src/tools/suite/social-suite.ts lines 127-155:
//     no file -> "Choose an image file to frame as a profile picture."
//     shape = values.shape || 'circle'; size = clamp(Number(values.size) || 512, 128, 1024)
//     bitmap = createImageBitmap(file) with no options
//     canvas size x size; if circle: arc(size/2, size/2, size/2) clip (no fill, no border, no background)
//     side = min(bitmap.width, bitmap.height); sx = (w-side)/2; sy = (h-side)/2
//     drawImage(bitmap, sx, sy, side, side, 0, 0, size, size)  // centred cover square, then scaled
//     PNG out; on null blob -> "Avatar export failed"
//     meta `Exported ${size} × ${size} ${shape} avatar PNG.`; filename `avatar-${size}px.png`
// Sharp equivalent stated honestly: centred extract() of the side x side square, resize to
// size x size, then (circle only) a 4x-supersampled circular alpha mask composited dest-in.
// The browser uses a canvas arc clip and canvas smoothing, so exact rim alpha, seam pixels at
// quadrant boundaries, and PNG bytes may differ; dimensions, corner alpha, and interior
// quadrant pixels away from the seams are the invariants checked by the Playwright test.
import sharp from 'sharp';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/profile-picture-maker/', import.meta.url));
const outDir = fileURLToPath(new URL('.', import.meta.url));
await mkdir(fixtureDir, { recursive: true });

const RED = [224, 49, 49, 255];
const BLUE = [37, 99, 235, 255];
const AMBER = [245, 180, 0, 255];
const GREEN = [22, 163, 74, 255];

// Deterministic opaque quadrant source, portrait 256x384: TL red, TR blue, BL amber, BR green.
// Centred square is 256x256 starting at source y=64 (0..255 rows kept, 64 rows dropped top+bottom).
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

function clampSize(v) { return Math.max(128, Math.min(1024, Number(v) || 512)); }

async function runAvatar(label, source, width, height, shape, rawSize) {
  const size = clampSize(rawSize);
  const side = Math.min(width, height);
  const left = Math.round((width - side) / 2);
  const top = Math.round((height - side) / 2);
  let img = sharp(source).ensureAlpha().extract({ left, top, width: side, height: side }).resize(size, size);
  if (shape === 'circle') {
    img = img.composite([{ input: await circleMask(size), blend: 'dest-in' }]);
  }
  const out = await img.png().toBuffer();
  await writeFile(new URL(`${label}.png`, `file://${outDir}`), out);
  const q = Math.floor(size / 4);
  return {
    label, shape, requestedSize: rawSize, size,
    input: { width, height, bytes: source.length },
    centredSquare: { left, top, side },
    output: { bytes: out.length, ...(await sharp(out).metadata()), filename: `avatar-${size}px.png`, metaText: `Exported ${size} × ${size} ${shape} avatar PNG.` },
    pixels: {
      cornerTL: await pixel(out, 0, 0),
      cornerTR: await pixel(out, size - 1, 0),
      cornerBL: await pixel(out, 0, size - 1),
      cornerBR: await pixel(out, size - 1, size - 1),
      quarterTL: await pixel(out, q, q),
      quarterTR: await pixel(out, size - 1 - q, q),
      quarterBL: await pixel(out, q, size - 1 - q),
      quarterBR: await pixel(out, size - 1 - q, size - 1 - q),
      centreLeft: await pixel(out, size / 2 - 1, size / 2 - 1),
      centre: await pixel(out, size / 2, size / 2),
      midTop: await pixel(out, size / 2, 0),
    },
    sourcePixels: {
      squareTopLeft: await pixel(source, left, top),
      droppedTopRow: await pixel(source, 0, 0),
      centreSource: await pixel(source, left + side / 2, top + side / 2),
    },
  };
}

const portrait = await quadrantPng(256, 384);
await writeFile(new URL('portrait-photo.png', `file://${fixtureDir}`), portrait);

const results = [
  await runAvatar('circle-512-from-portrait', portrait, 256, 384, 'circle', 512),
  await runAvatar('square-256-from-portrait', portrait, 256, 384, 'square', 256),
  await runAvatar('circle-128-clamp-low', portrait, 256, 384, 'circle', 64),
];
console.log(JSON.stringify(results, null, 2));
console.log('size clamp:', [undefined, 0, NaN, 127, 128, 512, 1024, 2048].map((v) => `${v}->${clampSize(v)}`).join(' '));
console.log('fixture bytes:', portrait.length);
