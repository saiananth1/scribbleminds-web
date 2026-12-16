// Probe for contact-sheet landing (slug 'contact-sheet').
// Code mirrored: src/tools/suite/images-extras.ts lines 4-5, 31-33, 296-299, 534-566
//   files.length < 2 -> 'Choose two or more images for a contact sheet.'
//   loadBitmaps = Promise.all(files.slice(0,20).map(f => createImageBitmap(f))) // MAX_FILES=20, no options object
//   cellW = clamp(round(num('cellWidth',320)),120,600); labelH=28 (fixed, no control)
//   cols  = clamp(round(num('columns', ceil(sqrt(n)))),1,6)   // registry UI starts at 3 / 320
//   rows  = ceil(n/cols); cellH = cellW+labelH
//   canvas = cols*cellW+20 x rows*cellH+20, filled '#ffffff' first
//   per image i: col=i%cols, row=floor(i/cols), x=10+col*cellW, y=10+row*cellH
//   scale = min(cellW/width, cellW/height)  // contain/fit in the cellW x cellW square, may upscale
//   drawImage(bitmap, x+(cellW-w)/2, y+(cellW-h)/2, w, h)  // centred, never cropped
//   label: fillStyle '#334155', font '400 15px Inter, sans-serif', textAlign 'center',
//          fillText(files[i].name.slice(0,40), x+cellW/2, y+cellW+20)
//   makeCanvas throws over 40,000,000 px: 'Image exceeds the 40-megapixel browser canvas limit.'
//   output: PNG 'contact-sheet.png', meta `Contact sheet of ${n} images (${cols} columns).`
// Honest equivalence: Node/sharp resizes each thumbnail with the same scale rule and composites
// at the same offsets over a white canvas. Canvas text labels CANNOT be mirrored here (font
// rendering differs), so the probe draws no label text and pixel checks avoid label glyphs
// (label-strip corners only). Byte counts differ from the browser canvas PNG encoder;
// dimensions and thumbnail pixels are the invariants.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const fixtureDir = path.join(repo, 'tests/fixtures/examples/contact-sheet');
await mkdir(fixtureDir, { recursive: true });
await mkdir(path.join(here, 'out'), { recursive: true });

const RED = [224, 49, 49, 255];
const BLUE = [34, 81, 255, 255];
const GREEN = [26, 152, 80, 255];
const AMBER = [245, 180, 0, 255];
const PURPLE = [146, 64, 222, 255];
const BLACK = [17, 17, 17, 255];
const WHITE = [255, 255, 255, 255];

function solid(w, h, rgba) {
  const buf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) buf.set(rgba, i * 4);
  return buf;
}
function paint(buf, w, x0, y0, pw, ph, rgba) {
  for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++) buf.set(rgba, (y * w + x) * 4);
  return buf;
}
async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function check(label, buffer, x, y, expected) {
  const got = await pixel(buffer, x, y);
  console.log(`${label} px(${x},${y})=${got} expected=${expected} ${eq(got, expected) ? 'OK' : 'MISMATCH'}`);
  if (!eq(got, expected)) process.exitCode = 1;
}

// Fixture A: landscape 400x200 red, blue 40x40 marker top-left (0,0).
const aRaw = paint(solid(400, 200, RED), 400, 0, 0, 40, 40, BLUE);
const aPng = await sharp(aRaw, { raw: { width: 400, height: 200, channels: 4 } }).png().toBuffer();
await writeFile(path.join(fixtureDir, 'landscape-red.png'), aPng);
console.log(`A landscape-red.png 400x200 bytes=${aPng.length}`);

// Fixture B: portrait 200x400 green, amber 40x40 marker bottom-right (160,360).
const bRaw = paint(solid(200, 400, GREEN), 200, 160, 360, 40, 40, AMBER);
const bPng = await sharp(bRaw, { raw: { width: 200, height: 400, channels: 4 } }).png().toBuffer();
await writeFile(path.join(fixtureDir, 'portrait-green.png'), bPng);
console.log(`B portrait-green.png 200x400 bytes=${bPng.length}`);

// Fixture C: square 100x100 purple, black 20x20 marker bottom-left (0,80). Smaller than cell -> upscaled.
const cRaw = paint(solid(100, 100, PURPLE), 100, 0, 80, 20, 20, BLACK);
const cPng = await sharp(cRaw, { raw: { width: 100, height: 100, channels: 4 } }).png().toBuffer();
await writeFile(path.join(fixtureDir, 'square-purple.png'), cPng);
console.log(`C square-purple.png 100x100 bytes=${cPng.length}`);

await check('A fixture marker', aPng, 10, 10, BLUE);
await check('A fixture base', aPng, 200, 100, RED);
await check('B fixture marker', bPng, 180, 380, AMBER);
await check('B fixture base', bPng, 100, 200, GREEN);
await check('C fixture marker', cPng, 10, 90, BLACK);
await check('C fixture base', cPng, 50, 50, PURPLE);

const inputs = [
  { buf: aPng, w: 400, h: 200 },
  { buf: bPng, w: 200, h: 400 },
  { buf: cPng, w: 100, h: 100 },
];
const names = ['landscape-red.png', 'portrait-green.png', 'square-purple.png'];

