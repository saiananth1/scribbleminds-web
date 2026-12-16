// Probe for halftone-generator landing.
// Mirrors src/tools/suite/images-extras.ts slug 'halftone-generator' (lines ~904-931):
//   cell = Math.max(4, Math.min(40, Math.round(num('cellSize', 10))))
//   canvas same size as bitmap, filled #ffffff; dots fillStyle #051c2c
//   for (y = cell/2; y < h; y += cell) for (x = cell/2; x < w; x += cell) {
//     idx = (floor(y)*w + floor(x))*4
//     lum = (R*0.299 + G*0.587 + B*0.114)/255
//     radius = Math.max(0, (1-lum)*(cell/2)*0.95)
//     if (radius > 0.4) arc(x, y, radius) fill
//   }
//   meta `Halftone rendered with ${cell}px cells.`; file `${stem}-halftone.png`
// Canvas arc rasterisation (anti-aliased edges) cannot be replicated pixel-exactly in
// Node, so the simulated raster below uses pixel-centre distance <= radius, and only
// cell-centre pixels with radius well above the pixel-corner distance are asserted
// as solid dot colour; sub-pixel radii are reported, not asserted as solid.
import sharp from 'sharp';
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixturePath = path.join(root, 'tests/fixtures/examples/halftone-generator/tones.png');
await mkdir(path.dirname(fixturePath), { recursive: true });
await mkdir(path.dirname(fileURLToPath(import.meta.url)), { recursive: true });

// --- fixture: 160 x 40, eight opaque 20px blocks ---
const BLOCKS = [
  { name: 'black', rgb: [0, 0, 0] },
  { name: 'blue', rgb: [0, 0, 255] },
  { name: 'red', rgb: [255, 0, 0] },
  { name: 'gray128', rgb: [128, 128, 128] },
  { name: 'rust', rgb: [200, 120, 60] },
  { name: 'green', rgb: [0, 255, 0] },
  { name: 'gray240', rgb: [240, 240, 240] },
  { name: 'white', rgb: [255, 255, 255] },
];
const W = 160, H = 40;
const raw = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const b = BLOCKS[Math.floor(x / 20)];
  const o = (y * W + x) * 3;
  raw[o] = b.rgb[0]; raw[o + 1] = b.rgb[1]; raw[o + 2] = b.rgb[2];
}
const png = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
await writeFile(fixturePath, png);
console.log('fixture', fixturePath, png.length, 'bytes', (await stat(fixturePath)).size);

