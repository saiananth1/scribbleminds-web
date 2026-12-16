// Probe for film-grain landing guide. Mirrors src/tools/suite/images-extras.ts slug 'film-grain':
//   amount = clamp(round(Number(amount) if finite else 18), 2, 80)
//   per pixel (row-major, i stepping 4): n = rng() * amount * 2 - amount   [ONE call per pixel]
//   data[i],data[i+1],data[i+2] = clamp255(channel + n); alpha never written
// data is Uint8ClampedArray (ImageData.data), so fractional sums round to nearest on store.
// Two RNG modes share the same call point:
//  (a) STUB: deterministic cycle [0, 0.25, 0.5, 0.75] repeating per pixel -> exact pixels.
//      This is NOT Math.random; it only exposes the arithmetic at known draws.
//  (b) REAL: Math.random (unseeded in the tool) -> statistics only, never exact pixels.
// Equivalence: identical input bytes + identical normalized amount + identical RNG sequence
// at the per-pixel call points => identical output bytes. The live tool supplies a fresh
// Math.random sequence each run and exposes no seed, so live runs are not reproducible.
import sharp from 'sharp';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const fixturePath = path.join(root, 'tests/fixtures/examples/film-grain/fields.png');

// ---- fixture: 120x80 opaque, five 24-wide blocks (each 24x80) ----
//  [0,24) gray128 | [24,48) rust(200,120,60) | [48,72) black | [72,96) white
//  [96,120) step: x96-107 gray30, x108-119 gray200
const W = 120, H = 80;
function fixturePixel(x, y) {
  if (x < 24) return [128, 128, 128, 255];
  if (x < 48) return [200, 120, 60, 255];
  if (x < 72) return [0, 0, 0, 255];
  if (x < 96) return [255, 255, 255, 255];
  return x < 108 ? [30, 30, 30, 255] : [200, 200, 200, 255];
}
function makeData() {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4; d.set(fixturePixel(x, y), o);
  }
  return d;
}

// ---- processor replica (amount normalization exactly as coded) ----
const normalizeAmount = (v) => {
  const n = Number(v);
  const num = Number.isFinite(n) ? n : 18;
  return Math.max(2, Math.min(80, Math.round(num)));
};
function applyGrain(data, rawAmount, rng) {
  const amount = normalizeAmount(rawAmount);
  for (let i = 0; i < data.length; i += 4) {
    const n = rng() * amount * 2 - amount;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  return amount;
}
const STUB = [0, 0.25, 0.5, 0.75];
const stubRng = () => { let k = 0; return () => STUB[k++ % STUB.length]; };

const px = (d, x, y) => [...d.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)];

