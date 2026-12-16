// Probe for the hue-shift tool (slug 'hue-shift', /image-tools/hue-shift/).
//
// REAL engine (from this repo, src/tools/suite/images-extras.ts:877-885):
//   const deg = Math.round(num('degrees', 90));
//   ctx.filter = `hue-rotate(${deg}deg)`; ctx.drawImage(bitmap, 0, 0);
// There is no Magick WASM -hue-rotate and no custom matrix in the tool: the
// only per-pixel maths is whatever the browser's canvas filter does with that
// string. The documented maths for CSS hue-rotate() is the SVG feColorMatrix
// "hueRotate" matrix (CSS Filter Effects Module Level 1; MDN hue-rotate()
// page: "specified as a matrix operation on the RGB color... may not preserve
// the saturation or lightness... especially for saturated colors"). This probe
// ports THAT matrix verbatim, plus the tool's own settings handling:
//   - degrees: Number(values.degrees), fallback 90 if not finite, Math.round.
//     No clamp and no wrap in the tool; the filename keeps the raw rounded
//     value (e.g. -hue370.png, -hue-90.png). Trig makes 370 play as 10 and
//     -90 as 270 in any engine that applies the filter at all.
//   - alpha: the matrix's alpha row is identity, so alpha passes through in
//     this straight-alpha replication. (Browsers may carry premultiplied
//     values internally; the probe claims alpha only as the matrix identity,
//     and the landing/spec treat semi-transparent RGB as approximate +-2.)
//   - output: singleOutput() encodes PNG always (mime default 'image/png'),
//     same canvas size as the decoded bitmap, meta `${filename} (W x H).`.
//
// Hand-derived expectations (worked before running): with c=cos, s=sin the
// rows at key angles collapse to exact decimals:
//   +90 (c=0,s=1):  R=[0,0,1]        G=[0.356,0.855,-0.211]  B=[-0.574,1.430,0.144]
//   -90 (c=0,s=-1): R=[0.426,1.430,-0.856] G=[0.070,0.575,0.355] B=[1,0,0]
//   180 (c=-1,s=0): R=[-0.574,1.430,0.144] G=[0.426,0.430,0.144] B=[0.426,1.430,-0.856]
//   0/360: identity. Every row sums to 1 at every angle => any grey is fixed.
// Red (255,0,0): +90 -> (0, 0.356*255=90.78->91, neg->0) = (0,91,0);
//   +180 -> (neg, 0.426*255=108.63->109, 109) = (0,109,109), NOT HSL cyan
//   (0,255,255); -90 -> (109, 0.070*255=17.85->18, 255) = (109,18,255);
//   +10 (and 370) -> (0.951*255=242.52->243, 0.028*255=7.16->7, neg) = (243,7,0);
//   +120 (c=-1/2,s=0.866) -> (neg, 0.443*255=113.05->113, neg) = (0,113,0),
//   NOT HSL green (0,255,0).
// Green (0,255,0): +90 -> (0, 0.855*255=218.03->218, 1.430*255 clamp 255);
//   +180 -> (255, 110, 255); -90 -> (255, 147, 0).
// Blue (0,0,255): +90 -> (255, neg->0, 0.144*255=36.72->37) = (255,0,37);
//   +180 -> (37,37,0); -90 -> (0, 0.355*255=90.53->91, 0) = (0,91,0).
// Rust (200,120,60) +90: R=60; G=0.356*200+0.855*120-0.211*60=161.14->161;
//   B=-0.574*200+1.430*120+0.144*60=65.44->65. +180: (65,145,205) similarly.
// Orange (255,128,0) +90: (0, 200.22->200, 36.67->37) = (0,200,37).
// Grey (128,128,128): row sums 1 => unchanged at every angle.
// Alpha (255,0,0,128) +90 straight replication: (0,91,0,128).
// Fractional input 90.6: Math.round -> 91 (filename -hue91.png).
// An independent HSL-rotation comparison is included only to pin, as
// assertions, how far the matrix result sits from a true HSL hue turn.

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const probeDir = dirname(fileURLToPath(import.meta.url));
const root = join(probeDir, '..', '..');
const outDir = join(root, 'tests', 'fixtures', 'examples', 'hue-shift');
mkdirSync(outDir, { recursive: true });

// Tool settings handling, ported from images-extras.ts:296-299 + 879.
function toolDegrees(value) {
  const v = Number(value);
  return Math.round(Number.isFinite(v) ? v : 90);
}

