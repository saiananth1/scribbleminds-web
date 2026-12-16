// Probe for image-compare (src/tools/suite/images-extras.ts, slug 'image-compare', lines 582-610).
//
// The processor is canvas-based, so this probe replicates its two computations on tiny
// synthetic RGBA buffers in Node:
//   1. Main side-by-side canvas: width = a.width + b.width + 8, height = max(a.height, b.height),
//      filled #051c2c = rgb(5,28,44), a drawn at (0,0) and b at (a.width+8, 0) at natural size.
//   2. Difference sample: both bitmaps drawn stretched to 128x128, then verbatim loop
//      sum += (|R diff| + |G diff| + |B diff|) / 3 over R,G,B only (alpha never read),
//      meanDiff = sum / (128*128), meta formatted toFixed(1).
// For the 128 stretch this probe uses nearest-neighbour replication. That is exact for
// uniform fields (any scaling of a constant field is that constant) and preserves area
// fractions for the 4x2 -> 128x128 single-pixel case (each source pixel = 32x64 block).
// A browser's smoothed drawImage can shift block-edge pixels, so patterned-image sample
// means here are the buffer arithmetic, not a guaranteed last-decimal browser readout.
//
// Writes tests/fixtures/examples/image-compare/*.png (hand-rolled PNG via zlib + crc32)
// and tests/fixtures/examples/image-compare/cases.json. Run from repo root:
//   node .scratch/image-compare-probe/probe.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..', '..');
const outDir = resolve(repoRoot, 'tests/fixtures/examples/image-compare');
mkdirSync(outDir, { recursive: true });

// ---------- hand-rolled PNG (RGBA8) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0; // filter: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (1 + width * 4) + 1);
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- image helpers ----------
function makeImage(width, height, pixelAt) {
  const data = new Uint8ClampedArray(width * height * 4);
  const pixels = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = pixelAt(x, y);
      pixels.push([...p]);
      data.set(p, (y * width + x) * 4);
    }
  }
  return { width, height, data, pixels };
}
const px = (img, x, y) => [...img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

const BG = [5, 28, 44, 255]; // #051c2c in images-extras.ts:589

// Replicates main canvas: fill BG, draw a at (0,0), b at (a.width+8, 0), source-over.
function sideBySide(a, b) {
  const width = a.width + b.width + 8;
  const height = Math.max(a.height, b.height);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(BG, i);
  const draw = (img, ox, oy) => {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const s = px(img, x, y);
        const o = ((oy + y) * width + (ox + x)) * 4;
        const alpha = s[3] / 255;
        for (let c = 0; c < 3; c++) data[o + c] = Math.round(s[c] * alpha + data[o + c] * (1 - alpha));
        data[o + 3] = Math.round(s[3] + data[o + 3] * (1 - alpha));
      }
    }
  };
  draw(a, 0, 0);
  draw(b, a.width + 8, 0);
  const out = { width, height, data };
  out.px = (x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
  return out;
}

// Nearest-neighbour stretch to sample x sample (model of drawImage(a,0,0,128,128)).
function stretchNearest(img, sample) {
  const data = new Uint8ClampedArray(sample * sample * 4);
  for (let y = 0; y < sample; y++) {
    const sy = Math.floor((y * img.height) / sample);
    for (let x = 0; x < sample; x++) {
      const sx = Math.floor((x * img.width) / sample);
      const s = px(img, sx, sy);
      data.set(s, (y * sample + x) * 4);
    }
  }
  return data;
}