// ---- write fixture PNG from raw (via sharp) and verify decode ----
await mkdir(path.dirname(fixturePath), { recursive: true });
const png = await sharp(Buffer.from(makeData().buffer), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
await writeFile(fixturePath, png);
const decoded = await sharp(fixturePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log('fixture bytes:', (await stat(fixturePath)).size, 'decoded', decoded.info.width, 'x', decoded.info.height);
for (const [x, y] of [[0,0],[23,79],[24,0],[47,79],[48,0],[72,0],[96,0],[107,0],[108,0],[119,79]]) {
  const o = (y * W + x) * 4;
  console.log(` fixture(${x},${y})`, [...decoded.data.subarray(o, o+4)], 'expected', fixturePixel(x,y));
}

// ---- amount normalization ----
console.log('normalize:', [undefined, '', 0, 1, 2, 18, 18.4, 18.6, 80, 81, 999, -5, NaN].map(v => `${String(v)}->${normalizeAmount(v)}`).join(' '));

// ---- (a) stub exact pixels at amounts 18, 80, 2 ----
for (const amount of [18, 80, 2]) {
  const d = makeData(); applyGrain(d, amount, stubRng());
  const row0 = [];
  for (let x = 0; x < W; x++) row0.push(px(d, x, 0));
  console.log(`\nSTUB amount=${amount} row0 selected:`);
  for (const x of [0,1,2,3,4, 24,25,26,27, 48,49,50,51, 72,73,74,75, 96,97,107,108,109]) {
    console.log(`  (${x},0) in=${fixturePixel(x,0).slice(0,3)} stubR=${STUB[(0*W+x)%4]} out=${row0[x]}`);
  }
  // alpha untouched everywhere?
  let alphaBad = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) alphaBad++;
  console.log('  alpha!=255 count:', alphaBad);
}

// ---- (b) real Math.random statistics per block ----
function stats(d, x0, x1, y0 = 0, y1 = H) {
  let n = 0; const sums = [0,0,0], sums2 = [0,0,0];
  const mins = [255,255,255], maxs = [0,0,0];
  let chanDiffViol = 0, alphaBad = 0;
  const base = fixturePixel(x0, y0);
  const hist = new Array(6).fill(0); // gray delta bins only meaningful for gray blocks
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const p = px(d, x, y); n++;
    for (let c = 0; c < 3; c++) { sums[c] += p[c]; sums2[c] += p[c]*p[c]; mins[c] = Math.min(mins[c], p[c]); maxs[c] = Math.max(maxs[c], p[c]); }
    if (p[0]-p[1] !== base[0]-base[1] || p[1]-p[2] !== base[1]-base[2]) chanDiffViol++;
    if (p[3] !== 255) alphaBad++;
    if (base[0] === base[1] && base[1] === base[2]) {
      const delta = p[0] - base[0];
      // bins by delta/amount handled by caller-independent width: use raw delta bucket index passed via histWidth
    }
  }
  const mean = sums.map(s => s / n);
  const sd = sums2.map((s2, c) => Math.sqrt(Math.max(0, s2 / n - mean[c] ** 2)));
  return { n, mean: mean.map(v => +v.toFixed(3)), sd: sd.map(v => +v.toFixed(3)), mins, maxs, chanDiffViol, alphaBad };
}

for (const amount of [18, 80, 2, 0, 999]) {
  const d = makeData(); const eff = applyGrain(d, amount, Math.random);
  console.log(`\nREAL amountIn=${amount} effective=${eff} (theory uniform sd=${(eff/Math.sqrt(3)).toFixed(3)})`);
  console.log(' gray128  :', stats(d, 0, 24));
  console.log(' rust     :', stats(d, 24, 48));
  console.log(' black    :', stats(d, 48, 72));
  console.log(' white    :', stats(d, 72, 96));
  console.log(' step30   :', stats(d, 96, 108));
  console.log(' step200  :', stats(d, 108, 120));
}

// distribution shape for gray128 at amount 18: 6 equal bins over [-18,18]
{
  const d = makeData(); applyGrain(d, 18, Math.random);
  const bins = new Array(6).fill(0); let tot = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < 24; x++) {
    const delta = px(d, x, y)[0] - 128; tot++;
    const b = delta <= -18 ? 0 : delta >= 18 ? 5 : Math.floor((delta + 18) / 6);
    bins[Math.min(5, Math.max(0, b))]++;
  }
  console.log('\ngray128 amount18 delta histogram (6 bins width6, expect ~1/6 each):', bins.map(c => `${(c/tot).toFixed(3)}`).join(' '), 'n=', tot);
}

// channel-difference preservation at amount 80 for rust (clamping breaks some)
{
  const d = makeData(); applyGrain(d, 80, Math.random);
  console.log('rust amount80 stats:', stats(d, 24, 48));
}
// reproducibility: two real runs differ; two stub runs identical
{
  const a = makeData(); applyGrain(a, 18, Math.random);
  const b = makeData(); applyGrain(b, 18, Math.random);
  let diff = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  const s1 = makeData(); applyGrain(s1, 18, stubRng());
  const s2 = makeData(); applyGrain(s2, 18, stubRng());
  let sdiff = 0; for (let i = 0; i < s1.length; i++) if (s1[i] !== s2[i]) sdiff++;
  console.log(`\nreal-vs-real differing bytes: ${diff}/${a.length}; stub-vs-stub differing bytes: ${sdiff}`);
}
console.log('\nDONE probe');
