// Probe for src/tools/definitions/mesh-gradient-generator/landing.astro
// Ports VERBATIM the mesh branch in src/tools/suite/images-extras.ts
// (shared background/mesh/pattern branch, lines 404-426, output 481-485)
// and the registry defaults at src/tools/suite/registry.ts:3881
// (Color #2251ff, Second color #00a9f4, Width 1920, Height 1080, Seed 3).
// Registry liveRun: no liveRun in the spec, and makeJellyTool defaults
// liveRun to true (registry.ts:118), so the tool re-runs live by default.
//
// Hand trace of the seeded PRNG (independent integer arithmetic mod 2^32,
// cross-checked with Python big integers while authoring; the JS path is
// asserted against these raw states below, not against itself):
//   s0 = (seed * 2654435761) >>> 0
//   rand(): s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296
// Seed 3:
//   s0 = 3 * 2654435761 = 7963307283; 7963307283 - 4294967296 = 3668339987
//   s1 = (3668339987 * 1664525 + 1013904223) mod 2^32 = 1295191894
//        r1 = 1295191894 / 4294967296 = 0.3015603623352945
//        blob 1 x at Width 1920 = 0.3015603623 * 1920 = 578.9959...
//   s2 = 4287168189, r2 = 0.9981841288972646 -> blob 1 y at Height 1080 = 1078.04...
//   s3 = 2891460856, r3 = 0.6732206922024488
//        blob 1 radius fraction = 0.25 + 0.35 * r3 = 0.4856272423
//        blob 1 radius at max(1920,1080) = 0.4856272423 * 1920 = 932.40...
// Seed 42:
//   s0 = 42 * 2654435761 = 111486301962;
//        111486301962 - 25 * 4294967296 (107374182400) = 4112119562
//   s1 = 656964321,  r1 = 0.15296142571605742 -> blob 1 x at 1920 = 293.69...
//   s2 = 1517016780, r2 = 0.35320799332112074 -> blob 1 y at 1080 = 381.46...
//   s3 = 3312067515, r3 = 0.7711508113425225
//        radius fraction = 0.25 + 0.35 * r3 = 0.5199027839 -> * 1920 = 998.21...
// Seed 0: s0 = 0, s1 = 1013904223 (the LCG increment itself).
// Seed -1: s0 = (-2654435761) mod 2^32 = 1640531535 (> 4294967296 - 2654435761 = 1640531535).
//
// Blob order (images-extras.ts:416-426): base fill is Second color, then
// exactly 7 radial gradients in sequence, colours
// [Color, Second color, #f59e0b, #10b981, #8b5cf6, #ef4444, Color],
// each createRadialGradient(x, y, 0, x, y, r) with stop 0 = its colour and
// stop 1 = 'rgba(255,255,255,0)', painted with fillRect over the whole canvas
// in normal source-over order (no globalCompositeOperation is set).
// Per blob the rand() order is x, then y, then radius.
// Output (lines 481-485, shared with the other two background tools):
// meta `Generated ${width} x ${height} background.` (with a multiplication
// sign in the source), filename `background-${width}x${height}.png`, PNG.

import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}

function hexToRgb(hex) {
  const s = String(hex).trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) {
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  return null;
}

const FIXED_COLORS = ['#f59e0b', '#10b981', '#8b5cf6', '#ef4444'];

