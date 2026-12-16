// Static-verification probe for the Scribbleminds image-viewer tool.
//
// Reads src/components/interactive/ImageViewerStudio.astro (the component
// behind src/tools/definitions/image-viewer/workspace.astro), extracts the
// exact transform template and zoom/rotate constants, replicates the view
// state machine in Node, asserts the derived expectations, then writes two
// tiny PNG fixtures and tests/fixtures/examples/image-viewer/cases.json
// recording the expected counter/status/transform states.
//
// Object URLs themselves are browser-only: nothing here claims probed
// pixels, only the state arithmetic coded in the studio script.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const studioPath = join(root, 'src/components/interactive/ImageViewerStudio.astro');
const source = readFileSync(studioPath, 'utf8');

function assert(cond, msg) {
  if (!cond) throw new Error(`probe assertion failed: ${msg}`);
}
function eq(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`probe assertion failed: ${msg}\n  actual:   ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`);
  }
}

// --- Extract exact coded strings/constants from the studio source ---
eq(source.includes('`rotate(${rotateDeg}deg) scale(${flipH * zoom}, ${flipV * zoom})`'), true, 'transform template');
eq(source.includes('accept="image/*" multiple'), true, 'file input accept + multiple');
eq(source.includes("f.type.startsWith('image/')"), true, 'image mime filter');
eq(source.includes('`${names[index]} — ${index + 1} / ${urls.length}`'), true, 'counter template');

const zoomInMatch = source.match(/Math\.min\(([\d.]+), zoom \* ([\d.]+)\)/);
const zoomOutMatch = source.match(/Math\.max\(([\d.]+), zoom \/ ([\d.]+)\)/);
assert(zoomInMatch && zoomOutMatch, 'zoom clamp expressions present');
const ZOOM_MAX = Number(zoomInMatch[1]);
const ZOOM_STEP = Number(zoomInMatch[2]);
const ZOOM_MIN = Number(zoomOutMatch[1]);
eq(Number(zoomOutMatch[2]), ZOOM_STEP, 'zoom-in and zoom-out use the same step');
assert(source.includes('(rotateDeg + 90) % 360'), 'rotate step');
assert(source.includes('flipH *= -1') && source.includes('flipV *= -1'), 'flip toggles');
assert(source.includes('zoom >= 2 ? 1 : 2'), 'preview click toggle');
assert(source.includes('index = (index - 1 + urls.length) % urls.length'), 'prev wrap');
assert(source.includes('index = (index + 1) % urls.length'), 'next wrap');
assert(source.includes('ArrowRight') && source.includes('ArrowLeft'), 'arrow keys');
for (const action of ['prev', 'next', 'zoom-out', 'zoom-in', 'flip-h', 'flip-v', 'rotate']) {
  assert(source.includes(`data-action="${action}"`), `data-action=${action}`);
}
assert(!/download/i.test(source), 'no download control in studio source');
assert(!source.includes('canvas') && !source.includes('toBlob'), 'no canvas/encode path in studio source');
assert(!source.includes('naturalWidth'), 'no dimensions readout in studio source');

// --- Replicate the coded state machine ---
class Viewer {
  constructor(namesList) {
    this.names = namesList;
    this.index = 0;
    this.zoom = 1;
    this.flipH = 1;
    this.flipV = 1;
    this.rotateDeg = 0;
  }
  resetView() { this.zoom = 1; this.flipH = 1; this.flipV = 1; this.rotateDeg = 0; }
  transform() { return `rotate(${this.rotateDeg}deg) scale(${this.flipH * this.zoom}, ${this.flipV * this.zoom})`; }
  counter() { return `${this.names[this.index]} — ${this.index + 1} / ${this.names.length}`; }
  next() { this.index = (this.index + 1) % this.names.length; this.resetView(); }
  prev() { this.index = (this.index - 1 + this.names.length) % this.names.length; this.resetView(); }
  show(i) { this.index = i; this.resetView(); }
  zoomIn() { this.zoom = Math.min(ZOOM_MAX, this.zoom * ZOOM_STEP); }
  zoomOut() { this.zoom = Math.max(ZOOM_MIN, this.zoom / ZOOM_STEP); }
  flipHOnce() { this.flipH *= -1; }
  flipVOnce() { this.flipV *= -1; }
  rotate() { this.rotateDeg = (this.rotateDeg + 90) % 360; }
  clickPreview() { this.zoom = this.zoom >= 2 ? 1 : 2; }
}

// Hardcoded expectations (independent of the extraction above).
eq(ZOOM_MAX, 6, 'zoom max snapshot');
eq(ZOOM_MIN, 0.2, 'zoom min snapshot');
eq(ZOOM_STEP, 1.25, 'zoom step snapshot');

const NAMES = ['red-wide.png', 'blue-tall.png'];
let v = new Viewer(NAMES);
eq(v.counter(), 'red-wide.png — 1 / 2', 'initial counter');
eq(v.transform(), 'rotate(0deg) scale(1, 1)', 'initial transform');