// Documented CSS hue-rotate() matrix (feColorMatrix hueRotate), straight alpha.
function hueRotateMatrix(r, g, b, a, degrees) {
  const rad = (degrees * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const clampRound = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return [
    clampRound((0.213 + c * 0.787 - s * 0.213) * r + (0.715 - c * 0.715 - s * 0.715) * g + (0.072 - c * 0.072 + s * 0.928) * b),
    clampRound((0.213 - c * 0.213 + s * 0.143) * r + (0.715 + c * 0.285 + s * 0.14) * g + (0.072 - c * 0.072 - s * 0.283) * b),
    clampRound((0.213 - c * 0.213 - s * 0.787) * r + (0.715 - c * 0.715 + s * 0.715) * g + (0.072 + c * 0.928 + s * 0.072) * b),
    a,
  ];
}

// Reference HSL rotation (NOT what the tool does) for the contrast asserts.
function hslRotate(r, g, b, degrees) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), d = max - min;
  const l = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  h = (((h + degrees) % 360) + 360) % 360;
  const chroma = (1 - Math.abs(2 * l - 1)) * sat;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - chroma / 2;
  let rgb;
  if (h < 60) rgb = [chroma, x, 0];
  else if (h < 120) rgb = [x, chroma, 0];
  else if (h < 180) rgb = [0, chroma, x];
  else if (h < 240) rgb = [0, x, chroma];
  else if (h < 300) rgb = [x, 0, chroma];
  else rgb = [chroma, 0, x];
  return rgb.map((v) => Math.round((v + m) * 255));
}

const CASES = [
  // name, input RGBA, degreesInput, hand-derived expected output RGBA
  ['red +0 identity', [255, 0, 0, 255], 0, [255, 0, 0, 255]],
  ['red +360 identity', [255, 0, 0, 255], 360, [255, 0, 0, 255]],
  ['red +90', [255, 0, 0, 255], 90, [0, 91, 0, 255]],
  ['red +180 (matrix, not HSL cyan)', [255, 0, 0, 255], 180, [0, 109, 109, 255]],
  ['red -90', [255, 0, 0, 255], -90, [109, 18, 255, 255]],
  ['red +120 (matrix, not HSL green)', [255, 0, 0, 255], 120, [0, 113, 0, 255]],
  ['red +370 wraps as +10', [255, 0, 0, 255], 370, [243, 7, 0, 255]],
  ['red +10', [255, 0, 0, 255], 10, [243, 7, 0, 255]],
  ['red fractional 90.6 rounds to 91', [255, 0, 0, 255], 90.6, [0, 92, 0, 255]],
  ['green +90', [0, 255, 0, 255], 90, [0, 218, 255, 255]],
  ['green +180', [0, 255, 0, 255], 180, [255, 110, 255, 255]],
  ['green -90', [0, 255, 0, 255], -90, [255, 147, 0, 255]],
  ['blue +90', [0, 0, 255, 255], 90, [255, 0, 37, 255]],
  ['blue +180', [0, 0, 255, 255], 180, [37, 37, 0, 255]],
  ['blue -90', [0, 0, 255, 255], -90, [0, 91, 0, 255]],
  ['grey128 +90 fixed', [128, 128, 128, 255], 90, [128, 128, 128, 255]],
  ['grey128 +180 fixed', [128, 128, 128, 255], 180, [128, 128, 128, 255]],
  ['grey128 -57 fixed', [128, 128, 128, 255], -57, [128, 128, 128, 255]],
  ['black +90 fixed', [0, 0, 0, 255], 90, [0, 0, 0, 255]],
  ['white +180 fixed', [255, 255, 255, 255], 180, [255, 255, 255, 255]],
  ['rust muted +90', [200, 120, 60, 255], 90, [60, 161, 65, 255]],
  ['rust muted +180', [200, 120, 60, 255], 180, [65, 145, 205, 255]],
  ['orange +90', [255, 128, 0, 255], 90, [0, 200, 37, 255]],
  ['orange +180', [255, 128, 0, 255], 180, [37, 164, 255, 255]],
  ['alpha red +90 straight replication', [255, 0, 0, 128], 90, [0, 91, 0, 128]],
  ['alpha red +180 straight replication', [255, 0, 0, 128], 180, [0, 109, 109, 128]],
];

