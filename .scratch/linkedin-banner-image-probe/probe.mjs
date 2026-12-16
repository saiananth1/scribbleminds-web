// Probe mirroring the linkedin-banner-image processor:
//   src/tools/suite/registry.ts:4033 (slug linkedin-banner-image, suite social):
//     fields: file (12-extension accept list), mode select cover|fit (initial cover),
//     background color (initial #ffffff); liveRun false; action "Linkedin Banner Image";
//     description "LinkedIn Banner (1584×396) — Profile background banner."
//   src/tools/suite/social-extras.ts:
//     PLATFORM_SIZES line 9: 'linkedin-banner-image': [1584, 396, 'LinkedIn banner']
//     drawCover lines 28-33:
//       scale = Math.max(targetW / bitmap.width, targetH / bitmap.height)
//       w = bitmap.width * scale; h = bitmap.height * scale
//       drawImage(bitmap, (targetW - w) / 2, (targetH - h) / 2, w, h)   // no bg fill, no rounding
//     drawFit lines 35-42:
//       fillStyle = background; fillRect(0, 0, targetW, targetH)        // bg drawn first
//       scale = Math.min(targetW / bitmap.width, targetH / bitmap.height)
//       w = bitmap.width * scale; h = bitmap.height * scale
//       drawImage(bitmap, (targetW - w) / 2, (targetH - h) / 2, w, h)   // no rounding
//     processSocialExtras lines 91-116: files[0] only; canvas always targetW x targetH;
//       mode === 'fit' ? drawFit : drawCover (any other value covers);
//       background = String(values.background || '#ffffff');
//       PNG via canvas.toBlob(..., 'image/png'); errors: 'Choose an image file first.' (94),
//       'Canvas unavailable.' (105), 'PNG export failed.' (108);
//       filename `${stem}-${targetW}x${targetH}.png` (stem = source name minus extension);
//       meta `${label}: resized ${bitmap.width}x${bitmap.height} -> ${targetW}x${targetH} (${mode}).`
//     Shared-branch trap: drawCover/drawFit and processSocialExtras also serve
//     instagram-post-image, instagram-story-image, x-post-image, x-header-image,
//     linkedin-post-image, youtube-*-image and social-image-resizer presets; only the
//     [1584, 396] constants and the 'LinkedIn banner' label above are specific to this slug.
//     No safe-area overlay, profile-photo overlap mark or guide lines are drawn anywhere
//     in lines 28-116.
// Geometry below replicates those formulas verbatim (pure form, no canvas) and asserts
// the drawn rects exactly against hardcoded doubles. The PNG fixture is hand-rolled
// (CRC32 + zlib deflate, no encoder library); sharp is used only to decode and verify it.
import { deflateSync } from 'node:zlib';
import { writeFile, mkdir } from 'node:fs/promises';
import { deepStrictEqual } from 'node:assert/strict';
import sharp from 'sharp';

const TARGET_W = 1584;
const TARGET_H = 396;
const BACKGROUND = [255, 255, 255, 255]; // #ffffff initial
const RED = [224, 49, 49, 255];
const GREEN = [22, 163, 74, 255];
const BLUE = [37, 99, 235, 255];

// Verbatim geometry from drawCover (social-extras.ts:28-33), pure form.
function coverRect(bitmapWidth, bitmapHeight) {
  const scale = Math.max(TARGET_W / bitmapWidth, TARGET_H / bitmapHeight);
  const w = bitmapWidth * scale;
  const h = bitmapHeight * scale;
  return { scale, x: (TARGET_W - w) / 2, y: (TARGET_H - h) / 2, w, h };
}

// Verbatim geometry from drawFit (social-extras.ts:35-42), pure form.
// The background fillRect(0, 0, targetW, targetH) precedes the drawImage call.
function fitRect(bitmapWidth, bitmapHeight) {
  const scale = Math.min(TARGET_W / bitmapWidth, TARGET_H / bitmapHeight);
  const w = bitmapWidth * scale;
  const h = bitmapHeight * scale;
  return { scale, x: (TARGET_W - w) / 2, y: (TARGET_H - h) / 2, w, h };
}