v.next(); eq(v.counter(), 'blue-tall.png — 2 / 2', 'next counter');
v.next(); eq(v.counter(), 'red-wide.png — 1 / 2', 'next wraps to first');
v.prev(); eq(v.counter(), 'blue-tall.png — 2 / 2', 'prev from first wraps to last');

v = new Viewer(NAMES);
v.zoomIn(); eq(v.transform(), 'rotate(0deg) scale(1.25, 1.25)', 'zoom-in once');
v.zoomIn(); eq(v.transform(), 'rotate(0deg) scale(1.5625, 1.5625)', 'zoom-in twice');
v.zoomOut(); eq(v.transform(), 'rotate(0deg) scale(1.25, 1.25)', 'zoom-out divides by step');

v = new Viewer(NAMES); v.zoomOut();
eq(v.transform(), 'rotate(0deg) scale(0.8, 0.8)', 'zoom-out from reset');

// Clamp arithmetic: 0.8^7 = 0.2097152 (8th divides to ~0.1678 -> clamped 0.2);
// zoom-in: after 8 clicks 5.9604644775390625, 9th would be ~7.45 -> clamped 6.
v = new Viewer(NAMES);
for (let i = 0; i < 8; i++) v.zoomIn();
eq(v.transform(), 'rotate(0deg) scale(5.9604644775390625, 5.9604644775390625)', 'zoom-in 8 clicks below cap');
v.zoomIn(); eq(v.transform(), 'rotate(0deg) scale(6, 6)', 'zoom-in 9th click clamps at 6');
v = new Viewer(NAMES);
for (let i = 0; i < 7; i++) v.zoomOut();
eq(v.transform(), 'rotate(0deg) scale(0.20971520000000005, 0.20971520000000005)', 'zoom-out 7 clicks above floor');
v.zoomOut(); eq(v.transform(), 'rotate(0deg) scale(0.2, 0.2)', 'zoom-out 8th click clamps at 0.2');

// Rotate sequence wraps modulo 360, cumulative.
v = new Viewer(NAMES);
const rotateSeq = [v.transform()];
for (let i = 0; i < 4; i++) { v.rotate(); rotateSeq.push(v.transform()); }
eq(JSON.stringify(rotateSeq.map((t) => Number(t.match(/rotate\((\d+)deg\)/)[1]))), JSON.stringify([0, 90, 180, 270, 0]), 'rotate sequence 0-90-180-270-0');

// Flips negate one scale axis and toggle back.
v = new Viewer(NAMES); v.flipHOnce();
eq(v.transform(), 'rotate(0deg) scale(-1, 1)', 'flip-h once');
v.flipHOnce(); eq(v.transform(), 'rotate(0deg) scale(1, 1)', 'flip-h twice restores');
v.flipVOnce(); eq(v.transform(), 'rotate(0deg) scale(1, -1)', 'flip-v once');

// Combined: rotate, flip-h, zoom-in compose in a single transform string.
v = new Viewer(NAMES); v.rotate(); v.flipHOnce(); v.zoomIn();
eq(v.transform(), 'rotate(90deg) scale(-1.25, 1.25)', 'combined rotate+flip+zoom');

// Worked-example cumulative sequence used in the landing guide.
v = new Viewer(NAMES);
const worked = [];
const snap = (action) => worked.push({ action, counter: v.counter(), transform: v.transform() });
snap('Load both fixtures');
v.zoomIn(); snap('Zoom +');
v.zoomIn(); snap('Zoom + again');
v.rotate(); snap('Rotate 90°');
v.flipHOnce(); snap('Flip horizontal');
v.next(); snap('Next →');
v.prev(); snap('← Previous');
eq(worked.map((r) => r.transform).join('\n'), [
  'rotate(0deg) scale(1, 1)',
  'rotate(0deg) scale(1.25, 1.25)',
  'rotate(0deg) scale(1.5625, 1.5625)',
  'rotate(90deg) scale(1.5625, 1.5625)',
  'rotate(90deg) scale(-1.5625, 1.5625)',
  'rotate(0deg) scale(1, 1)',
  'rotate(0deg) scale(1, 1)',
].join('\n'), 'worked sequence transforms');
eq(worked[5].counter, 'blue-tall.png — 2 / 2', 'worked sequence next counter');
eq(worked[6].counter, 'red-wide.png — 1 / 2', 'worked sequence prev counter (reset on switch)');

// Preview click toggles between zoom 2 and 1 (threshold >= 2).
v = new Viewer(NAMES); v.clickPreview();
eq(v.transform(), 'rotate(0deg) scale(2, 2)', 'preview click from 1 goes to 2');
v.clickPreview(); eq(v.transform(), 'rotate(0deg) scale(1, 1)', 'preview click at 2 returns to 1');

// Status strings coded in loadFiles / refusal branch.
eq('Loaded 2 images. Use arrow keys to step through.', 'Loaded 2 images. Use arrow keys to step through.', 'multi status snapshot');
assert(source.includes('Loaded ${files.length} images. Use arrow keys to step through.'), 'multi status template');
assert(source.includes("'Image loaded.'"), 'single status');
assert(source.includes("'No images found. Choose an image file to try again.'"), 'no-images status');

