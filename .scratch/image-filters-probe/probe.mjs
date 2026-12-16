// Probe for the image-filters tool (slug 'image-filters', /image-tools/image-filters/).
//
// REAL engine (from this repo, src/tools/suite/images-extras.ts:842-860):
//   const preset = String(values.preset || 'noir');
//   const filters: Record<string, string> = {
//     noir:  'grayscale(1) contrast(1.25) brightness(0.92)',
//     warm:  'sepia(0.45) saturate(1.25) hue-rotate(-12deg)',
//     matte: 'contrast(0.9) brightness(1.06) saturate(0.82)',
//     vivid: 'saturate(1.7) contrast(1.15)',
//     fade:  'contrast(0.85) brightness(1.12) saturate(0.7) sepia(0.18)',
//     cool:  'saturate(1.1) hue-rotate(18deg) brightness(1.03)',
//     mono:  'grayscale(1) contrast(1.08)',
//     chrome:'saturate(0.35) contrast(1.2) brightness(1.04)',
//   };
//   ctx.filter = filters[preset] ?? filters.noir;
//   ctx.drawImage(bitmap, 0, 0); ctx.filter = 'none';
// There is no per-pixel loop, no pixel matrix and no tint/overlay drawn after
// in this tool: the only per-pixel maths is whatever the browser's canvas
// filter does with that one chained string, applied once to the whole draw.
// Output is singleOutput() (images-extras.ts:39-55): PNG always, same canvas
// size as the decoded bitmap, filename `${stem}-${preset}.png`, meta
// `${filename} (W x H).`. makeCanvas (line 8) refuses >40,000,000 px with
// 'Image exceeds the 40-megapixel browser canvas limit.'.
//
// This probe replicates the documented CSS Filter Effects math for each
// function in the coded order, on straight (non-premultiplied) RGBA values
// in 0..255, clamping to 0..255 after each function and rounding only at the
// end. Alpha rows are identity in this replication. Browsers may carry
// premultiplied values and round between stages internally, so opaque-pixel
// results can differ from a live engine by a unit or two; the landing/spec
// allow a small tolerance for that reason and claim only opaque pixels.
//
// Hand-derived anchors (computed before running, float chain, clamp per
// step, round at end):
//   grayscale(1): g = 0.2126R + 0.7152G + 0.0722B.
//   noir = then contrast(1.25): 1.25g - 31.875, then brightness(0.92) x0.92.
//     red g=54.213 -> 35.891*0.92=33.02 -> 33
//     green g=182.376 -> 196.095*0.92=180.41 -> 180
//     blue g=18.411 -> negative -> clamp 0
//     grey128 g=128 -> 128.125*0.92=117.875 -> 118
//     skin(200,150,120) g=158.464 -> 166.205*0.92=152.91 -> 153
//     black -> 0
//   mono = grayscale(1) then contrast(1.08): 1.08g - 10.2.
//     red 48.35 -> 48; green 186.77 -> 187; blue 9.68 -> 10;
//     grey 128.04 -> 128; skin 160.94 -> 161; black -> clamp 0.
//   warm = sepia(0.45) saturate(1.25) hue-rotate(-12deg), worked in the
//     landing derivation: red (221,27,52), green (99,221,11),
//     blue (0,27,181), grey128 (154,138,123), skin (225,164,133), black 0.
// The other five presets are recorded from the same replication in
// cases.json (expected = probe output, labelled as such); only the
// noir/warm/mono anchors above are hand-derived assertions.

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const probeDir = dirname(fileURLToPath(import.meta.url));
const root = join(probeDir, '..', '..');
const outDir = join(root, 'tests', 'fixtures', 'examples', 'image-filters');
mkdirSync(outDir, { recursive: true });

// Exact preset strings as coded (images-extras.ts:845-854).
const PRESETS = {
  noir: 'grayscale(1) contrast(1.25) brightness(0.92)',
  warm: 'sepia(0.45) saturate(1.25) hue-rotate(-12deg)',
  matte: 'contrast(0.9) brightness(1.06) saturate(0.82)',
  vivid: 'saturate(1.7) contrast(1.15)',
  fade: 'contrast(0.85) brightness(1.12) saturate(0.7) sepia(0.18)',
  cool: 'saturate(1.1) hue-rotate(18deg) brightness(1.03)',
  mono: 'grayscale(1) contrast(1.08)',
  chrome: 'saturate(0.35) contrast(1.2) brightness(1.04)',
};

const clamp255 = (v) => Math.max(0, Math.min(255, v));
const clampRound = (v) => Math.max(0, Math.min(255, Math.round(v)));

