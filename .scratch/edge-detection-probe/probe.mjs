import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const fixtureDir = path.join(repo, 'tests/fixtures/examples/edge-detection');
await mkdir(fixtureDir, { recursive: true });
await mkdir(path.join(here, 'out'), { recursive: true });

// Verbatim processor math from src/tools/suite/images-extras.ts (slug 'edge-detection'),
// applied to a Uint8ClampedArray of RGBA bytes. pixelOutput() in the source passes
// ctx.getImageData(...).data, which is a Uint8ClampedArray.
function applyEdgeVerbatim(data, w, h) {
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const at = (dx, dy) => gray[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
      const gx = -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1);
      const gy = -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1);
      const mag = Math.min(255, Math.hypot(gx, gy));
      const o = (y * w + x) * 4;
      out[o] = mag;
      out[o + 1] = mag;
      out[o + 2] = mag;
      out[o + 3] = 255;
    }
  }
  data.set(out);
  return { gray, gxGy: (x, y) => {
    const at = (dx, dy) => gray[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
    const gx = -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1);
    const gy = -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1);
    return { gx, gy, mag: Math.min(255, Math.hypot(gx, gy)) };
  }};
}

function rawImage(w, h, pixelAt) {
  const buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [r, g, b, a = 255] = pixelAt(x, y);
    const o = (y * w + x) * 4;
    buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = a;
  }
  return buf;
}

const fixtures = [
  { name: 'step', w: 16, h: 12, pixelAt: (x) => (x < 8 ? [0, 0, 0] : [255, 255, 255]) },
  { name: 'soft-step', w: 16, h: 12, pixelAt: (x) => (x < 8 ? [80, 80, 80] : [112, 112, 112]) },
  { name: 'colour-step', w: 16, h: 12, pixelAt: (x) => (x < 8 ? [0, 0, 255] : [255, 0, 0]) },
  { name: 'flat', w: 12, h: 12, pixelAt: () => [200, 120, 60] },
  { name: 'impulse', w: 9, h: 9, pixelAt: (x, y) => (x === 4 && y === 4 ? [100, 100, 100] : [0, 0, 0]) },
];

const summary = {};
for (const f of fixtures) {
  const raw = rawImage(f.w, f.h, f.pixelAt);
  const pngPath = path.join(fixtureDir, `${f.name}.png`);
  const png = await sharp(raw, { raw: { width: f.w, height: f.h, channels: 4 } }).png().toFile(pngPath);

  // Re-read through sharp raw (as the browser test will decode the PNG) and check exact round-trip.
  const { data, info } = await sharp(pngPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const roundTrip = Buffer.compare(Buffer.from(data), raw) === 0;

  const work = new Uint8ClampedArray(data);
  const { gxGy } = applyEdgeVerbatim(work, info.width, info.height);
  const outPngPath = path.join(here, 'out', `${f.name}-edges.png`);
  await sharp(Buffer.from(work), { raw: { width: info.width, height: info.height, channels: 4 } }).png().toFile(outPngPath);

  const px = (x, y) => { const o = (y * info.width + x) * 4; return [work[o], work[o + 1], work[o + 2], work[o + 3]]; };
  const grid = [];
  for (let y = 0; y < info.height; y += 1) {
    const row = [];
    for (let x = 0; x < info.width; x += 1) row.push(work[(y * info.width + x) * 4]);
    grid.push(row);
  }
  summary[f.name] = { pngBytes: png.size, roundTrip, width: info.width, height: info.height, grid };
  console.log(`\n=== ${f.name}.png ${f.w}x${f.h} bytes=${png.size} roundTrip=${roundTrip} ===`);
  for (const row of grid) console.log(row.join(' '));

  const samples = {
    step: [[0, 0], [3, 6], [7, 6], [8, 6], [12, 6], [7, 0], [8, 0], [15, 0], [7, 11], [15, 11]],
    'soft-step': [[3, 6], [7, 6], [8, 6], [7, 0], [12, 6]],
    'colour-step': [[3, 6], [7, 6], [8, 6], [7, 0]],
    flat: [[0, 0], [6, 6], [11, 0], [0, 11], [11, 11], [6, 0]],
    impulse: [[0, 0], [4, 4], [3, 4], [5, 4], [4, 3], [4, 5], [3, 3], [5, 3], [3, 5], [5, 5], [4, 2], [2, 4], [8, 8]],
  }[f.name];
  for (const [x, y] of samples) {
    const { gx, gy, mag } = gxGy(x, y);
    console.log(`  (${x},${y}) out=${JSON.stringify(px(x, y))} gx=${gx} gy=${gy} hypot=${Math.hypot(gx, gy)} clamped=${mag}`);
  }
}

await writeFile(path.join(here, 'probe-summary.json'), JSON.stringify(summary, null, 2));
console.log('\nwrote fixtures to', fixtureDir);
