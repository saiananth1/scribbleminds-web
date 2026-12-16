// Probe for green-screen-remover. Mirrors the processor in
// src/tools/suite/images-extras.ts (slug 'green-screen-remover', lines 1064-1079)
// plus its helpers num() (line 296) and hexToRgb() (line 123), copied verbatim
// in logic and expression order. Equivalence: the browser loop and this Node
// loop run the same IEEE-754 JS arithmetic (Math.hypot / Math.round / clamp)
// on the same integer RGB bytes decoded from an opaque PNG, so the alpha
// outcomes below are exact in both. The browser-only step after the loop is
// canvas putImageData + PNG encode, which can requantise the RGB bytes of
// partially transparent pixels (premultiply round-trip); that step is NOT
// modelled here, and the landing/test assert RGB exactly only where the
// output alpha is 255. The loop itself writes only the alpha byte.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const fixturePath = path.join(repo, 'tests/fixtures/examples/green-screen-remover/screen.png');

// --- verbatim logic from images-extras.ts ---
function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}
function hexToRgb(hex) {
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  return [5, 28, 44];
}
function resolveKey(values) {
  const keyName = String(values.keyColor || 'green');
  const tolerance = Math.max(10, Math.min(200, Math.round(num(values, 'tolerance', 80))));
  const keyRgb = keyName === 'blue' ? [0, 60, 220] : keyName === 'magenta' ? [220, 0, 160] : [0, 200, 60];
  const custom = String(values.customColor || '').trim();
  const key = /^[0-9a-f]{6}$/i.test(custom.replace(/^#/, '')) ? hexToRgb(custom) : keyRgb;
  return { keyName, tolerance, key };
}
function keyPixel(data, i, key, tolerance) {
  const dist = Math.hypot(data[i] - key[0], data[i + 1] - key[1], data[i + 2] - key[2]);
  if (dist < tolerance) {
    data[i + 3] = Math.round(255 * Math.max(0, (dist - tolerance * 0.4) / Math.max(1, tolerance * 0.6)));
  }
  return dist;
}
function keyOne(rgba, values) {
  const { key, tolerance } = resolveKey(values);
  const data = Uint8ClampedArray.from(rgba);
  const dist = keyPixel(data, 0, key, tolerance);
  return { dist, out: [...data], key, tolerance };
}
const fmt = (n) => Math.round(n * 10000) / 10000;

// --- fixture: 600 x 60, ten opaque 60 px blocks ---
const BLOCKS = [
  { name: 'exact key', rgb: [0, 200, 60] },
  { name: 'pure green', rgb: [0, 255, 0] },
  { name: 'near key', rgb: [20, 190, 50] },
  { name: 'core boundary', rgb: [32, 200, 60] },
  { name: 'just outside core', rgb: [33, 200, 60] },
  { name: 'ramp middle', rgb: [56, 200, 60] },
  { name: 'tolerance boundary', rgb: [80, 200, 60] },
  { name: 'greenish teal subject', rgb: [40, 180, 120] },
  { name: 'dark green', rgb: [0, 100, 0] },
  { name: 'rust subject', rgb: [200, 120, 60] },
];
const W = BLOCKS.length * 60, H = 60;
const raw = Buffer.alloc(W * H * 4);
for (let x = 0; x < W; x += 1) {
  const [r, g, b] = BLOCKS[Math.floor(x / 60)].rgb;
  for (let y = 0; y < H; y += 1) {
    const o = (y * W + x) * 4;
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255;
  }
}
await mkdir(path.dirname(fixturePath), { recursive: true });
await writeFile(fixturePath, await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer());

// Re-read the fixture through sharp raw and run the coded loop on the decoded bytes.
const decoded = await sharp(fixturePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const values = { keyColor: 'green', tolerance: 80, customColor: '' };
const { key, tolerance } = resolveKey(values);
const work = Uint8ClampedArray.from(decoded.data);
console.log(`# defaults: keyColor=green key=rgb(${key.join(',')}) tolerance=${tolerance}`);
console.log('# fixture centres (x = 30 + 60n, y = 30):');
BLOCKS.forEach((block, n) => {
  const x = 30 + 60 * n, y = 30;
  const o = (y * W + x) * 4;
  const input = [...decoded.data.subarray(o, o + 4)];
  const dist = fmt(Math.hypot(input[0] - key[0], input[1] - key[1], input[2] - key[2]));
  const pre = input[0] !== undefined && dist < tolerance
    ? 255 * Math.max(0, (Math.hypot(input[0] - key[0], input[1] - key[1], input[2] - key[2]) - tolerance * 0.4) / Math.max(1, tolerance * 0.6))
    : null;
  keyPixel(work, o, key, tolerance);
  const output = [...work.subarray(o, o + 4)];
  console.log(JSON.stringify({ name: block.name, x, input, inputMatchesBlock: input.slice(0, 3).join() === block.rgb.join() && input[3] === 255, dist, preRoundAlpha: pre === null ? null : fmt(pre), output }));
});

const extras = [
  ['ramp walk rgb(n,200,60) n=79', [79, 200, 60, 255], values],
  ['ramp walk n=81', [81, 200, 60, 255], values],
  ['pure blue vs green preset', [0, 0, 255, 255], values],
  ['blue preset exact', [0, 60, 220, 255], { keyColor: 'blue', tolerance: 80, customColor: '' }],
  ['pure blue vs blue preset', [0, 0, 255, 255], { keyColor: 'blue', tolerance: 80, customColor: '' }],
  ['magenta preset exact', [220, 0, 160, 255], { keyColor: 'magenta', tolerance: 80, customColor: '' }],
  ['pure magenta vs magenta preset', [255, 0, 255, 255], { keyColor: 'magenta', tolerance: 80, customColor: '' }],
  ['unknown keyColor value falls to green preset', [0, 200, 60, 255], { keyColor: 'purple', tolerance: 80, customColor: '' }],
  ['custom #00ff00 keys pure green', [0, 255, 0, 255], { keyColor: 'green', tolerance: 80, customColor: '#00ff00' }],
  ['custom 00ff00 without # also parses', [0, 255, 0, 255], { keyColor: 'green', tolerance: 80, customColor: '00ff00' }],
  ['custom with surrounding spaces trimmed', [0, 255, 0, 255], { keyColor: 'green', tolerance: 80, customColor: '  #00ff00  ' }],
  ['custom 3-digit 0f0 rejected -> preset green', [0, 255, 0, 255], { keyColor: 'green', tolerance: 80, customColor: '0f0' }],
  ['custom 5-digit rejected -> preset green', [0, 255, 0, 255], { keyColor: 'green', tolerance: 80, customColor: '#00ff0' }],
  ['custom non-hex rejected -> preset green', [0, 200, 60, 255], { keyColor: 'green', tolerance: 80, customColor: '#00ff0g' }],
  ['tolerance 5 clamps to 10: dist 9 inside', [9, 200, 60, 255], { keyColor: 'green', tolerance: 5, customColor: '' }],
  ['tolerance 5 clamps to 10: dist 10 not < 10', [10, 200, 60, 255], { keyColor: 'green', tolerance: 5, customColor: '' }],
  ['tolerance 500 clamps to 200: pure green dist 81.39', [0, 255, 0, 255], { keyColor: 'green', tolerance: 500, customColor: '' }],
  ['tolerance 80.6 rounds to 81: dist 81 outside', [81, 200, 60, 255], { keyColor: 'green', tolerance: 80.6, customColor: '' }],
  ['tolerance non-numeric falls back to 80', [0, 255, 0, 255], { keyColor: 'green', tolerance: 'abc', customColor: '' }],
  ['semitransparent exact key alpha 90 replaced by 0', [0, 200, 60, 90], values],
  ['semitransparent far pixel alpha 90 untouched', [200, 120, 60, 90], values],
  ['semitransparent ramp pixel alpha 90 replaced by 128', [56, 200, 60, 90], values],
  ['semitransparent boundary dist80 alpha 90 untouched', [80, 200, 60, 90], values],
  ['tolerance 100: pure green', [0, 255, 0, 255], { keyColor: 'green', tolerance: 100, customColor: '' }],
];
console.log('# extra in-memory cases (code math verbatim):');
for (const [label, rgba, v] of extras) {
  const r = keyOne(rgba, v);
  console.log(JSON.stringify({ label, input: rgba, key: r.key, tolerance: r.tolerance, dist: fmt(r.dist), output: r.out }));
}
const md = await sharp(fixturePath).metadata();
console.log(`# fixture: format=${md.format} width=${md.width} height=${md.height}`);
const { stat } = await import('node:fs/promises');
console.log(`# fixture size: ${(await stat(fixturePath)).size}`);
