// Mirror of laptop-mockup in src/tools/suite/images-extras.ts:667-728 (registry
// src/tools/suite/registry.ts:3868 — single file field, 12-extension accept, liveRun:false):
//   barH = 18; extraW = 64; extraH = 92
//   canvas = makeCanvas(bitmap.width + 64, bitmap.height + 92); cleared transparent
//   bezel: roundRect(22, 2, W+20, H+26, 18) fill #1f2937        (screenX=32, screenY=10)
//   image: drawImage(bitmap, 32, 18) — natural size, no dw/dh, no crop/fit/stretch
//   base:  roundRect(-12, H+32, W+88, 26, [6,6,18,18]) fill #374151
//   PNG named `${stemOf(file)}-laptop-mockup.png`; meta "Laptop mockup rendered."
//   makeCanvas cap (images-extras.ts:4-8): output W*H > 40,000,000 -> refusal
// Sharp/SVG rendering stands in for Canvas2D fills. Flat interior pixels (block/strip
// centres) should match exactly; antialiased rounded corners may differ between renderers,
// so no corner-rim pixel is asserted. The fixture PNG is hand-encoded below (zlib + CRC32,
// filter-0 scanlines), not produced by sharp, so its bytes are renderer-independent.
import sharp from 'sharp';
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixtureDir = path.join(root, 'tests/fixtures/examples/laptop-mockup');

const W = 200, H = 120;
const EXTRA_W = 64, EXTRA_H = 92, BAR_H = 18;
const SCREEN_X = 32, SCREEN_Y = 10;
const OUT_W = W + EXTRA_W; // 264
const OUT_H = H + EXTRA_H; // 212
const BEZEL = '#1f2937'; // [31,41,55]
const BASE = '#374151';  // [55,65,81]

// --- Hand-rolled PNG encoder: IHDR + IDAT(deflate, filter 0) + IEND ---
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const scan = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    scan[y * (width * 4 + 1)] = 0;
    rgba.copy(scan, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(scan, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Fixture: 200x120, left half red / right half blue ---
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  raw.set(x < 100 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * W + x) * 4);
}
const shot = encodePng(W, H, raw);
await mkdir(fixtureDir, { recursive: true });
await writeFile(path.join(fixtureDir, 'screenshot.png'), shot);
const fixtureBytes = (await stat(path.join(fixtureDir, 'screenshot.png'))).size;
console.log(`fixture screenshot.png: ${W}x${H} ${fixtureBytes} bytes (hand-encoded)`);

