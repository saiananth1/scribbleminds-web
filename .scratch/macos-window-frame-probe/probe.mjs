// Mirror of macos-window-frame in src/tools/suite/images-extras.ts:667-728 (registry
// src/tools/suite/registry.ts:3866 — file field 12-extension accept + text field
// `title` with no initial, liveRun:false):
//   pad = 28; barH = 44 (not laptop-mockup); extraW = 56; extraH = 28*2 + 44 = 100
//   canvas = makeCanvas(bitmap.width + 56, bitmap.height + 100); cleared transparent
//   base: roundRect(0, 0, W, H, 14) fill #ececf1, then clip to that roundRect
//   bar paint: fillRect(0, 0, canvas.width, barH + pad * 0) = top 44 rows fill #e6e6eb
//   image: drawImage(bitmap, 28, 72) — natural size, no dw/dh, no crop/fit/stretch
//   stroke: strokeRect(0.5, 0.5, W-1, H-1) rgba(15,23,42,0.18), square corners, after restore()
//   lights (mac only): centres (42,58) #ff5f57, (68,58) #febc2e, (94,58) #28c840,
//     radius 7, x = pad + 14 + i*26, y = pad + barH/2 + 8 = 58
//   title: fillText(title, canvas.width/2, pad + barH/2 + 18 = 68) only when title is
//     non-empty; font '500 17px sans-serif', fill #27272a, textAlign center, no trimming,
//     no maxWidth/truncation — a long title is centred and runs past the edges.
//   PNG named `${stemOf(file)}-macos-window-frame.png`; meta "macOS window frame rendered."
//   makeCanvas cap (images-extras.ts:4-8): output W*H > 40,000,000 -> refusal
// Sharp/SVG rendering stands in for Canvas2D fills. Flat interior pixels (light centres,
// block centres, pad/bar strips) should match exactly; antialiased rounded corners and
// glyph shapes may differ between renderers, so corner samples sit clear of both the
// radius-14 rim and the 1px square stroke, and title pixels are counted loosely only
// (geometry is asserted; glyph rendering is not). The fixture PNG is hand-encoded below
// (zlib + CRC32, filter-0 scanlines), not produced by sharp, so its bytes are
// renderer-independent.
import sharp from 'sharp';
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixtureDir = path.join(root, 'tests/fixtures/examples/macos-window-frame');

const W = 200, H = 120;
const PAD = 28, BAR_H = 44;
const EXTRA_W = PAD * 2;        // 56
const EXTRA_H = PAD * 2 + BAR_H; // 100
const OUT_W = W + EXTRA_W; // 256
const OUT_H = H + EXTRA_H; // 220
const IMG_X = PAD, IMG_Y = PAD + BAR_H; // (28, 72)
const BASE = '#ececf1'; // [236,236,241]
const BAR = '#e6e6eb';  // [230,230,235]
const TITLE_COLOR = '#27272a'; // [39,39,42]
const LIGHTS = [
  { color: '#ff5f57', rgb: [255, 95, 87] },   // [255,95,87]
  { color: '#febc2e', rgb: [254, 188, 46] },  // [254,188,46]
  { color: '#28c840', rgb: [40, 200, 64] },   // [40,200,64]
];
const LIGHT_R = 7;
const LIGHT_CENTERS = LIGHTS.map((_, i) => [PAD + 14 + i * 26, PAD + BAR_H / 2 + 8]); // (42,58) (68,58) (94,58)
const TITLE_BASELINE_Y = PAD + BAR_H / 2 + 18; // 68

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