// Verbatim averaging loop from images-extras.ts:601-606 (R,G,B only; alpha never read).
function meanDiffFromSamples(da, db, sample) {
  let sum = 0;
  for (let i = 0; i < da.length; i += 4) sum += (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
  return sum / (sample * sample);
}
function metaFor(meanDiff) {
  return `Side-by-side comparison · average per-channel difference ${meanDiff.toFixed(1)} / 255 (${((meanDiff / 255) * 100).toFixed(1)}%).`;
}
function sampleMean(a, b) {
  const sample = 128;
  return meanDiffFromSamples(stretchNearest(a, sample), stretchNearest(b, sample), sample);
}
// Direct native-resolution mean (same-size buffers only): the per-position arithmetic
// the worked example teaches, before any 128 stretch.
function nativeMean(a, b) {
  if (a.width !== b.width || a.height !== b.height) return null;
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 4) sum += (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2])) / 3;
  return sum / (a.width * a.height);
}
function perPixelTable(a, b) {
  const rows = [];
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const pa = px(a, x, y);
      const pb = px(b, x, y);
      const d = (Math.abs(pa[0] - pb[0]) + Math.abs(pa[1] - pb[1]) + Math.abs(pa[2] - pb[2])) / 3;
      rows.push({ x, y, first: pa, second: pb, perPixelAverage: d });
    }
  }
  return rows;
}

// ---------- fixtures ----------
const beforePixels = (x, y) => [
  [[0, 0, 0, 255], [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]],
  [[255, 255, 255, 255], [128, 128, 128, 255], [255, 255, 0, 255], [0, 255, 255, 255]],
][y][x];

const before = makeImage(4, 2, beforePixels);
// Single-pixel difference: (2,0) green (0,255,0) -> yellow (255,255,0); only R moves (+255).
const after = makeImage(4, 2, (x, y) => (x === 2 && y === 0 ? [255, 255, 0, 255] : beforePixels(x, y)));
// Alpha-only difference: same RGB everywhere, (1,0) alpha 255 -> 0.
const alphaAfter = makeImage(4, 2, (x, y) => {
  const p = beforePixels(x, y);
  return x === 1 && y === 0 ? [p[0], p[1], p[2], 0] : p;
});
const small = makeImage(2, 1, (x) => [[255, 128, 0, 255], [0, 128, 255, 255]][x]);
const solidBlack = makeImage(4, 2, () => [0, 0, 0, 255]);
const solidWhite = makeImage(4, 2, () => [255, 255, 255, 255]);

const fixtures = [
  { name: 'before-4x2.png', img: before },
  { name: 'after-4x2.png', img: after },
  { name: 'alpha-after-4x2.png', img: alphaAfter },
  { name: 'small-2x1.png', img: small },
  { name: 'solid-black-4x2.png', img: solidBlack },
  { name: 'solid-white-4x2.png', img: solidWhite },
];
const fixtureInfo = fixtures.map(({ name, img }) => {
  const bytes = encodePng(img.width, img.height, img.data);
  writeFileSync(resolve(outDir, name), bytes);
  return { file: name, width: img.width, height: img.height, bytes: bytes.length, pixels: img.pixels };
});

// ---------- cases ----------
function compareCase(name, description, a, b, aFile, bFile) {
  const out = sideBySide(a, b);
  const sample = sampleMean(a, b);
  return {
    name,
    description,
    inputs: [aFile, bFile],
    sizes: [{ width: a.width, height: a.height }, { width: b.width, height: b.height }],
    output: { file: 'image-compare.png', width: out.width, height: out.height },
    nativeMeanDiff: nativeMean(a, b),
    sample128NearestMeanDiff: sample,
    metaSampleModel: metaFor(sample),
    pixels: {
      firstAt00: out.px(0, 0),
      gapLeft: out.px(a.width, 0),
      gapRight: out.px(a.width + 7, 0),
      secondAtOffset: out.px(a.width + 8, 0),
      secondBottomRight: out.px(out.width - 1, out.height - 1),
    },
  };
}