// Expected rects: exact doubles produced by the formulas above (no rounding in code).
// 1600x900 (16:9 landscape, narrower than 4:1): cover crops top/bottom, fit pads left/right.
// 400x400 (square/portrait, narrower than 4:1): cover keeps only source y 150..250, fit pads 594px each side.
// 1584x396 (already 4:1): both modes identical at scale 1.
// 100x100 (tiny square): cover enlarges 15.84x and crops top/bottom, fit enlarges 3.96x and pads sides.
// 800x100 (fixture, 8:1 wider than 4:1): cover crops left/right, fit pads top/bottom 99px each.
const EXPECTED = [
  { input: [1600, 900], cover: { scale: 0.99, x: 0, y: -247.5, w: 1584, h: 891 }, fit: { scale: 0.44, x: 440, y: 0, w: 704, h: 396 } },
  { input: [400, 400], cover: { scale: 3.96, x: 0, y: -594, w: 1584, h: 1584 }, fit: { scale: 0.99, x: 594, y: 0, w: 396, h: 396 } },
  { input: [1584, 396], cover: { scale: 1, x: 0, y: 0, w: 1584, h: 396 }, fit: { scale: 1, x: 0, y: 0, w: 1584, h: 396 } },
  { input: [100, 100], cover: { scale: 15.84, x: 0, y: -594, w: 1584, h: 1584 }, fit: { scale: 3.96, x: 594, y: 0, w: 396, h: 396 } },
  { input: [800, 100], cover: { scale: 3.96, x: -792, y: 0, w: 3168, h: 396 }, fit: { scale: 1.98, x: 0, y: 99, w: 1584, h: 198 } },
];

const geometry = EXPECTED.map(({ input: [w, h], cover, fit }) => {
  const actualCover = coverRect(w, h);
  const actualFit = fitRect(w, h);
  deepStrictEqual(actualCover, cover, `cover rect for ${w}x${h}`);
  deepStrictEqual(actualFit, fit, `fit rect for ${w}x${h}`);
  return { input: { width: w, height: h }, cover: actualCover, fit: actualFit };
});
console.log('geometry assertions passed for', geometry.length, 'synthetic sizes');

// --- Hand-rolled PNG fixture: 800x100 RGBA, three vertical bands ---
// x 0-265 red, x 266-532 green, x 533-799 blue. The fixture is 8:1, wider than
// the 4:1 banner, so cover crops source x 200..600 (scale 3.96, drawn 3168x396
// at (-792, 0)) while fit shows the whole width at scale 1.98 into a 1584x198
// rect at (0, 99) over a white fill. The green centre band keeps the exact
// centre pixel unambiguous in both modes.
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function handRolledPng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const stride = width * 4 + 1; // filter byte per scanline
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const W = 800;
const H = 100;
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const c = x < 266 ? RED : x < 533 ? GREEN : BLUE;
    raw.set(c, (y * W + x) * 4);
  }
}
const fixturePng = handRolledPng(W, H, raw);

const fixtureDir = new URL('../../tests/fixtures/examples/linkedin-banner-image/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
const fixtureName = 'panorama-photo.png';
await writeFile(new URL(fixtureName, fixtureDir), fixturePng);

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

// Verify the hand-rolled fixture decodes to the intended source pixels.
deepStrictEqual(await sharp(fixturePng).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })), { format: 'png', width: 800, height: 100 });
deepStrictEqual(await pixel(fixturePng, 0, 0), RED);
deepStrictEqual(await pixel(fixturePng, 265, 50), RED);
deepStrictEqual(await pixel(fixturePng, 266, 50), GREEN);
deepStrictEqual(await pixel(fixturePng, 400, 50), GREEN); // centre source pixel
deepStrictEqual(await pixel(fixturePng, 532, 50), GREEN);
deepStrictEqual(await pixel(fixturePng, 533, 50), BLUE);
deepStrictEqual(await pixel(fixturePng, 799, 99), BLUE);
console.log('fixture source-pixel assertions passed; bytes:', fixturePng.length);

