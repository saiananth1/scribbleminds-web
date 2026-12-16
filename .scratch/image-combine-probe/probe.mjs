// Probe for image-combine landing (slug 'image-combine').
// Code mirrored: src/tools/suite/images-workbench-suite.ts lines 216-249
//   files.length < 2 -> 'Choose 2 or more images to join together.'
//   direction = values.direction || 'vertical'  (registry: vertical|horizontal, initial vertical)
//   gap = clamp(round(gap), 0, 120)            (registry initial 12, min 0, max 120, step 2)
//   bitmaps = Promise.all(files.slice(0,12).map(f => createImageBitmap(f)))  // only first 12
//   horizontal: w = sum(widths) + gap*(n-1), h = max(heights); draw at (cursor,0), cursor += w+gap
//   vertical:   w = max(widths), h = sum(heights) + gap*(n-1); draw at (0,cursor), cursor += h+gap
//   canvas filled '#ffffff' first; makeCanvas throws over 40,000,000 px:
//     'Image dimensions exceed the 40-megapixel browser canvas limit.'
//   output: PNG 'combined.png', meta `Joined ${n} images (${w} × ${h} px).`
// Honest equivalence: Node/sharp composite at the same integer offsets over a white
// canvas mirrors canvas fill white + drawImage(source-over) at natural size.
// Byte counts differ from the browser canvas PNG encoder; dims + pixels are invariants.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const fixtureDir = path.join(repo, 'tests/fixtures/examples/image-combine');
await mkdir(fixtureDir, { recursive: true });
await mkdir(path.join(here, 'out'), { recursive: true });

const RED = [224, 49, 49, 255];
const BLUE = [34, 81, 255, 255];
const GREEN = [26, 152, 80, 255];
const AMBER = [245, 180, 0, 255];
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

// Fixture A: landscape 200x100, red base, blue 20x20 marker at top-left (0,0).
const aRaw = paint(solid(200, 100, RED), 200, 0, 0, 20, 20, BLUE);
const aPng = await sharp(aRaw, { raw: { width: 200, height: 100, channels: 4 } }).png().toBuffer();
await writeFile(path.join(fixtureDir, 'landscape-red.png'), aPng);

// Fixture B: portrait 120x160, green base, amber 20x20 marker at bottom-right (100,140).
const bRaw = paint(solid(120, 160, GREEN), 120, 100, 140, 20, 20, AMBER);
const bPng = await sharp(bRaw, { raw: { width: 120, height: 160, channels: 4 } }).png().toBuffer();
await writeFile(path.join(fixtureDir, 'portrait-green.png'), bPng);

console.log(`A landscape-red.png 200x100 bytes=${aPng.length} px(10,10)=${await pixel(aPng, 10, 10)} px(100,50)=${await pixel(aPng, 100, 50)}`);
console.log(`B portrait-green.png 120x160 bytes=${bPng.length} px(110,150)=${await pixel(bPng, 110, 150)} px(60,80)=${await pixel(bPng, 60, 80)}`);

// Mirror the processor at gap=20 for both layouts.
const gap = 20;
async function combine(direction) {
  const dims = direction === 'horizontal'
    ? { w: 200 + 120 + gap * 1, h: Math.max(100, 160) }
    : { w: Math.max(200, 120), h: 100 + 160 + gap * 1 };
  const layers = direction === 'horizontal'
    ? [{ input: aPng, left: 0, top: 0 }, { input: bPng, left: 200 + gap, top: 0 }]
    : [{ input: aPng, left: 0, top: 0 }, { input: bPng, left: 0, top: 100 + gap }];
  const out = await sharp({ create: { width: dims.w, height: dims.h, channels: 4, background: WHITE } })
    .composite(layers).png().toBuffer();
  console.log(`${direction} gap=${gap}: ${dims.w}x${dims.h} bytes=${out.length}`);
  await writeFile(path.join(here, 'out', `combined-${direction}.png`), out);
  return out;
}

const horiz = await combine('horizontal'); // expect 340x160, B at x=220
console.log(' horiz px(10,10) blue-marker A:', await pixel(horiz, 10, 10), eq(await pixel(horiz, 10, 10), BLUE));
console.log(' horiz px(100,50) red A:', await pixel(horiz, 100, 50), eq(await pixel(horiz, 100, 50), RED));
console.log(' horiz px(210,10) white gap column:', await pixel(horiz, 210, 10), eq(await pixel(horiz, 210, 10), WHITE));
console.log(' horiz px(10,120) white below shorter A:', await pixel(horiz, 10, 120), eq(await pixel(horiz, 10, 120), WHITE));
console.log(' horiz px(230,10) green B top-aligned:', await pixel(horiz, 230, 10), eq(await pixel(horiz, 230, 10), GREEN));
console.log(' horiz px(330,150) amber B marker:', await pixel(horiz, 330, 150), eq(await pixel(horiz, 330, 150), AMBER));
console.log(' horiz px(339,159) amber corner:', await pixel(horiz, 339, 159));

const vert = await combine('vertical'); // expect 200x280, B at y=120
console.log(' vert px(10,10) blue-marker A:', await pixel(vert, 10, 10), eq(await pixel(vert, 10, 10), BLUE));
console.log(' vert px(100,50) red A:', await pixel(vert, 100, 50), eq(await pixel(vert, 100, 50), RED));
console.log(' vert px(10,110) white gap row:', await pixel(vert, 10, 110), eq(await pixel(vert, 10, 110), WHITE));
console.log(' vert px(10,130) green B left-aligned:', await pixel(vert, 10, 130), eq(await pixel(vert, 10, 130), GREEN));
console.log(' vert px(150,150) white right of narrower B:', await pixel(vert, 150, 150), eq(await pixel(vert, 150, 150), WHITE));
console.log(' vert px(110,270) amber B marker:', await pixel(vert, 110, 270), eq(await pixel(vert, 110, 270), AMBER));
console.log(' vert px(119,279) amber corner:', await pixel(vert, 119, 279));

// Defaults (vertical, gap 12): dims only, arithmetic check.
console.log('default vertical gap12 dims: ', Math.max(200, 120), 'x', 100 + 160 + 12);

// Transparency flattening mirror: transparent input over white canvas -> white (code fills white first).
const clearRaw = Buffer.alloc(120 * 160 * 4, 0); // fully transparent
const clearPng = await sharp(clearRaw, { raw: { width: 120, height: 160, channels: 4 } }).png().toBuffer();
const overWhite = await sharp({ create: { width: 120, height: 160, channels: 4, background: WHITE } })
  .composite([{ input: clearPng, left: 0, top: 0 }]).png().toBuffer();
console.log('transparent-over-white px(60,80):', await pixel(overWhite, 60, 80), '(white fill wins; output has no transparent option)');

// Over-count mirror: files.slice(0,12) — a 13th file is silently unused, meta would read Joined 12.
console.log('over-count: 13 files -> slice(0,12).length =', Array.from({ length: 13 }).slice(0, 12).length, '(no error in code)');
