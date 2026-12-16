// Probe for remove-image-background.
//
// The shipped tool runs removeBackground() (src/tools/image/image-edits.ts:165-197)
// on ImageMagick-decoded RGBA pixels inside a Web Worker. The @imagemagick/magick-wasm
// build in this repo is a browser build: initializeImageMagick() only accepts an
// http(s) URL for the wasm (verified in Node: "Only http/https protocol is supported",
// and instantiating the raw wasm fails with missing JS glue imports). So the actual
// editImage() pipeline is browser-worker-only and cannot run in Node here.
//
// What CAN run in Node is the flood-fill itself, which is pure byte-array logic.
// This probe ports removeBackground() verbatim (same distance formula, same start
// pixel, same visited/queue BFS, same alpha condition, same 4-neighbour spread)
// and runs it over RGBA decoded by sharp from a synthetic source PNG. sharp is
// used only to build/decode/encode the synthetic PNG; no pixel is hand-cleared.
// The Playwright spec (tests/remove-image-background-landing.spec.ts) replays the
// published example through the live tool and compares pixels, which is the check
// that this port matches the shipped worker.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('.', import.meta.url));
const WIDTH = 240;
const HEIGHT = 120;

const BG = [233, 236, 239, 255]; // #E9ECEF, sampled corner colour
const SHADOW = [200, 206, 212, 255]; // max channel diff vs BG = 33
const PATCH = [180, 186, 192, 255]; // max channel diff vs BG = 53
const PALE = [221, 225, 229, 255]; // max channel diff vs BG = 12
const RED = [207, 23, 23, 255]; // #CF1717

function buildSource() {
  const data = Buffer.alloc(WIDTH * HEIGHT * 4);
  const set = (x, y, c) => data.set(c, (y * WIDTH + x) * 4);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) set(x, y, BG);
  // Soft-shadow ellipse under the ring: ((x-120)/72)^2 + ((y-94)/13)^2 <= 1
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++)
      if (((x - 120) / 72) ** 2 + ((y - 94) / 13) ** 2 <= 1) set(x, y, SHADOW);
  // Darker backdrop patch, bottom-left (farther from BG than the shadow).
  for (let y = 84; y < 108; y++) for (let x = 14; x < 58; x++) set(x, y, PATCH);
  // Red ring: annulus 20 < dist((x,y),(120,54)) <= 38. Its hole stays BG-coloured.
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      const d = Math.hypot(x - 120, y - 54);
      if (d > 20 && d <= 38) set(x, y, RED);
    }
  // Pale disc centred on the ring's left edge (82,54): half over BG, half over the ring.
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++)
      if (Math.hypot(x - 82, y - 54) <= 10) set(x, y, PALE);
  return data;
}

// Verbatim port of removeBackground() from src/tools/image/image-edits.ts:165-197
// (pixel extraction replaced by the sharp-decoded capture passed in).
function removeBackground(pixelsIn, width, height, tolerance, corner = 'top-left') {
  const maxBackgroundPixels = 4_000_000;
  if (width * height > maxBackgroundPixels) throw new Error('background');
  const distance = 255 * tolerance / 100;
  const start = (corner === 'bottom-left' || corner === 'bottom-right' ? (height - 1) * width : 0)
    + (corner === 'top-right' || corner === 'bottom-right' ? width - 1 : 0);
  const pixels = Uint8Array.from(pixelsIn);
  const [red, green, blue, alpha] = pixels.subarray(start * 4, start * 4 + 4);
  const visited = new Uint8Array(width * height);
  const queue = new Uint32Array(width * height);
  let tail = 0;
  function visit(index) {
    if (visited[index]) return;
    visited[index] = 1;
    const offset = index * 4;
    if (pixels[offset + 3] !== 0 && (alpha === 0 || Math.max(
      Math.abs(pixels[offset] - red), Math.abs(pixels[offset + 1] - green), Math.abs(pixels[offset + 2] - blue),
    ) > distance)) return;
    pixels[offset + 3] = 0;
    queue[tail++] = index;
  }
  visit(start);
  for (let head = 0; head < tail; head++) {
    const index = queue[head];
    if (index % width > 0) visit(index - 1);
    if (index % width < width - 1) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index + width < visited.length) visit(index + width);
  }
  return { pixels, cleared: tail };
}

const pixelAt = (data, width, x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];

const sourceRaw = buildSource();
await mkdir(outDir, { recursive: true });
const sourcePng = await sharp(sourceRaw, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).png().toBuffer();
await writeFile(new URL('red-ring.png', import.meta.url), sourcePng);

// Decode our own source back through sharp (RGBA, as the worker would see it after decode).
const decoded = await sharp(sourcePng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
if (decoded.info.width !== WIDTH || decoded.info.height !== HEIGHT) throw new Error('unexpected size');
if (!decoded.data.equals(sourceRaw)) throw new Error('sharp round-trip changed pixels');

const runs = {};
for (const tolerance of [0, 15, 35, 50]) {
  const { pixels, cleared } = removeBackground(decoded.data, WIDTH, HEIGHT, tolerance);
  const png = await sharp(Buffer.from(pixels), { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).png().toBuffer();
  const name = tolerance === 15 ? 'red-ring-background.png' : `red-ring-background-tolerance${tolerance}.png`;
  await writeFile(new URL(name, import.meta.url), png);
  runs[tolerance] = {
    cleared,
    keptOpaque: WIDTH * HEIGHT - cleared,
    bytes: png.length,
    pixels: {
      corner_4_4: pixelAt(pixels, WIDTH, 4, 4),
      plainBg_120_10: pixelAt(pixels, WIDTH, 120, 10),
      shadow_60_94: pixelAt(pixels, WIDTH, 60, 94),
      patch_30_96: pixelAt(pixels, WIDTH, 30, 96),
      paleOutside_74_54: pixelAt(pixels, WIDTH, 74, 54),
      paleOnRing_88_54: pixelAt(pixels, WIDTH, 88, 54),
      ring_120_25: pixelAt(pixels, WIDTH, 120, 25),
      hole_120_54: pixelAt(pixels, WIDTH, 120, 54),
    },
  };
}

const report = {
  image: { width: WIDTH, height: HEIGHT, totalPixels: WIDTH * HEIGHT },
  source: { file: 'red-ring.png', bytes: sourcePng.length, corner: pixelAt(decoded.data, WIDTH, 0, 0) },
  runs,
  notes: [
    'distance = 255 * tolerance / 100; cleared iff max(|R-r|,|G-g|,|B-b|) <= distance vs the single sampled corner pixel, and 4-connected to that corner through cleared pixels',
    'cleared pixels get alpha exactly 0; every other pixel keeps its original RGBA (no feathering, no partial alpha, no subject detection)',
    'the ring hole is BG-coloured but enclosed by red pixels, so the fill cannot reach it at tolerances 0/15/35/50',
  ],
};
await writeFile(new URL('probe-report.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