const singlePixel = compareCase(
  'single-pixel-difference',
  'before-4x2 vs after-4x2: only pixel (2,0) differs, green (0,255,0,255) -> yellow (255,255,0,255). Per-pixel average 85 there, 0 elsewhere; native mean 85/8 = 10.625.',
  before, after, 'before-4x2.png', 'after-4x2.png',
);
singlePixel.perPixel = perPixelTable(before, after);
singlePixel.differingPixel = { x: 2, y: 0, first: [0, 255, 0, 255], second: [255, 255, 0, 255], channelDiffs: [255, 0, 0], perPixelAverage: 85 };

const identical = compareCase(
  'identical-images',
  'solid-black-4x2 vs itself: every channel diff 0.',
  solidBlack, solidBlack, 'solid-black-4x2.png', 'solid-black-4x2.png',
);

const uniformOpposite = compareCase(
  'uniform-opposite',
  'solid-black-4x2 vs solid-white-4x2: every pixel diff 255 per channel. Uniform fields survive any scaling, so the live meta is exactly 255.0 / 255 (100.0%).',
  solidBlack, solidWhite, 'solid-black-4x2.png', 'solid-white-4x2.png',
);

const mismatch = compareCase(
  'size-mismatch',
  'before-4x2 (first) vs small-2x1 (second): main canvas 14x2, second drawn at (12,0) at natural size, row 1 under the second image stays background rgb(5,28,44). No scaling, cropping or refusal in the main canvas. The 128 sample stretches both to a square, so the numeric mean compares stretched copies.',
  before, small, 'before-4x2.png', 'small-2x1.png',
);
mismatch.pixels.belowSecond = mismatch && sideBySide(before, small).px(12, 1);
mismatch.pixels.belowSecondRight = sideBySide(before, small).px(13, 1);
mismatch.uncoveredBackground = [[12, 1], [13, 1]];

const alphaCase = compareCase(
  'alpha-only-difference',
  'before-4x2 vs alpha-after-4x2: RGB identical everywhere; pixel (1,0) alpha 255 -> 0. The averaging loop reads only channels 0,1,2, so on raw buffers it contributes 0. In the side-by-side canvas the transparent pixel composites over the #051c2c background.',
  before, alphaAfter, 'before-4x2.png', 'alpha-after-4x2.png',
);
const alphaOut = sideBySide(before, alphaAfter);
alphaCase.pixels.firstAlphaPixel = alphaOut.px(1, 0); // first image (1,0), opaque red
alphaCase.pixels.secondTransparentPixel = alphaOut.px(13, 0); // second image (1,0) at x=4+8+1, alpha 0 over bg

const cases = {
  tool: 'image-compare',
  source: 'src/tools/suite/images-extras.ts slug image-compare (lines 582-610); registry src/tools/suite/registry.ts:3846',
  refusal: 'Choose two images to compare (first two are used).',
  background: '#051c2c rgb(5,28,44,255)',
  gapPx: 8,
  fixtures: fixtureInfo,
  cases: [identical, singlePixel, uniformOpposite, mismatch, alphaCase],
  notes: [
    'Registry description says "slider or difference view", but the processor has no slider control and no difference image: only a side-by-side PNG download plus a numeric average in the meta line.',
    'Sample mean uses drawImage stretched to 128x128 for both images regardless of aspect ratio; probe models it with nearest-neighbour replication (exact for uniform fields).',
    'Meta percent is meanDiff/255*100 rounded to 1 decimal, not a share of changed pixels.',
  ],
};

writeFileSync(resolve(outDir, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
for (const c of cases.cases) {
  console.log(`${c.name}: output ${c.output.width}x${c.output.height} nativeMean=${c.nativeMeanDiff} sample128Mean=${c.sample128NearestMeanDiff} meta="${c.metaSampleModel}"`);
}
console.log('fixtures:', fixtureInfo.map((f) => `${f.file} ${f.width}x${f.height} ${f.bytes}B`).join(', '));
console.log('alpha secondTransparentPixel:', alphaCase.pixels.secondTransparentPixel);
console.log('mismatch belowSecond:', mismatch.pixels.belowSecond, mismatch.pixels.belowSecondRight);