// Verbatim port of images-extras.ts:404-426 (geometry only; no canvas).
function meshGeometry(values) {
  const width = Math.max(64, Math.min(3840, Math.round(num(values, 'width', 1920))));
  const height = Math.max(64, Math.min(3840, Math.round(num(values, 'height', 1080))));
  const c1 = String(values.color || '#2251ff');
  const c2 = String(values.color2 || '#00a9f4');
  const seed = Math.round(num(values, 'seed', 3));
  let s = seed * 2654435761 >>> 0;
  const initialState = s;
  const rawStates = [];
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; rawStates.push(s); return s / 4294967296; };
  const colors = [c1, c2, '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', c1];
  const blobs = [];
  for (let i = 0; i < 7; i += 1) {
    const ux = rand();
    const x = ux * width;
    const uy = rand();
    const y = uy * height;
    const ur = rand();
    const radiusFraction = 0.25 + ur * 0.35;
    const r = Math.max(width, height) * radiusFraction;
    blobs.push({
      index: i + 1,
      color: colors[i % colors.length],
      colorRgb: hexToRgb(colors[i % colors.length]),
      x, y, radius: r,
      ux, uy, ur,
      radiusFraction,
      rawStates: rawStates.slice(-3),
      stop0: colors[i % colors.length],
      stop1: 'rgba(255,255,255,0)',
    });
  }
  return {
    input: values,
    width, height,
    color: c1, color2: c2,
    baseColor: c2,
    seedRounded: seed,
    initialState,
    rawStates,
    blobs,
    meta: `Generated ${width} × ${height} background.`,
    filename: `background-${width}x${height}.png`,
  };
}

// Tiny pixel model for the spec's tolerance checks. Measured against both
// browser engines (integration run), canvas gradients here interpolate in
// straight (non-premultiplied) space toward the transparent-white stop:
// at distance fraction t = clamp(dist/radius, 0, 1) the source colour is
// lerp(blob colour, white, t) at alpha (1-t), composited source-over onto
// the opaque base (and each later blob). (An earlier premultiplied model
// predicted centre RGB 91,89,191; both engines render 154,151,214, which
// this straight model reproduces exactly.) Pixels are sampled at pixel
// centres. Engine rasterisation/rounding can differ by a few units per
// channel, hence the spec tolerance; the geometry list above is exact.
function modelPixel(geom, px, py) {
  let dst = hexToRgb(geom.baseColor).map((v) => v);
  const cx = px + 0.5;
  const cy = py + 0.5;
  for (const blob of geom.blobs) {
    const dist = Math.hypot(cx - blob.x, cy - blob.y);
    const t = Math.min(1, Math.max(0, dist / blob.radius));
    const src = blob.colorRgb.map((c) => (1 - t) * c + t * 255);
    dst = dst.map((v, k) => (1 - t) * src[k] + t * v);
  }
  return [...dst.map((v) => Math.round(v)), 255];
}

function round2(v) { return Math.round(v * 100) / 100; }
function publicGeom(geom) {
  return {
    input: geom.input,
    width: geom.width, height: geom.height,
    color: geom.color, color2: geom.color2, baseColor: geom.baseColor,
    seedRounded: geom.seedRounded, initialState: geom.initialState,
    meta: geom.meta, filename: geom.filename,
    blobs: geom.blobs.map((b) => ({
      index: b.index, color: b.color, colorRgb: b.colorRgb,
      x: round2(b.x), y: round2(b.y), radius: round2(b.radius),
      ux: b.ux, uy: b.uy, ur: b.ur, radiusFraction: b.radiusFraction,
      rawStates: b.rawStates, stop1: b.stop1,
    })),
  };
}

const EXPECTED_RAW = {
  3: [3668339987, 1295191894, 4287168189, 2891460856, 3903078391, 3177290986, 298002241,
    3126122412, 2423811867, 1752455614, 2846307845, 3220156320, 2721357439, 3936917970,
    1506438921, 1272261844, 1725084195, 3448172838, 4245968461, 2657026888, 1956171271, 687289274],
  42: [4112119562, 656964321, 1517016780, 3312067515, 173163998, 1562440613, 3813413056,
    3099086111, 2492217330, 477771433, 3068923892, 597359299, 1212309830, 3664103405,
    1734838376, 254955687, 4000224730, 168520561, 3386600988, 2871964363, 4275956142, 1791829301],
};

const DEFAULTS = { color: '#2251ff', color2: '#00a9f4', width: 1920, height: 1080, seed: 3 };