// --- Compose replication in sharp/SVG (no title by default) ---
function escapeXmlText(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
async function compose(sourceBuf, w, h, title = '') {
  const outW = w + EXTRA_W, outH = h + EXTRA_H;
  const circles = LIGHT_CENTERS.map(([cx, cy], i) =>
    `<circle cx="${cx}" cy="${cy}" r="${LIGHT_R}" fill="${LIGHTS[i].color}"/>`).join('');
  const titleEl = title
    ? `<text x="${outW / 2}" y="${TITLE_BASELINE_Y}" text-anchor="middle" font-family="sans-serif" font-size="17" font-weight="500" fill="${TITLE_COLOR}">${escapeXmlText(title)}</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}">`
    + `<clipPath id="win"><rect x="0" y="0" width="${outW}" height="${outH}" rx="14"/></clipPath>`
    + `<g clip-path="url(#win)"><rect x="0" y="0" width="${outW}" height="${outH}" fill="${BASE}"/>`
    + `<rect x="0" y="0" width="${outW}" height="${BAR_H}" fill="${BAR}"/></g>`
    + `<rect x="0.5" y="0.5" width="${outW - 1}" height="${outH - 1}" fill="none" stroke="rgba(15,23,42,0.18)"/>`
    + circles + titleEl + '</svg>';
  return sharp({ create: { width: outW, height: outH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: Buffer.from(svg), left: 0, top: 0 },
      { input: sourceBuf, left: IMG_X, top: IMG_Y },
    ]).png().toBuffer();
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}
async function titleDarkCount(buffer) {
  // Count near-#27272a pixels in the title band rows 44..72, right of the lights.
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let y = BAR_H; y < IMG_Y; y++) for (let x = 110; x < info.width; x++) {
    const o = (y * info.width + x) * 4;
    if (Math.abs(data[o] - 39) <= 12 && Math.abs(data[o + 1] - 39) <= 12 && Math.abs(data[o + 2] - 42) <= 12 && data[o + 3] === 255) count++;
  }
  return count;
}
let failures = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: got ${JSON.stringify(actual)} expected ${JSON.stringify(expected)}`);
  if (!ok) failures++;
}

// Expected samples: every point is a light/block centre or a flat strip centre, clear of
// antialiased edges. Base #ececf1 fills the whole canvas inside r14; bar paint #e6e6eb
// covers only rows 0..43; rows 44..71 (where lights at y=58 and the title baseline 68
// sit) stay base colour. Image: x 28..227, y 72..191.
const SAMPLES = [
  { label: 'canvas corner (2,2) transparent outside r14, clear of stroke', x: 2, y: 2, expected: [0, 0, 0, 0] },
  { label: 'canvas corner (253,2) transparent outside r14, clear of stroke', x: 253, y: 2, expected: [0, 0, 0, 0] },
  { label: 'canvas corner (2,217) transparent outside r14, clear of stroke', x: 2, y: 217, expected: [0, 0, 0, 0] },
  { label: 'canvas corner (253,217) transparent outside r14, clear of stroke', x: 253, y: 217, expected: [0, 0, 0, 0] },
  { label: 'top bar paint centre (128,10) #e6e6eb', x: 128, y: 10, expected: [230, 230, 235, 255] },
  { label: 'top bar paint right (200,10) #e6e6eb', x: 200, y: 10, expected: [230, 230, 235, 255] },
  { label: 'pad strip below bar paint (128,50) #ececf1', x: 128, y: 50, expected: [236, 236, 241, 255] },
  { label: 'pad strip left of red light (20,58) #ececf1', x: 20, y: 58, expected: [236, 236, 241, 255] },
  { label: 'red light centre (42,58) #ff5f57', x: 42, y: 58, expected: [255, 95, 87, 255] },
  { label: 'yellow light centre (68,58) #febc2e', x: 68, y: 58, expected: [254, 188, 46, 255] },
  { label: 'green light centre (94,58) #28c840', x: 94, y: 58, expected: [40, 200, 64, 255] },
  { label: 'gap red-yellow (55,58) #ececf1', x: 55, y: 58, expected: [236, 236, 241, 255] },
  { label: 'gap yellow-green (81,58) #ececf1', x: 81, y: 58, expected: [236, 236, 241, 255] },
  { label: 'right of green light (110,58) #ececf1', x: 110, y: 58, expected: [236, 236, 241, 255] },
  { label: 'left pad strip (14,130) #ececf1', x: 14, y: 130, expected: [236, 236, 241, 255] },
  { label: 'right pad strip (242,130) #ececf1', x: 242, y: 130, expected: [236, 236, 241, 255] },
  { label: 'bottom pad strip (128,205) #ececf1', x: 128, y: 205, expected: [236, 236, 241, 255] },
  { label: 'image corner src(0,0)->(28,72) red', x: 28, y: 72, expected: [255, 0, 0, 255] },
  { label: 'red block centre src(49,59)->(77,131)', x: 77, y: 131, expected: [255, 0, 0, 255] },
  { label: 'blue block centre src(149,59)->(177,131)', x: 177, y: 131, expected: [0, 0, 255, 255] },
  { label: 'image corner src(199,119)->(227,191) blue', x: 227, y: 191, expected: [0, 0, 255, 255] },
];

const framed = await compose(shot, W, H);
const meta = await sharp(framed).metadata();
console.log(`framed: ${meta.format} ${meta.width}x${meta.height} (${OUT_W}x${OUT_H} expected)`);
check('dims', [meta.width, meta.height], [OUT_W, OUT_H]);
for (const s of SAMPLES) check(s.label, await pixel(framed, s.x, s.y), s.expected);

// --- Title: geometry only. Glyph pixels counted loosely, never asserted exactly here;
// the live spec asserts title-colour presence in rows 44..72 loosely and its absence
// in the no-title run. ---
const titled = await compose(shot, W, H, 'Document');
console.log(`title-dark pixels in band (info only): with-title=${await titleDarkCount(titled)} without=${await titleDarkCount(framed)}`);
check('with-title light centres unchanged', await pixel(titled, 42, 58), [255, 95, 87, 255]);

// --- Transparent source pixel: base painted first shows through ---
const clearRaw = Buffer.alloc(8 * 8 * 4); // all zero = fully transparent
const clearShot = encodePng(8, 8, clearRaw);
const clearFramed = await compose(clearShot, 8, 8);
check('transparent src at (31,75) shows base #ececf1', await pixel(clearFramed, 31, 75), [236, 236, 241, 255]);
check('clear canvas corner (2,2) transparent', await pixel(clearFramed, 2, 2), [0, 0, 0, 0]);

// --- Arithmetic quoted in landing ---
const out1440 = [1440 + EXTRA_W, 900 + EXTRA_H];
console.log(`1440x900 -> ${out1440[0]}x${out1440[1]} = ${out1440[0] * out1440[1]} px`);
for (const n of [6300]) {
  const ow = n + EXTRA_W, oh = n + EXTRA_H;
  console.log(`square ${n}x${n} source=${n * n}; output ${ow}x${oh}=${ow * oh}`);
}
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
    file: 'screenshot-macos-window-frame.png', width: OUT_W, height: OUT_H,
    meta: 'macOS window frame rendered.',
    formula: '(width + 56) × (height + 100)',
  },
  geometry: {
    canvasExtraWidth: EXTRA_W, canvasExtraHeight: EXTRA_H,
    pad: PAD, barH: BAR_H, imageOrigin: [IMG_X, IMG_Y],
    base: { x: 0, y: 0, width: OUT_W, height: OUT_H, radius: 14, color: BASE },
    barPaint: { width: OUT_W, height: BAR_H, color: BAR, note: 'fillRect(0, 0, canvas.width, barH + pad * 0): only the top 44 rows darken to #e6e6eb; rows 44..71 stay base #ececf1' },
    stroke: { inset: 0.5, color: 'rgba(15,23,42,0.18)', note: 'strokeRect(0.5, 0.5, W-1, H-1) square corners drawn after the rounded clip is restored' },
    trafficLights: {
      centers: LIGHT_CENTERS, radius: LIGHT_R, stepX: 26,
      colors: LIGHTS.map((l) => l.color),
      note: 'centre y = pad + barH/2 + 8 = 58, i.e. in the #ececf1 pad strip below the 44px bar paint, not centred in it',
    },
    title: {
      text: 'Document', color: TITLE_COLOR, font: '500 17px sans-serif',
      centerX: 'canvas.width / 2', baselineY: TITLE_BASELINE_Y,
      onlyWhenNonEmpty: true, truncation: 'none — no trim, no maxWidth; long titles run past both edges',
      band: { x0: 110, y0: BAR_H, y1: IMG_Y, note: 'rows 44..71 right of the lights; with-title run must contain near-#27272a pixels there, no-title run none (asserted loosely in the live spec)' },
    },
    example1440x900: { width: out1440[0], height: out1440[1], pixels: out1440[0] * out1440[1] },
    capSquare: { side: best, width: best + EXTRA_W, height: best + EXTRA_H, pixels: (best + EXTRA_W) * (best + EXTRA_H) },
    capSquareNext: { side: best + 1, width: best + 1 + EXTRA_W, height: best + 1 + EXTRA_H, pixels: (best + 1 + EXTRA_W) * (best + 1 + EXTRA_H) },
  },
  samples: SAMPLES,
};
await writeFile(path.join(fixtureDir, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
console.log(`wrote cases.json (${SAMPLES.length} samples)`);
if (failures) { console.log(`probe done WITH ${failures} FAILURES`); process.exitCode = 1; } else console.log('probe done OK');
