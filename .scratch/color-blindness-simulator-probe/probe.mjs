// Probe for color-blindness-simulator landing.
// Matrices quoted verbatim from src/tools/suite/images-extras.ts (CB_MATRICES, lines 111-116)
// and applyMatrix (lines 74-83): assignments land in a Uint8ClampedArray, so values are
// clamped to 0..255 and rounded ties-to-even by the typed array (NOT Math.round).
// Equivalence: for lossless PNG input, sharp raw pixels here equal browser canvas
// getImageData pixels in pixelOutput there, so simulated RGBA should match live exactly.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const fixtureDir = path.join(repo, 'tests/fixtures/examples/color-blindness-simulator');
await mkdir(fixtureDir, { recursive: true });
await mkdir(path.join(here, 'out'), { recursive: true });

const CB_MATRICES = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

function applyMatrix(data, m) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i] = m[0] * r + m[1] * g + m[2] * b;
    data[i + 1] = m[3] * r + m[4] * g + m[5] * b;
    data[i + 2] = m[6] * r + m[7] * g + m[8] * b;
  }
}

// Fixture: 240 x 60 PNG, four opaque 60-px blocks.
const BLOCKS = [
  { name: 'red', rgb: [255, 0, 0] },
  { name: 'green', rgb: [0, 255, 0] },
  { name: 'blue', rgb: [0, 0, 255] },
  { name: 'gray', rgb: [128, 128, 128] },
];
const W = 240, H = 60;
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const blk = BLOCKS[Math.floor(x / 60)];
    const o = (y * W + x) * 4;
    raw[o] = blk.rgb[0]; raw[o + 1] = blk.rgb[1]; raw[o + 2] = blk.rgb[2]; raw[o + 3] = 255;
  }
}
const fixturePng = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
await writeFile(path.join(fixtureDir, 'swatches.png'), fixturePng);

// Re-read through sharp raw (as the test does) and apply each matrix.
const { data: srcData, info } = await sharp(fixturePng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const centers = BLOCKS.map((b, i) => ({ name: b.name, input: b.rgb, x: i * 60 + 30, y: 30 }));
function pix(data, x, y) {
  const o = (y * W + x) * 4;
  return [data[o], data[o + 1], data[o + 2], data[o + 3]];
}
const results = { fixture: { width: info.width, height: info.height, bytes: fixturePng.length, centers: centers.map(c => ({ ...c, pixel: pix(srcData, c.x, c.y) })) }, types: {} };

for (const [type, matrix] of Object.entries(CB_MATRICES)) {
  const data = new Uint8ClampedArray(srcData);
  applyMatrix(data, matrix);
  const png = await sharp(Buffer.from(data), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  await writeFile(path.join(here, 'out', `swatches-${type}.png`), png);
  const rowSums = [matrix[0]+matrix[1]+matrix[2], matrix[3]+matrix[4]+matrix[5], matrix[6]+matrix[7]+matrix[8]];
  results.types[type] = {
    matrix,
    rowSums,
    outputs: centers.map(c => ({ name: c.name, input: c.input, simulated: pix(data, c.x, c.y) })),
    bytes: png.length,
  };
  // Alpha invariance + gray invariance checks on the whole image
  let alphaUnchanged = true, grayPixels = 0, grayUnchanged = true;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i+3] !== srcData[i+3]) alphaUnchanged = false;
    if (srcData[i] === srcData[i+1] && srcData[i+1] === srcData[i+2]) {
      grayPixels++;
      if (data[i] !== srcData[i] || data[i+1] !== srcData[i+1] || data[i+2] !== srcData[i+2]) grayUnchanged = false;
    }
  }
  results.types[type].alphaUnchanged = alphaUnchanged;
  results.types[type].grayPixels = grayPixels;
  results.types[type].grayUnchanged = grayUnchanged;
}

// Extra pure-pixel checks (not in fixture): black, white, mid orange.
const extras = [[0,0,0],[255,255,255],[255,165,0]];
results.extras = {};
for (const [type, matrix] of Object.entries(CB_MATRICES)) {
  results.extras[type] = extras.map(([r,g,b]) => {
    const d = new Uint8ClampedArray([r,g,b,255]);
    applyMatrix(d, matrix);
    return { input: [r,g,b], simulated: [...d] };
  });
}
// MAX_PIXELS cap arithmetic from images-extras.ts line 4/8
results.cap = { maxPixels: 40_000_000, square6_324: 6324*6324, square6_325: 6325*6325, test6500: 6500*6500 };

await writeFile(path.join(here, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