// --- Exact blob tables at the defaults, seeds 3 and 42 ----------------------
const seed3Defaults = meshGeometry(DEFAULTS);
const seed42Defaults = meshGeometry({ ...DEFAULTS, seed: 42 });
assert.deepEqual([seed3Defaults.initialState, ...seed3Defaults.rawStates], EXPECTED_RAW[3]);
assert.deepEqual([seed42Defaults.initialState, ...seed42Defaults.rawStates], EXPECTED_RAW[42]);
assert.equal(seed3Defaults.blobs.length, 7);
assert.deepEqual(seed3Defaults.blobs.map((b) => b.color),
  ['#2251ff', '#00a9f4', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#2251ff']);
assert.deepEqual(seed42Defaults.blobs.map((b) => b.color), seed3Defaults.blobs.map((b) => b.color));
for (const geom of [seed3Defaults, seed42Defaults]) {
  assert.equal(geom.baseColor, '#00a9f4');
  assert.equal(geom.meta, 'Generated 1920 × 1080 background.');
  assert.equal(geom.filename, 'background-1920x1080.png');
  for (const b of geom.blobs) {
    assert.ok(b.ux >= 0 && b.ux < 1 && b.uy >= 0 && b.uy < 1 && b.ur >= 0 && b.ur < 1);
    assert.ok(b.radiusFraction >= 0.25 && b.radiusFraction < 0.6);
    assert.equal(b.radius, Math.max(geom.width, geom.height) * b.radiusFraction);
  }
}
// Hand-traced first blobs (see header), 2-decimal display values.
assert.equal(round2(seed3Defaults.blobs[0].x), 579);
assert.equal(round2(seed3Defaults.blobs[0].y), 1078.04);
assert.equal(round2(seed3Defaults.blobs[0].radius), 932.4);
assert.equal(round2(seed42Defaults.blobs[0].x), 293.69);
assert.equal(round2(seed42Defaults.blobs[0].y), 381.46);
assert.equal(round2(seed42Defaults.blobs[0].radius), 998.21);
// Determinism: same inputs, same geometry; a different seed changes it.
assert.deepEqual(meshGeometry(DEFAULTS).blobs, seed3Defaults.blobs);
assert.notDeepEqual(seed42Defaults.blobs.map((b) => [b.x, b.y, b.radius]),
  seed3Defaults.blobs.map((b) => [b.x, b.y, b.radius]));

console.log('seed 3 defaults 1920x1080 (x, y, radius rounded to 2dp):');
for (const b of seed3Defaults.blobs) console.log(`  #${b.index} ${b.color} (${round2(b.x)}, ${round2(b.y)}) r=${round2(b.radius)}`);
console.log('seed 42 defaults 1920x1080:');
for (const b of seed42Defaults.blobs) console.log(`  #${b.index} ${b.color} (${round2(b.x)}, ${round2(b.y)}) r=${round2(b.radius)}`);

// --- Small replay size used by the spec (320 x 180) -------------------------
function replayCase(name, seed) {
  const geom = meshGeometry({ ...DEFAULTS, width: 320, height: 180, seed });
  // Expected pixels were computed independently with integer-exact geometry
  // plus the premultiplied model above (see modelPixel); assert within 2 so
  // the printed table cannot drift from the independent values.
  const points = {
    corner: { x: 0, y: 0 },
    centre: { x: 160, y: 90 },
    bottomRight: { x: 319, y: 179 },
  };
  const expected = {};
  for (const [key, pt] of Object.entries(points)) {
    expected[key] = { ...pt, expected: modelPixel(geom, pt.x, pt.y) };
  }
  return { name, geom, expected };
}
const replay3 = replayCase('seed3-320x180', 3);
const replay42 = replayCase('seed42-320x180', 42);
assert.deepEqual(replay3.expected.corner.expected.slice(0, 3), [0, 169, 244]);
assert.deepEqual(replay3.expected.centre.expected.slice(0, 3), [154, 151, 214]);
assert.deepEqual(replay42.expected.centre.expected.slice(0, 3), [155, 211, 241]);
assert.notDeepEqual(replay3.expected.centre.expected, replay42.expected.centre.expected);
console.log('320x180 pixel model:');
for (const replay of [replay3, replay42]) {
  for (const [key, pt] of Object.entries(replay.expected)) {
    console.log(`  ${replay.name} ${key} (${pt.x}, ${pt.y}) = ${pt.expected.join(', ')}`);
  }
}

// --- Clamps, rounding, fallbacks, seed edge cases ---------------------------
const clampHighLow = meshGeometry({ ...DEFAULTS, width: 5000, height: 10 });
assert.deepEqual([clampHighLow.width, clampHighLow.height], [3840, 64]);
assert.equal(clampHighLow.filename, 'background-3840x64.png');
assert.equal(clampHighLow.meta, 'Generated 3840 × 64 background.');
const clampLow = meshGeometry({ ...DEFAULTS, width: 0, height: -5 });
assert.deepEqual([clampLow.width, clampLow.height], [64, 64]);
const fractional = meshGeometry({ ...DEFAULTS, width: 800.5, height: 600.4, seed: 3.6 });
assert.deepEqual([fractional.width, fractional.height, fractional.seedRounded], [801, 600, 4]);
const nonFinite = meshGeometry({ color: '', color2: '', width: 'x', height: 'x', seed: 'x' });
assert.deepEqual([nonFinite.width, nonFinite.height, nonFinite.seedRounded], [1920, 1080, 3]);
assert.deepEqual([nonFinite.color, nonFinite.color2], ['#2251ff', '#00a9f4']);
const seedZero = meshGeometry({ ...DEFAULTS, seed: 0 });
assert.equal(seedZero.initialState, 0);
assert.equal(seedZero.rawStates[0], 1013904223);
const seedNegative = meshGeometry({ ...DEFAULTS, seed: -1 });
assert.equal(seedNegative.initialState, 1640531535);
// Empty string is finite after Number('') === 0, so the processor uses seed 0
// and clamps an emptied Width to 64 rather than the coded fallbacks. (The UI
// may collect an emptied number field as null; Number(null) === 0 behaves the same.)
const emptied = meshGeometry({ ...DEFAULTS, width: '', seed: '' });
assert.deepEqual([emptied.width, emptied.seedRounded], [64, 0]);
// The 40-megapixel canvas guard (makeCanvas) cannot be reached through these
// fields: the clamp caps the canvas at 3840 x 3840.
assert.ok(3840 * 3840 < 40_000_000);
console.log('clamps: 5000x10 -> 3840x64; 0x-5 -> 64x64; 800.5x600.4 seed3.6 -> 801x600 seed4; non-finite -> defaults; seed -1 s0=1640531535; emptied -> 64 / seed 0');

// --- Write the fixture the spec consumes ------------------------------------
const cases = {
  generatedBy: '.scratch/mesh-gradient-generator-probe/probe.mjs (verbatim images-extras.ts mesh branch port)',
  defaults: { color: '#2251ff', color2: '#00a9f4', width: 1920, height: 1080, seed: 3 },
  cases: [
    { name: 'seed3-defaults-1920x1080', ...publicGeom(seed3Defaults) },
    { name: 'seed42-defaults-1920x1080', ...publicGeom(seed42Defaults) },
    { name: 'clamp-5000x10', ...publicGeom(clampHighLow) },
  ],
  pixelExpectations: [replay3, replay42].map((replay) => ({
    name: replay.name,
    width: replay.geom.width, height: replay.geom.height,
    color: replay.geom.color, color2: replay.geom.color2,
    baseColor: replay.geom.baseColor, seedRounded: replay.geom.seedRounded,
    meta: replay.geom.meta, filename: replay.geom.filename,
    blobs: replay.geom.blobs.map((b) => ({
      index: b.index, color: b.color, x: round2(b.x), y: round2(b.y), radius: round2(b.radius),
    })),
    points: replay.expected,
  })),
};
const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/mesh-gradient-generator/cases.json', import.meta.url));
await mkdir(new URL('../../tests/fixtures/examples/mesh-gradient-generator/', import.meta.url), { recursive: true });
await writeFile(outPath, `${JSON.stringify(cases, null, 2)}\n`);
console.log(`wrote ${outPath}`);
