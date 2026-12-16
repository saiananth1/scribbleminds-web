// Probe for noise-texture-generator landing guide.
// Mirrors src/tools/suite/images-workbench-suite.ts slug 'noise-texture-generator'
// (lines 167-187) and registry src/tools/suite/registry.ts:2055ff:
//   size = Math.max(64, Math.min(2048, Math.round(num('size', 400))))
//   intensity = Math.max(4, Math.min(128, Math.round(num('intensity', 32))))
//   baseHex = String(values.baseColor || '#f7f7f7'); [br,bg,bb] = parseHexRgb(baseHex)
//   parseHexRgb: /^#?([0-9a-f]{6})$/i on trimmed input, fallback [34,81,255]
//   per pixel: delta = Math.round((Math.random()-0.5)*2*intensity); same delta added
//   to R,G,B with clamp 0..255; alpha set to 255; square size x size canvas.
//   meta `Generated ${size} x ${size} seamless film-grain noise PNG.`
//   (with U+00D7 multiplication signs); filename `noise-${size}px.png`.
// RNG is Math.random (seedless, no seed field), so live runs are not reproducible:
// this probe asserts STATISTICS on Node buffers using the same arithmetic, never
// exact pixels. Tiling: the branch contains no wrap/mirror/periodic logic — each
// pixel is an independent draw — so the probe documents that absence with an
// opposite-edge correlation check instead of asserting seamlessness.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const outPath = resolve(root, 'tests/fixtures/examples/noise-texture-generator/cases.json');

// ---- verbatim value-range logic ----
function parseHexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [34, 81, 255];
  return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
}

function normalize(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const size = Math.max(64, Math.min(2048, Math.round(num('size', 400))));
  const intensity = Math.max(4, Math.min(128, Math.round(num('intensity', 32))));
  const baseHex = String(values.baseColor || '#f7f7f7');
  const [br, bg, bb] = parseHexRgb(baseHex);
  return { size, intensity, baseHex, br, bg, bb };
}

function metaFor(size) {
  return `Generated ${size} \u00D7 ${size} seamless film-grain noise PNG.`;
}

function filenameFor(size) {
  return `noise-${size}px.png`;
}

// ---- pixel loop replica (same arithmetic, injectable RNG) ----
function generateBuffer(size, intensity, br, bg, bb, rng = Math.random) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < data.length; i += 4) {
    const delta = Math.round((rng() - 0.5) * 2 * intensity);
    data[i] = Math.max(0, Math.min(255, br + delta));
    data[i + 1] = Math.max(0, Math.min(255, bg + delta));
    data[i + 2] = Math.max(0, Math.min(255, bb + delta));
    data[i + 3] = 255;
  }
  return data;
}

function stats(data) {
  const n = data.length / 4;
  let sum = 0;
  let sumSq = 0;
  let min = 255;
  let max = 0;
  const uniques = new Set();
  let alphaBad = 0;
  let channelSplit = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    sum += r;
    sumSq += r * r;
    if (r < min) min = r;
    if (r > max) max = r;
    uniques.add(r);
    if (a !== 255) alphaBad += 1;
    if (!(r === g && g === b)) channelSplit += 1;
  }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return { n, mean, sd, min, max, uniqueCount: uniques.size, alphaBad, channelSplit };
}