// Mirror the processor (no label text drawn).
async function sheet({ cols, cellW, label }) {
  const labelH = 28;
  const n = inputs.length;
  const rows = Math.ceil(n / cols);
  const cellH = cellW + labelH;
  const W = cols * cellW + 20;
  const H = rows * cellH + 20;
  const layers = [];
  inputs.forEach((inp, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 10 + col * cellW;
    const y = 10 + row * cellH;
    const scale = Math.min(cellW / inp.w, cellW / inp.h);
    const w = Math.round(inp.w * scale);
    const h = Math.round(inp.h * scale);
    const left = Math.round(x + (cellW - w) / 2);
    const top = Math.round(y + (cellW - h) / 2);
    console.log(`${label} img${i} ${names[i]} cell(${x},${y}) scale=${scale} drawn ${w}x${h} at (${left},${top}) label-baseline y=${y + cellW + 20}`);
    layers.push({ inp, w, h, left, top });
  });
  const resized = await Promise.all(layers.map(async (l) => ({
    input: await sharp(l.inp.buf).resize(l.w, l.h).png().toBuffer(),
    left: l.left,
    top: l.top,
  })));
  const out = await sharp({ create: { width: W, height: H, channels: 4, background: WHITE } })
    .composite(resized).png().toBuffer();
  console.log(`${label}: ${W}x${H} bytes=${out.length} meta="Contact sheet of ${n} images (${cols} columns)." (probe omits label glyphs)`);
  await writeFile(path.join(here, 'out', `${label}.png`), out);
  return out;
}

// Worked example: columns 2, cellWidth 200 -> 420x476, last row has one empty slot.
const worked = await sheet({ cols: 2, cellW: 200, label: 'worked-cols2-cell200' });
await check('worked A blue marker (scaled 20x20 at drawn TL)', worked, 15, 65, BLUE);
await check('worked A red centre of drawn image', worked, 110, 110, RED);
await check('worked white above centred-to-fit A', worked, 110, 20, WHITE);
await check('worked A drawn bottom edge corner', worked, 209, 159, RED);
await check('worked white below A (inside first square cell)', worked, 110, 175, WHITE);
await check('worked B green centre of drawn image', worked, 310, 110, GREEN);
await check('worked B amber marker (scaled 20x20 at drawn BR)', worked, 350, 200, AMBER);
await check('worked B amber drawn corner', worked, 359, 209, AMBER);
await check('worked white left of centred B', worked, 230, 110, WHITE);
await check('worked white right of centred B', worked, 380, 110, WHITE);
await check('worked C purple upscaled centre', worked, 110, 338, PURPLE);
await check('worked C black marker (scaled 40x40 bottom-left)', worked, 20, 420, BLACK);
await check('worked C black drawn corner', worked, 10, 437, BLACK);
await check('worked empty last-row slot centre', worked, 310, 338, WHITE);
await check('worked empty last-row slot cell corner', worked, 210, 238, WHITE);
await check('worked outer margin corner', worked, 0, 0, WHITE);
await check('worked outer margin far corner', worked, 419, 475, WHITE);
await check('worked bottom margin row', worked, 310, 470, WHITE);
await check('worked label-strip corner A (glyphs omitted in probe)', worked, 15, 225, WHITE);

// Registry defaults: columns 3, cellWidth 320, same 3 images -> 980x368, one row.
const defaults = await sheet({ cols: 3, cellW: 320, label: 'defaults-cols3-cell320' });
await check('defaults A blue marker', defaults, 20, 100, BLUE);
await check('defaults C purple (upscaled 100->320)', defaults, 810, 180, PURPLE);

// Clamp arithmetic mirrors (processor rounds then clamps; no UI validation needed).
const clampCols = (v) => Math.max(1, Math.min(6, Math.round(v)));
const clampCell = (v) => Math.max(120, Math.min(600, Math.round(v)));
console.log(`clamps: columns 99->${clampCols(99)} 0->${clampCols(0)} 2.6->${clampCols(2.6)}; cellWidth 1000->${clampCell(1000)} 50->${clampCell(50)} 200.4->${clampCell(200.4)}`);
console.log(`rows derived: ceil(3/2)=${Math.ceil(3 / 2)}; ceil(20/6)=${Math.ceil(20 / 6)} (no rows control in registry)`);
console.log(`over-count: files.slice(0,20) of 21 -> ${Array.from({ length: 21 }).slice(0, 20).length} used, meta counts only those (no error in code)`);
let maxPx = 0; let maxCase = '';
for (let n = 2; n <= 20; n++) for (let c = 1; c <= 6; c++) for (let cw = 120; cw <= 600; cw++) {
  const r = Math.ceil(n / c); const px = (c * cw + 20) * (r * (cw + 28) + 20);
  if (px > maxPx) { maxPx = px; maxCase = `n=${n} cols=${c} cellW=${cw} rows=${r} canvas ${c * cw + 20}x${r * (cw + 28) + 20}`; }
}
console.log(`40MP cap reachability: largest canvas the clamps+20-slice allow is ${maxPx.toLocaleString('en-US')} px (${maxCase}) — under 40,000,000, so the shared makeCanvas cap cannot be reached through this tool's controls`);

// Transparency flattening mirror: transparent input over white canvas -> white (code fills white first).
const clearPng = await sharp(solid(100, 100, [0, 0, 0, 0]), { raw: { width: 100, height: 100, channels: 4 } }).png().toBuffer();
const overWhite = await sharp({ create: { width: 100, height: 100, channels: 4, background: WHITE } })
  .composite([{ input: clearPng, left: 0, top: 0 }]).png().toBuffer();
await check('transparent-over-white', overWhite, 50, 50, WHITE);
console.log('done');