// --- decode fixture via sharp (RGBA) ---
const { data: rgba, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
assert.equal(info.width, W); assert.equal(info.height, H); assert.equal(info.channels, 4);
function px(buf, w, x, y) { const o = (y * w + x) * 4; return [...buf.subarray(o, o + 4)]; }
for (let i = 0; i < BLOCKS.length; i++) {
  assert.deepEqual(px(rgba, W, i * 20 + 5, 5), [...BLOCKS[i].rgb, 255], BLOCKS[i].name);
  assert.deepEqual(px(rgba, W, i * 20 + 15, 25), [...BLOCKS[i].rgb, 255], BLOCKS[i].name + ' second cell');
}
console.log('fixture decoded: all 8 blocks exact at cell-10 sample points (x=block*20+5/15, y=5/25)');

// --- replicate processor maths ---
const DOT = [5, 28, 44, 255];
const PAPER = [255, 255, 255, 255];
function clampCell(v) {
  const n = Number(v);
  const num = Number.isFinite(n) ? n : 10; // num('cellSize',10)
  return Math.max(4, Math.min(40, Math.round(num)));
}
assert.equal(clampCell(10), 10);
assert.equal(clampCell(1), 4);
assert.equal(clampCell(100), 40);
assert.equal(clampCell(10.6), 11);
assert.equal(clampCell(3.4), 4);
assert.equal(clampCell('x'), 10);
assert.equal(clampCell(undefined), 10);
console.log('cell clamp: 1->4, 100->40, 10.6->11, non-numeric->10 (fallback in num())');

function halftone(buf, w, h, cell) {
  const centres = [];
  const dots = [];
  for (let y = cell / 2; y < h; y += cell) {
    for (let x = cell / 2; x < w; x += cell) {
      const sx = Math.floor(x), sy = Math.floor(y);
      const idx = (sy * w + sx) * 4;
      const r = buf[idx], g = buf[idx + 1], b = buf[idx + 2];
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const radius = Math.max(0, (1 - lum) * (cell / 2) * 0.95);
      const drawn = radius > 0.4;
      centres.push({ x, y, sx, sy, r, g, b, lum, radius, drawn });
      if (drawn) dots.push({ x, y, radius });
    }
  }
  // simulated raster: pixel-centre inside circle = dot colour (NOT canvas AA)
  const out = Buffer.alloc(w * h * 4);
  for (let py = 0; py < h; py++) for (let px_ = 0; px_ < w; px_++) {
    const cx = px_ + 0.5, cy = py + 0.5;
    let inside = false;
    for (const d of dots) {
      const dx = cx - d.x, dy = cy - d.y;
      if (dx * dx + dy * dy <= d.radius * d.radius) { inside = true; break; }
    }
    const o = (py * w + px_) * 4;
    const c = inside ? DOT : PAPER;
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
  }
  return { centres, out };
}

// --- cell = 10 (default) ---
{
  const { centres, out } = halftone(rgba, W, H, 10);
  const xs = [...new Set(centres.map(c => c.x))];
  const ys = [...new Set(centres.map(c => c.y))];
  assert.deepEqual(xs, [5, 15, 25, 35, 45, 55, 65, 75, 85, 95, 105, 115, 125, 135, 145, 155]);
  assert.deepEqual(ys, [5, 15, 25, 35]);
  console.log(`cell10 grid pitch 10px: xs ${xs[0]}..${xs.at(-1)} (${xs.length} cols), ys ${ys.join(',')} (${ys.length} rows), centres=${centres.length}`);

  const expected = [
    { name: 'black', x: 5, lum: 0, radius: 4.75, drawn: true },
    { name: 'blue', x: 25, lum: 0.114, radius: 4.2085, drawn: true },
    { name: 'red', x: 45, lum: 0.299, radius: 3.32975, drawn: true },
    { name: 'gray128', x: 65, lum: 128 / 255, radius: (1 - 128 / 255) * 4.75, drawn: true },
    { name: 'rust', x: 85, lum: 137.08 / 255, radius: (1 - 137.08 / 255) * 4.75, drawn: true },
    { name: 'green', x: 105, lum: 0.587, radius: 1.96175, drawn: true },
    { name: 'gray240', x: 125, lum: 240 / 255, radius: (1 - 240 / 255) * 4.75, drawn: false },
    { name: 'white', x: 145, lum: 1, radius: 0, drawn: false },
  ];
  for (const e of expected) {
    const c = centres.find(c => c.x === e.x && c.y === 5);
    assert.ok(c, e.name);
    assert.equal(c.sx, e.x); assert.equal(c.sy, 5);
    assert.ok(Math.abs(c.lum - e.lum) < 1e-9, `${e.name} lum ${c.lum} vs ${e.lum}`);
    assert.ok(Math.abs(c.radius - e.radius) < 1e-9, `${e.name} radius ${c.radius} vs ${e.radius}`);
    assert.equal(c.drawn, e.drawn, e.name);
    // centre pixel: drawn radii here are >=1.96 (pixel square fully inside: far corner dist 1.414 < radius)
    // or not drawn at all -> solid expectation is safe for canvas AA too.
    const want = e.drawn ? DOT : PAPER;
    assert.deepEqual(px(out, W, c.sx, c.sy), want, `${e.name} simulated centre`);
    const areaFrac = Math.PI * c.radius * c.radius / 100;
    console.log(` cell10 ${e.name.padEnd(8)} sample(${c.sx},${c.sy}) rgb(${c.r},${c.g},${c.b}) lum=${c.lum.toFixed(4)} radius=${c.radius.toFixed(4)} drawn=${c.drawn} centre=${c.drawn ? 'dot #051c2c' : 'paper #ffffff'} dotArea/cell=${areaFrac.toFixed(3)}`);
  }
  // corners are paper in simulation (also far from any dot in canvas geometry)
  assert.deepEqual(px(out, W, 0, 0), PAPER);
  assert.deepEqual(px(out, W, 159, 0), PAPER);
  assert.deepEqual(px(out, W, 0, 39), PAPER);
  assert.deepEqual(px(out, W, 159, 39), PAPER);
  console.log(' cell10 corners PAPER (white background) in simulation');
  // threshold algebra
  const thr = 1 - 0.4 / 4.75;
  console.log(` radius>0.4 at cell10 iff lum < ${thr.toFixed(6)}; gray240 lum=${(240/255).toFixed(4)} radius=${((1-240/255)*4.75).toFixed(4)} skipped; max diameter 9.5 < pitch 10 (0.95 factor)`);
  assert.ok(((1 - 240 / 255) * 4.75) <= 0.4);
}

// --- cell = 20 (custom run) ---
{
  const { centres, out } = halftone(rgba, W, H, 20);
  const xs = [...new Set(centres.map(c => c.x))];
  assert.deepEqual(xs, [10, 30, 50, 70, 90, 110, 130, 150]);
  console.log(`cell20 grid pitch 20px: xs ${xs.join(',')}, centres=${centres.length}`);
  const expected = [
    { name: 'black', x: 10, radius: 9.5, drawn: true, solid: true },
    { name: 'blue', x: 30, radius: (1 - 0.114) * 9.5, drawn: true, solid: true },
    { name: 'red', x: 50, radius: (1 - 0.299) * 9.5, drawn: true, solid: true },
    { name: 'gray128', x: 70, radius: (1 - 128 / 255) * 9.5, drawn: true, solid: true },
    { name: 'rust', x: 90, radius: (1 - 137.08 / 255) * 9.5, drawn: true, solid: true },
    { name: 'green', x: 110, radius: (1 - 0.587) * 9.5, drawn: true, solid: true },
    { name: 'gray240', x: 130, radius: (1 - 240 / 255) * 9.5, drawn: true, solid: false },
    { name: 'white', x: 150, radius: 0, drawn: false, solid: true },
  ];
  for (const e of expected) {
    const c = centres.find(c => c.x === e.x && c.y === 10);
    assert.ok(Math.abs(c.radius - e.radius) < 1e-9, `${e.name} r20 ${c.radius}`);
    assert.equal(c.drawn, e.drawn, e.name);
    if (e.solid) {
      assert.deepEqual(px(out, W, c.sx, c.sy), e.drawn ? DOT : PAPER, `${e.name} cell20 centre`);
    }
    console.log(` cell20 ${e.name.padEnd(8)} sample(${c.sx},${c.sy}) lum=${c.lum.toFixed(4)} radius=${c.radius.toFixed(4)} drawn=${c.drawn}${e.solid ? '' : ' (sub-pixel radius: centre pixel only partially covered, NOT asserted solid)'}`);
  }
}

// --- single-pixel sampling (no cell averaging), synthetic in-memory ---
{
  const w = 20, h = 10;
  const buf = Buffer.alloc(w * h * 4, 255); // white
  const set = (x, y, [r, g, b]) => { const o = (y * w + x) * 4; buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; };
  // cell A (x 0-9): all white except sampled centre pixel (5,5) black
  set(5, 5, [0, 0, 0]);
  // cell B (x 10-19): all black except sampled centre pixel (15,5) white
  for (let y = 0; y < h; y++) for (let x = 10; x < 20; x++) set(x, y, [0, 0, 0]);
  set(15, 5, [255, 255, 255]);
  const { centres } = halftone(buf, w, h, 10);
  const a = centres.find(c => c.x === 5), bcell = centres.find(c => c.x === 15);
  assert.equal(a.lum, 0); assert.equal(a.drawn, true);
  assert.equal(bcell.lum, 1); assert.equal(bcell.drawn, false);
  console.log('single-sample proof (replication): centre-black/white-rest cell -> radius 4.75 drawn; centre-white/black-rest cell -> radius 0 skipped. Neighbour pixels in the cell do not change the dot.');
}

// --- edge: no centre when dimension <= cell/2 ---
{
  const { centres } = halftone(Buffer.alloc(4 * 4 * 4, 0), 4, 4, 10);
  assert.equal(centres.length, 0);
  console.log('edge: 4x4 at cell10 -> first centre (5,5) is outside, zero dots (loop condition x<width, y<height)');
}

console.log('PROBE OK');