// ---- normalization checks (verbatim) ----
assert.equal(normalize({ size: 400, intensity: 32, baseColor: '#f7f7f7' }).size, 400);
assert.equal(normalize({ size: 400, intensity: 32, baseColor: '#f7f7f7' }).intensity, 32);
assert.deepEqual(parseHexRgb('#f7f7f7'), [247, 247, 247]);
assert.deepEqual(parseHexRgb('  #F2E8D5  '), [242, 232, 213]);
assert.deepEqual(parseHexRgb('not-a-color'), [34, 81, 255]);
assert.deepEqual(parseHexRgb(''), [34, 81, 255]);
assert.equal(normalize({ size: 0, intensity: 0 }).size, 64);
assert.equal(normalize({ size: 0, intensity: 0 }).intensity, 4);
assert.equal(normalize({ size: 10, intensity: 2 }).size, 64);
assert.equal(normalize({ size: 10, intensity: 2 }).intensity, 4);
assert.equal(normalize({ size: 5000, intensity: 999 }).size, 2048);
assert.equal(normalize({ size: 5000, intensity: 999 }).intensity, 128);
assert.equal(normalize({ size: 100.6, intensity: 31.5 }).size, 101);
assert.equal(normalize({ size: 100.6, intensity: 31.5 }).intensity, 32);
assert.equal(normalize({ size: undefined, intensity: undefined }).size, 400);
assert.equal(normalize({ size: undefined, intensity: undefined }).intensity, 32);
assert.equal(normalize({ size: 'x', intensity: 'y' }).size, 400);
assert.equal(normalize({ size: 'x', intensity: 'y' }).intensity, 32);
assert.equal(normalize({ size: '', intensity: '' }).size, 64);
assert.equal(normalize({ size: '', intensity: '' }).intensity, 4);
assert.equal(metaFor(400), 'Generated 400 \u00D7 400 seamless film-grain noise PNG.');
assert.equal(filenameFor(400), 'noise-400px.png');
assert.equal(metaFor(64), 'Generated 64 \u00D7 64 seamless film-grain noise PNG.');
assert.equal(filenameFor(64), 'noise-64px.png');
console.log('normalization OK: defaults 400/32/#f7f7f7, floors 0->64/4, ceilings 5000->2048/999->128, round 100.6->101/31.5->32, non-finite->defaults, empty-string->floors, invalid hex->[34,81,255]');

// ---- statistical invariants on generated buffers (never exact pixels) ----
function checkBuffer(label, values, meanTol = 3) {
  const { size, intensity, br, bg, bb } = normalize(values);
  const data = generateBuffer(size, intensity, br, bg, bb, Math.random);
  assert.equal(data.length, size * size * 4, `${label}: dimensions exact`);
  const s = stats(data);
  const lo = Math.max(0, br - intensity);
  const hi = Math.min(255, br + intensity);
  assert.ok(s.min >= lo && s.max <= hi, `${label}: range [${s.min},${s.max}] within [${lo},${hi}] (base ${br} +/- intensity ${intensity})`);
  assert.ok(s.alphaBad === 0, `${label}: alpha all 255`);
  assert.ok(s.uniqueCount > 5, `${label}: variance present (uniques=${s.uniqueCount})`);
  assert.ok(Math.abs(s.mean - br) <= meanTol, `${label}: mean ${s.mean.toFixed(2)} near base ${br} (tol ${meanTol})`);
  const theorySd = intensity / Math.sqrt(3);
  // Upper/lower clamping shrinks variance for bases near 0/255, so allow a
  // wide band below theory (clip can cost several units at base 247/I=32).
  assert.ok(s.sd > theorySd - 7 && s.sd < theorySd + 2, `${label}: sd ${s.sd.toFixed(2)} near uniform theory ${theorySd.toFixed(2)}`);
  console.log(`${label}: size=${size} intensity=${intensity} base=[${br},${bg},${bb}] mean=${s.mean.toFixed(2)} sd=${s.sd.toFixed(2)} range=[${s.min},${s.max}] uniques=${s.uniqueCount} theorySd=${theorySd.toFixed(2)}`);
  return { size, intensity, br, bg, bb, s };
}