// --- Compose replication in sharp/SVG ---
function basePath(w, h) {
  // roundRect(-12, h+32, w+88, 26, radii [TL6,TR6,BR18,BL18]) as an SVG path
  const x = -12, y = h + 32, rw = w + 88, rh = 26, r1 = 6, r2 = 18;
  return `M${x + r1},${y} H${x + rw - r1} Q${x + rw},${y} ${x + rw},${y + r1} `
    + `V${y + rh - r2} Q${x + rw},${y + rh} ${x + rw - r2},${y + rh} `
    + `H${x + r2} Q${x},${y + rh} ${x},${y + rh - r2} V${y + r1} Q${x},${y} ${x + r1},${y}`;
}
async function compose(sourceBuf, w, h) {
  const outW = w + EXTRA_W, outH = h + EXTRA_H;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}">`
    + `<rect x="22" y="2" width="${w + 20}" height="${h + BAR_H + 8}" rx="18" fill="${BEZEL}"/>`
    + `<path d="${basePath(w, h)}" fill="${BASE}"/>`
    + '</svg>';
  return sharp({ create: { width: outW, height: outH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: Buffer.from(svg), left: 0, top: 0 },
      { input: sourceBuf, left: SCREEN_X, top: SCREEN_Y + 8 },
    ]).png().toBuffer();
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}
let failures = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: got ${JSON.stringify(actual)} expected ${JSON.stringify(expected)}`);
  if (!ok) failures++;
}

// Expected samples: every point is a block/strip centre, clear of antialiased edges.
// Bezel: x 22..(W+41), y 2..(H+27); image: x 32..231, y 18..137; base: y H+32..H+57 (152..177).
const SAMPLES = [
  { label: 'canvas corner (0,0) transparent', x: 0, y: 0, expected: [0, 0, 0, 0] },
  { label: 'top margin centre (132,0) transparent', x: 132, y: 0, expected: [0, 0, 0, 0] },
  { label: 'top bezel strip centre (132,10) #1f2937', x: 132, y: 10, expected: [31, 41, 55, 255] },
  { label: 'left bezel strip centre (27,78) #1f2937', x: 27, y: 78, expected: [31, 41, 55, 255] },
  { label: 'right bezel strip centre (236,78) #1f2937', x: 236, y: 78, expected: [31, 41, 55, 255] },
  { label: 'bottom bezel strip centre (132,142) #1f2937', x: 132, y: 142, expected: [31, 41, 55, 255] },
  { label: 'left of bezel (10,78) transparent', x: 10, y: 78, expected: [0, 0, 0, 0] },
  { label: 'right of bezel (252,78) transparent', x: 252, y: 78, expected: [0, 0, 0, 0] },
  { label: 'red block centre src(49,59)->(81,77)', x: 81, y: 77, expected: [255, 0, 0, 255] },
  { label: 'blue block centre src(149,59)->(181,77)', x: 181, y: 77, expected: [0, 0, 255, 255] },
  { label: 'gap lid-to-base centre (132,150) transparent', x: 132, y: 150, expected: [0, 0, 0, 0] },
  { label: 'base slab centre (132,164) #374151', x: 132, y: 164, expected: [55, 65, 81, 255] },
  { label: 'base slab left edge (2,164) #374151 base overflows canvas', x: 2, y: 164, expected: [55, 65, 81, 255] },
  { label: 'base slab right edge (261,164) #374151 base overflows canvas', x: 261, y: 164, expected: [55, 65, 81, 255] },
  { label: 'below base (132,200) transparent', x: 132, y: 200, expected: [0, 0, 0, 0] },
  { label: 'canvas bottom-right (263,211) transparent', x: 263, y: 211, expected: [0, 0, 0, 0] },
];

const framed = await compose(shot, W, H);
const meta = await sharp(framed).metadata();
console.log(`framed: ${meta.format} ${meta.width}x${meta.height} (${OUT_W}x${OUT_H} expected)`);
check('dims', [meta.width, meta.height], [OUT_W, OUT_H]);
for (const s of SAMPLES) check(s.label, await pixel(framed, s.x, s.y), s.expected);
// Corner mapping (exact for unscaled integer placement, kept as probe-only checks):
check('src (0,0)->(32,18) red', await pixel(framed, 32, 18), [255, 0, 0, 255]);
check('src (199,119)->(231,137) blue', await pixel(framed, 231, 137), [0, 0, 255, 255]);

// --- Transparent source pixel: bezel painted first shows through ---
const clearRaw = Buffer.alloc(8 * 8 * 4); // all zero = fully transparent
const clearShot = encodePng(8, 8, clearRaw);
const clearFramed = await compose(clearShot, 8, 8);
check('transparent src at (35,21) shows bezel #1f2937', await pixel(clearFramed, 35, 21), [31, 41, 55, 255]);

// --- Arithmetic quoted in landing ---
const out1440 = [1440 + EXTRA_W, 900 + EXTRA_H];
console.log(`1440x900 -> ${out1440[0]}x${out1440[1]} = ${out1440[0] * out1440[1]} px`);
for (const n of [6300, 7000]) {
  const ow = n + EXTRA_W, oh = n + EXTRA_H;
  console.log(`square ${n}x${n} source=${n * n}; output ${ow}x${oh}=${ow * oh}`);
}
console.log(`7000x6000 source=${7000 * 6000}; output ${7000 + EXTRA_W}x${6000 + EXTRA_H}=${(7000 + EXTRA_W) * (6000 + EXTRA_H)}`);
let lo = 1, hi = 10000, best = 0;
while (lo <= hi) { const m = (lo + hi) >> 1; if ((m + EXTRA_W) * (m + EXTRA_H) <= 40_000_000) { best = m; lo = m + 1; } else hi = m - 1; }
console.log(`largest square under cap: ${best}x${best} -> ${best + EXTRA_W}x${best + EXTRA_H}=${(best + EXTRA_W) * (best + EXTRA_H)}; next ${best + 1} -> ${(best + 1 + EXTRA_W) * (best + 1 + EXTRA_H)}`);

const cases = {
  fixture: {
    file: 'screenshot.png', width: W, height: H, bytes: fixtureBytes,
    inputs: [
      { x: 0, y: 0, px: [255, 0, 0, 255], note: 'top-left source corner (red half)' },
      { x: 49, y: 59, px: [255, 0, 0, 255], note: 'red block centre' },
      { x: 149, y: 59, px: [0, 0, 255, 255], note: 'blue block centre' },
      { x: 199, y: 119, px: [0, 0, 255, 255], note: 'bottom-right source corner (blue half)' },
    ],
  },
  output: {
    file: 'screenshot-laptop-mockup.png', width: OUT_W, height: OUT_H,
    meta: 'Laptop mockup rendered.',
    formula: '(width + 64) × (height + 92)',
  },
  geometry: {
    canvasExtraWidth: EXTRA_W, canvasExtraHeight: EXTRA_H, barHAccounting: BAR_H,
    imageOrigin: [SCREEN_X, SCREEN_Y + 8],
    bezel: { x: SCREEN_X - 10, y: SCREEN_Y - 8, width: W + 20, height: H + BAR_H + 8, radius: 18, color: BEZEL },
    base: { x: SCREEN_X - 44, yOffsetFromSourceHeight: 32, width: W + 88, height: 26, radii: [6, 6, 18, 18], color: BASE },
    example1440x900: { width: out1440[0], height: out1440[1], pixels: out1440[0] * out1440[1] },
    capSquare: { side: best, width: best + EXTRA_W, height: best + EXTRA_H, pixels: (best + EXTRA_W) * (best + EXTRA_H) },
    capSquareNext: { side: best + 1, width: best + 1 + EXTRA_W, height: best + 1 + EXTRA_H, pixels: (best + 1 + EXTRA_W) * (best + 1 + EXTRA_H) },
  },
  samples: SAMPLES,
};
await writeFile(path.join(fixtureDir, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
console.log(`wrote cases.json (${SAMPLES.length} samples)`);
if (failures) { console.log(`probe done WITH ${failures} FAILURES`); process.exitCode = 1; } else console.log('probe done OK');