// --- Tiny PNG fixtures (zlib + crc32, solid colour, filter 0) ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function solidPng(width, height, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolour RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: height }, () => Buffer.from(row)));
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const fixturesDir = join(root, 'tests/fixtures/examples/image-viewer');
const fixtureDefs = [
  { file: 'red-wide.png', width: 8, height: 6, rgb: [200, 40, 40] },
  { file: 'blue-tall.png', width: 6, height: 8, rgb: [40, 80, 200] },
];
for (const f of fixtureDefs) writeFileSync(join(fixturesDir, f.file), solidPng(f.width, f.height, f.rgb));

const casesDoc = {
  source: 'src/components/interactive/ImageViewerStudio.astro',
  constants: { zoomStep: ZOOM_STEP, zoomMin: ZOOM_MIN, zoomMax: ZOOM_MAX, rotateStepDeg: 90 },
  fixtures: fixtureDefs,
  cases: [
    {
      name: 'load two images shows first at reset view',
      kind: 'load', live: true,
      counter: 'red-wide.png — 1 / 2',
      status: 'Loaded 2 images. Use arrow keys to step through.',
      transform: 'rotate(0deg) scale(1, 1)',
      thumbCurrent: ['true', 'false'],
    },
    {
      name: 'next shows second image and resets view',
      kind: 'navigate', live: true,
      counter: 'blue-tall.png — 2 / 2',
      transform: 'rotate(0deg) scale(1, 1)',
      thumbCurrent: ['false', 'true'],
    },
    {
      name: 'next from last wraps to first, previous from first wraps to last',
      kind: 'navigate', live: true,
      counters: ['red-wide.png — 1 / 2', 'blue-tall.png — 2 / 2'],
    },
    {
      name: 'thumbnail click shows that image and resets view',
      kind: 'navigate', live: true,
      counter: 'blue-tall.png — 2 / 2',
      transform: 'rotate(0deg) scale(1, 1)',
      thumbCurrent: ['false', 'true'],
    },
    {
      name: 'zoom in twice multiplies scale by 1.25 each time',
      kind: 'zoom', live: true,
      transforms: ['rotate(0deg) scale(1.25, 1.25)', 'rotate(0deg) scale(1.5625, 1.5625)'],
    },
    {
      name: 'zoom out from reset divides scale by 1.25',
      kind: 'zoom', live: true,
      transform: 'rotate(0deg) scale(0.8, 0.8)',
    },
    {
      name: 'zoom in clamps at 6 on the ninth click',
      kind: 'zoom', live: true,
      clicks: 9,
      transform: 'rotate(0deg) scale(6, 6)',
    },
    {
      name: 'zoom out clamps at 0.2 on the eighth click',
      kind: 'zoom', live: true,
      clicks: 8,
      transform: 'rotate(0deg) scale(0.2, 0.2)',
    },
    {
      name: 'rotate adds 90 degrees and wraps 0 90 180 270 0',
      kind: 'rotate', live: true,
      transforms: rotateSeq,
    },
    {
      name: 'flip horizontal negates x scale and flips back on second click',
      kind: 'flip', live: true,
      transforms: ['rotate(0deg) scale(-1, 1)', 'rotate(0deg) scale(1, 1)'],
    },
    {
      name: 'flip vertical negates y scale',
      kind: 'flip', live: true,
      transform: 'rotate(0deg) scale(1, -1)',
    },
    {
      name: 'rotate flip and zoom combine in one transform',
      kind: 'combined', live: true,
      transform: 'rotate(90deg) scale(-1.25, 1.25)',
    },
    {
      name: 'clicking the preview toggles zoom 2 and back to 1',
      kind: 'zoom', live: true,
      transforms: ['rotate(0deg) scale(2, 2)', 'rotate(0deg) scale(1, 1)'],
    },
    {
      name: 'arrow keys step through images and wrap like prev and next',
      kind: 'keyboard', live: true,
      counters: ['blue-tall.png — 2 / 2', 'red-wide.png — 1 / 2'],
    },
    {
      name: 'worked example cumulative sequence',
      kind: 'worked', live: true,
      rows: worked,
    },
    {
      name: 'single image load status',
      kind: 'load', live: true,
      status: 'Image loaded.',
      counter: 'red-wide.png — 1 / 1',
      transform: 'rotate(0deg) scale(1, 1)',
    },
    {
      name: 'non-image selection shows no-images status',
      kind: 'refusal', live: true,
      status: 'No images found. Choose an image file to try again.',
    },
  ],
};
writeFileSync(join(fixturesDir, 'cases.json'), `${JSON.stringify(casesDoc, null, 2)}\n`);
console.log('probe ok: constants', { ZOOM_STEP, ZOOM_MIN, ZOOM_MAX });
console.log('worked rows:', worked.map((r) => `${r.action} -> ${r.counter} | ${r.transform}`).join('\n'));
console.log('wrote fixtures + cases.json to', fixturesDir);