// --- Analytic expected output pixels for the 800x100 fixture ---
// Inverse-map an output point through the drawn rect: sx = (ox - x) / scale.
// Points are chosen away from band seams and rect edges so canvas smoothing
// in the browser cannot blend them.
function classifySource(sx) {
  if (sx < 266) return RED;
  if (sx < 533) return GREEN;
  return BLUE;
}
function expectedPixel(rect, mode, ox, oy) {
  const inside = ox >= rect.x && ox < rect.x + rect.w && oy >= rect.y && oy < rect.y + rect.h;
  if (!inside) return [...BACKGROUND]; // fit letterbox: background fillRect shows
  return [...classifySource((ox - rect.x) / rect.scale)];
}
const cover = coverRect(W, H);
const fit = fitRect(W, H);
const POINTS = {
  cornerTL: [0, 0],
  cornerTR: [1583, 0],
  cornerBL: [0, 395],
  cornerBR: [1583, 395],
  centre: [792, 198],
  centreRowFarLeft: [100, 198],
  centreRowFarRight: [1400, 198],
  centreRowLeft: [396, 198],
  centreRowRight: [1188, 198],
  fitPadTopCentre: [792, 50],
  fitPadBottomCentre: [792, 345],
};
const cases = ['cover', 'fit'].map((mode) => {
  const rect = mode === 'cover' ? cover : fit;
  const pixels = {};
  for (const [name, [x, y]] of Object.entries(POINTS)) {
    if (mode === 'cover' && name.startsWith('fitPad')) continue;
    const expected = expectedPixel(rect, mode, x, y);
    const sx = (x - rect.x) / rect.scale;
    const sy = (y - rect.y) / rect.scale;
    pixels[name] = { at: [x, y], source: [Number(sx.toFixed(4)), Number(sy.toFixed(4))], rgba: expected };
  }
  return {
    mode,
    rect,
    background: mode === 'fit' ? '#ffffff' : null, // cover never fills the background
    meta: `LinkedIn banner: resized 800×100 → 1584×396 (${mode}).`,
    filename: 'panorama-photo-1584x396.png',
    pixels,
  };
});
// Cover corners are the cropped image edges (source sx 200 and ~599.7), never the background.
deepStrictEqual(cases[0].pixels.cornerTL.rgba, RED);
deepStrictEqual(cases[0].pixels.cornerTR.rgba, BLUE);
deepStrictEqual(cases[0].pixels.centre.rgba, GREEN);
deepStrictEqual(cases[0].pixels.centreRowFarLeft.rgba, RED);
deepStrictEqual(cases[0].pixels.centreRowFarRight.rgba, BLUE);
// Fit corners and pads are the #ffffff background fill, drawn before the image.
for (const k of ['cornerTL', 'cornerTR', 'cornerBL', 'cornerBR', 'fitPadTopCentre', 'fitPadBottomCentre']) {
  deepStrictEqual(cases[1].pixels[k].rgba, BACKGROUND, `fit ${k} is background`);
}
deepStrictEqual(cases[1].pixels.centre.rgba, GREEN);
deepStrictEqual(cases[1].pixels.centreRowLeft.rgba, RED);
deepStrictEqual(cases[1].pixels.centreRowRight.rgba, BLUE);

const casesDoc = {
  tool: 'linkedin-banner-image',
  route: '/social-tools/linkedin-banner-image/',
  source:
    'src/tools/suite/social-extras.ts:9 (PLATFORM_SIZES 1584x396 LinkedIn banner), drawCover 28-33, drawFit 35-42, processSocialExtras 91-116; registry src/tools/suite/registry.ts:4033',
  safeArea:
    'No safe-area overlay, profile-photo overlap mark or guide lines are drawn for this slug (social-extras.ts:28-116 contains no overlay drawing); the output is only the 1584x396 canvas.',
  fixture: {
    name: fixtureName,
    file: fixtureName,
    type: 'image/png',
    width: W,
    height: H,
    size: fixturePng.length,
    description:
      '800 x 100 opaque RGBA with three vertical bands: x 0-265 red rgb(224,49,49), x 266-532 green rgb(22,163,74), x 533-799 blue rgb(37,99,235). ' +
      'The fixture is 8:1, wider than the 4:1 banner. Cover (scale 3.96, drawn 3168x396 at (-792,0)) shows source x 200..600: left corners red, right corners blue, centre green. ' +
      'Fit (scale 1.98, drawn 1584x198 at (0,99) over a #ffffff fill) shows the whole width: corners and top/bottom pads are white, centre row is red/green/blue.',
    handRolled: 'PNG written by probe.mjs with a local CRC32 + zlib deflate encoder (no image library), then decoded with sharp to verify.',
  },
  geometry,
  cases,
};
await writeFile(new URL('cases.json', fixtureDir), `${JSON.stringify(casesDoc, null, 2)}\n`);
console.log(JSON.stringify({ fixtureBytes: fixturePng.length, geometry, cases }, null, 2));