// Defaults: light gray base clips the upper tail at 255, so the mean sits
// about 4.5 below base (37.5% of draws clip when base=247, intensity=32:
// E[U-8|U>8]=12 times P=0.375). Tolerance 6 covers the clip bias plus noise.
const def = checkBuffer('defaults(400/32/#f7f7f7)', { size: 400, intensity: 32, baseColor: '#f7f7f7' }, 6);
assert.ok(def.s.min >= 215 && def.s.max <= 255, 'defaults range bounded by 247+/-32 with 255 clamp');
// Small tile used by the live replay: 64x64 at defaults.
const small = checkBuffer('small(64/32/#f7f7f7)', { size: 64, intensity: 32, baseColor: '#f7f7f7' }, 6);
// Colored base preserves hue: same delta on all channels, so channel gaps survive
// except where the 0/255 clamp clips one channel.
{
  const { size, intensity, br, bg, bb } = normalize({ size: 64, intensity: 12, baseColor: '#f2e8d5' });
  const data = generateBuffer(size, intensity, br, bg, bb, Math.random);
  const s = stats(data);
  // Verify gap preservation directly on a mid-tone color away from clamps.
  let gapViol = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] - data[i + 1] !== br - bg || data[i + 1] - data[i + 2] !== bg - bb) gapViol += 1;
  }
  assert.ok(gapViol === 0, `colored base gaps preserved (violations=${gapViol})`);
  console.log(`colored(64/12/#f2e8d5): base=[${br},${bg},${bb}] gaps=[${br - bg},${bg - bb}] violations=${gapViol} mean=${s.mean.toFixed(2)} sd=${s.sd.toFixed(2)} range=[${s.min},${s.max}]`);
}
// Floor intensity 4: narrow spread.
checkBuffer('floors(64/4)', { size: 0, intensity: 0, baseColor: '#f7f7f7' }, 2);
// Regenerate differs: two Math.random runs are never byte-identical at 64x64.
{
  const a = generateBuffer(64, 32, 247, 247, 247, Math.random);
  const b = generateBuffer(64, 32, 247, 247, 247, Math.random);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff += 1;
  assert.ok(diff > 0, 'two runs differ');
  console.log(`regenerate differs: ${diff}/${a.length} bytes differ between two 64x64 runs`);
}

// ---- edge-wrap check: documents ABSENCE of tiling logic ----
// The branch draws each pixel independently with Math.random and never reads a
// neighbour, mirrors an edge, or applies a periodic function. Opposite edges are
// therefore uncorrelated; this check measures that (not a seamlessness proof).
{
  const size = 64;
  const intensity = 32;
  const data = generateBuffer(size, intensity, 247, 247, 247, Math.random);
  const at = (x, y) => data[(y * size + x) * 4];
  const left = [];
  const right = [];
  const top = [];
  const bottom = [];
  for (let y = 0; y < size; y += 1) {
    left.push(at(0, y));
    right.push(at(size - 1, y));
  }
  for (let x = 0; x < size; x += 1) {
    top.push(at(x, 0));
    bottom.push(at(x, size - 1));
  }
  const mean = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
  const corr = (a, b) => {
    const ma = mean(a);
    const mb = mean(b);
    let cov = 0;
    let va = 0;
    let vb = 0;
    for (let i = 0; i < a.length; i += 1) {
      cov += (a[i] - ma) * (b[i] - mb);
      va += (a[i] - ma) * (a[i] - ma);
      vb += (b[i] - mb) * (b[i] - mb);
    }
    return cov / Math.sqrt(Math.max(1e-9, va * vb));
  };
  const lr = corr(left, right);
  const tb = corr(top, bottom);
  console.log(`edge correlation (independence => near 0; wrap/mirror code would push toward +1): left-right=${lr.toFixed(3)} top-bottom=${tb.toFixed(3)}`);
  assert.ok(Math.abs(lr) < 0.5 && Math.abs(tb) < 0.5, 'opposite edges uncorrelated (no wrap logic)');
  console.log('tiling: NO wrap/mirror/periodic code in branch — pixels independent; meta/instructions wording "seamless"/"tileable" overstates the code; guide must not claim engineered tileability.');
}

// ---- fixture book for the spec (deterministic parts only; no pixels) ----
function entry(name, values) {
  const { size, intensity, br, bg, bb } = normalize(values);
  return {
    name,
    size: values.size ?? null,
    intensity: values.intensity ?? null,
    baseColor: values.baseColor ?? null,
    clampedSize: size,
    clampedIntensity: intensity,
    baseRgb: [br, bg, bb],
    meta: metaFor(size),
    filename: filenameFor(size),
  };
}

const cases = [
  entry('defaults', { size: 400, intensity: 32, baseColor: '#f7f7f7' }),
  entry('small-64', { size: 64, intensity: 32, baseColor: '#f7f7f7' }),
  entry('floors', { size: 0, intensity: 0, baseColor: '#f7f7f7' }),
  entry('ceilings', { size: 5000, intensity: 999, baseColor: '#f7f7f7' }),
  entry('colored', { size: 64, intensity: 12, baseColor: '#f2e8d5' }),
];

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${outPath} with ${cases.length} cases`);
console.log('DONE probe');