const results = [];
let failures = 0;
for (const [name, input, degreesInput, expected] of CASES) {
  const used = toolDegrees(degreesInput);
  const output = hueRotateMatrix(input[0], input[1], input[2], input[3], used);
  const ok = JSON.stringify(output) === JSON.stringify(expected);
  if (!ok) failures += 1;
  results.push({ name, input, degreesInput, degreesUsed: used, expected, output, ok });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: degInput=${degreesInput} used=${used} in=${input} out=${output} expected=${expected}`);
}

// Periodicity / wrap assertions (tool does not wrap; trig does).
const wrapPairs = [
  ['red 370 == red 10', [255, 0, 0], 370, 10],
  ['red -90 == red 270', [255, 0, 0], -90, 270],
  ['rust 450 == rust 90', [200, 120, 60], 450, 90],
];
for (const [name, rgb, d1, d2] of wrapPairs) {
  const a = hueRotateMatrix(...rgb, 255, toolDegrees(d1));
  const b = hueRotateMatrix(...rgb, 255, toolDegrees(d2));
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} wrap ${name}: ${d1}->${a} ${d2}->${b}`);
}

// HSL contrast assertions: a true HSL hue turn differs from the matrix.
const hslChecks = [
  ['HSL red +180 is cyan', [255, 0, 0], 180, [0, 255, 255]],
  ['HSL red +90 is chartreuse', [255, 0, 0], 90, [128, 255, 0]],
  ['HSL red +120 is green', [255, 0, 0], 120, [0, 255, 0]],
];
for (const [name, rgb, deg, expected] of hslChecks) {
  const out = hslRotate(...rgb, deg);
  const ok = JSON.stringify(out) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: hsl=${out} expected=${expected}`);
}

// Grey invariance sweep: row sums are 1, so every grey survives every angle.
for (const deg of [0, 37, 90, 180, 271, -123]) {
  const out = hueRotateMatrix(200, 200, 200, 255, deg);
  const ok = JSON.stringify(out) === JSON.stringify([200, 200, 200, 255]);
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} grey200 at ${deg}: ${out}`);
}

if (failures) {
  console.error(`\n${failures} probe assertion(s) failed`);
  process.exit(1);
}

// ---- Fixture PNG: 540x60, nine opaque-ish 60px blocks (last is alpha red). ----
const BLOCKS = [
  ['black', [0, 0, 0, 255]],
  ['red', [255, 0, 0, 255]],
  ['green', [0, 255, 0, 255]],
  ['blue', [0, 0, 255, 255]],
  ['gray128', [128, 128, 128, 255]],
  ['rust', [200, 120, 60, 255]],
  ['orange', [255, 128, 0, 255]],
  ['white', [255, 255, 255, 255]],
  ['alphaRed', [255, 0, 0, 128]],
];
const W = BLOCKS.length * 60;
const H = 60;
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y += 1) {
  const rowStart = y * (1 + W * 4);
  raw[rowStart] = 0; // filter: none
  for (let x = 0; x < W; x += 1) {
    const px = BLOCKS[Math.floor(x / 60)][1];
    const o = rowStart + 1 + x * 4;
    raw[o] = px[0]; raw[o + 1] = px[1]; raw[o + 2] = px[2]; raw[o + 3] = px[3];
  }
}
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // colour type RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const pngPath = join(outDir, 'swatches.png');
writeFileSync(pngPath, png);
console.log(`\nfixture ${pngPath} ${W}x${H} ${png.length} bytes, blocks=${BLOCKS.map((b) => b[0]).join(',')}`);

writeFileSync(join(outDir, 'cases.json'), JSON.stringify({
  engine: "canvas ctx.filter = `hue-rotate(${deg}deg)` in src/tools/suite/images-extras.ts:877-885; probe replicates the documented CSS/SVG hueRotate matrix on straight RGBA, alpha identity",
  degreesHandling: 'Math.round(Number(degrees)) with fallback 90 when not finite; no clamp/wrap in tool (filename uses raw rounded value); matrix trig is periodic so 370 plays as 10 and -90 as 270 where the filter is applied',
  output: 'always PNG via singleOutput (image/png), same size as decoded bitmap; meta `${filename} (W x H).`; animated input is drawn once as one bitmap',
  cases: results,
  fixture: { file: 'swatches.png', width: W, height: H, blocks: BLOCKS.map(([name, rgba], i) => ({ name, rgba, centreX: i * 60 + 30, centreY: 30 })) },
  hslContrast: hslChecks.map(([name, rgb, deg, expected]) => ({ name, input: rgb, degrees: deg, hslOutput: expected })),
}, null, 2) + '\n');
console.log(`cases.json written (${results.length} cases)`);
console.log('ALL PROBE ASSERTIONS PASSED');