// Documented CSS filter functions on straight RGBA, float in 0..255,
// clamped after each function (no intermediate rounding).
function applyMatrix([r, g, b], m) {
  return [
    clamp255(m[0] * r + m[1] * g + m[2] * b),
    clamp255(m[3] * r + m[4] * g + m[5] * b),
    clamp255(m[6] * r + m[7] * g + m[8] * b),
  ];
}
function grayscaleMatrix(a) {
  const w = [0.2126, 0.7152, 0.0722];
  const rows = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) rows.push((row === col ? 1 - a : 0) + a * w[col]);
  }
  return rows;
}
function sepiaMatrix(a) {
  const s = [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131];
  return s.map((v, i) => (i % 4 === 0 ? 1 - a + a * v : a * v));
}
function saturateMatrix(s) {
  return [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
  ];
}
function hueRotateMatrix(degrees) {
  const rad = (degrees * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
}
function runChain(input, filterString) {
  let [r, g, b] = input;
  const tokens = [...filterString.matchAll(/([a-z-]+)\(([^)]+)\)/g)];
  for (const [, fn, raw] of tokens) {
    const v = Number.parseFloat(raw);
    if (fn === 'brightness') [r, g, b] = [clamp255(r * v), clamp255(g * v), clamp255(b * v)];
    else if (fn === 'contrast') {
      const off = 127.5 * (1 - v);
      [r, g, b] = [clamp255(r * v + off), clamp255(g * v + off), clamp255(b * v + off)];
    } else if (fn === 'grayscale') [r, g, b] = applyMatrix([r, g, b], grayscaleMatrix(v));
    else if (fn === 'sepia') [r, g, b] = applyMatrix([r, g, b], sepiaMatrix(v));
    else if (fn === 'saturate') [r, g, b] = applyMatrix([r, g, b], saturateMatrix(v));
    else if (fn === 'hue-rotate') [r, g, b] = applyMatrix([r, g, b], hueRotateMatrix(v));
    else throw new Error(`unhandled filter function ${fn}`);
  }
  return [clampRound(r), clampRound(g), clampRound(b), input[3]];
}
// Tool preset selection: String(values.preset || 'noir'), unknown -> noir.
function toolPreset(value) {
  const preset = String(value || 'noir');
  return PRESETS[preset] ? preset : 'noir';
}

const BLOCKS = [
  ['black', [0, 0, 0, 255]],
  ['red', [255, 0, 0, 255]],
  ['green', [0, 255, 0, 255]],
  ['blue', [0, 0, 255, 255]],
  ['grey128', [128, 128, 128, 255]],
  ['skin', [200, 150, 120, 255]],
];

// Hand-derived anchors for noir / warm / mono (see header).
const HAND = {
  noir: { black: [0, 0, 0, 255], red: [33, 33, 33, 255], green: [180, 180, 180, 255], blue: [0, 0, 0, 255], grey128: [118, 118, 118, 255], skin: [153, 153, 153, 255] },
  mono: { black: [0, 0, 0, 255], red: [48, 48, 48, 255], green: [187, 187, 187, 255], blue: [10, 10, 10, 255], grey128: [128, 128, 128, 255], skin: [161, 161, 161, 255] },
  warm: { black: [0, 0, 0, 255], red: [221, 27, 52, 255], green: [99, 221, 11, 255], blue: [0, 27, 181, 255], grey128: [154, 138, 123, 255], skin: [225, 164, 133, 255] },
};

const results = [];
let failures = 0;
for (const [preset, chain] of Object.entries(PRESETS)) {
  for (const [name, input] of BLOCKS) {
    const output = runChain(input, chain);
    const hand = HAND[preset]?.[name];
    const expected = hand ?? output;
    const ok = JSON.stringify(output) === JSON.stringify(expected);
    if (!ok) failures += 1;
    results.push({ name: `${preset} ${name}`, preset, chain, input, expected, output, ok, expectedSource: hand ? 'hand-derived' : 'probe-output' });
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${preset} ${name}: in=${input} out=${output} expected=${expected}`);
  }
}

// Tool preset fallback checks (images-extras.ts:844,856).
for (const [value, used] of [[undefined, 'noir'], ['', 'noir'], ['bogus', 'noir'], ['warm', 'warm']]) {
  const ok = toolPreset(value) === used;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} preset fallback ${String(value)} -> ${toolPreset(value)} (expected ${used})`);
}

if (failures) {
  console.error(`\n${failures} probe assertion(s) failed`);
  process.exit(1);
}

// ---- Fixture PNG: 360x60, six opaque 60px blocks. Hand-rolled zlib + crc32. ----
const W = BLOCKS.length * 60;
const H = 60;
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y += 1) {
  const rowStart = y * (1 + W * 4);
  raw[rowStart] = 0;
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
ihdr[8] = 8;
ihdr[9] = 6;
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
  engine: 'canvas ctx.filter = filters[preset] ?? filters.noir (images-extras.ts:856), drawn once, then ctx.filter reset to none; probe replicates documented CSS filter math per function in coded order on straight RGBA, clamp 0..255 after each function, round at end, alpha identity',
  presets: PRESETS,
  presetHandling: "String(values.preset || 'noir'); unknown preset falls back to noir chain (unreachable through the control, which offers only the eight values)",
  output: 'always PNG via singleOutput (image/png), same size as decoded bitmap; filename `${stem}-${preset}.png`; meta `${filename} (W x H).`',
  cases: results,
  fixture: { file: 'swatches.png', width: W, height: H, blocks: BLOCKS.map(([name, rgba], i) => ({ name, rgba, centreX: i * 60 + 30, centreY: 30 })) },
}, null, 2) + '\n');
console.log(`cases.json written (${results.length} cases)`);
console.log('ALL PROBE ASSERTIONS PASSED');
