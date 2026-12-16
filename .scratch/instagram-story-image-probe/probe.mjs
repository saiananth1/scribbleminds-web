// Probe mirroring the instagram-story-image processor:
//   src/tools/suite/registry.ts:4029 (slug instagram-story-image, suite social):
//     fields: file (12-extension accept list), mode select cover|fit (initial cover),
//     background color (initial #ffffff); liveRun false; action "Instagram Story Image";
//     description "Instagram Story (1080x1920) — Stories and Reels covers with safe areas."
//   src/tools/suite/social-extras.ts:
//     PLATFORM_SIZES line 5: 'instagram-story-image': [1080, 1920, 'Instagram story']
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
//       filename `${stem}-${targetW}x${targetH}.png` (stem = source name minus extension, line 109-112);
//       meta `${label}: resized ${bitmap.width}x${bitmap.height} -> ${targetW}x${targetH} (${mode}).` (111)
//     Safe-area verdict: no safe-area overlay/guide is drawn anywhere in lines 28-116 —
//       grep for safe/overlay/strokeRect/setLineDash in social-extras.ts finds nothing.
//       Only the 1080x1920 canvas, a centred drawImage, and (in fit) the background fill.
//       The registry description's "with safe areas" is not implemented in the processor.
//     Shared-branch trap: drawCover/drawFit and processSocialExtras also serve
//     instagram-post-image, x-post-image, x-header-image, linkedin-*-image,
//     youtube-*-image and social-image-resizer presets; only the [1080, 1920] constants
//     and the 'Instagram story' label above are specific to this slug.
// Geometry below replicates those formulas verbatim (pure form, no canvas) and asserts
// the drawn rects exactly against hardcoded doubles. The PNG fixture is hand-rolled
// (CRC32 + zlib deflate, no encoder library); sharp is used only to decode and verify it.
import { deflateSync } from 'node:zlib';
import { writeFile, mkdir } from 'node:fs/promises';
import { deepStrictEqual } from 'node:assert/strict';
import sharp from 'sharp';

const TARGET_W = 1080;
const TARGET_H = 1920;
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
// Required synthetic sizes for the 1080x1920 target, plus the 200x400 fixture size.
const EXPECTED = [
  { input: [200, 100], cover: { scale: 19.2, x: -1380, y: 0, w: 3840, h: 1920 }, fit: { scale: 5.4, x: 0, y: 690, w: 1080, h: 540 } },
  { input: [100, 200], cover: { scale: 10.8, x: 0, y: -120, w: 1080, h: 2160 }, fit: { scale: 9.6, x: 60, y: 0, w: 960, h: 1920 } },
  { input: [200, 400], cover: { scale: 5.4, x: 0, y: -120, w: 1080, h: 2160 }, fit: { scale: 4.8, x: 60, y: 0, w: 960, h: 1920 } },
  { input: [1080, 1920], cover: { scale: 1, x: 0, y: 0, w: 1080, h: 1920 }, fit: { scale: 1, x: 0, y: 0, w: 1080, h: 1920 } },
  { input: [50, 50], cover: { scale: 38.4, x: -420, y: 0, w: 1920, h: 1920 }, fit: { scale: 21.6, x: 0, y: 420, w: 1080, h: 1080 } },
];

const geometry = EXPECTED.map(({ input: [w, h], cover, fit }) => {
  const actualCover = coverRect(w, h);
  const actualFit = fitRect(w, h);
  deepStrictEqual(actualCover, cover, `cover rect for ${w}x${h}`);
  deepStrictEqual(actualFit, fit, `fit rect for ${w}x${h}`);
  return { input: { width: w, height: h }, cover: actualCover, fit: actualFit };
});
console.log('geometry assertions passed for', geometry.length, 'synthetic sizes');

// --- Hand-rolled PNG fixture: 200x400 RGBA, three horizontal bands ---
// y 0-129 red, y 130-269 green, y 270-399 blue. The green middle band keeps the
// exact centre pixel unambiguous in both modes: cover (scale 5.4, drawn
// 1080x2160 at (0,-120)) crops source y ~22.2..377.8, so the top stays red and
// the bottom stays blue; fit (scale 4.8, drawn 960x1920 at (60,0) over a
// #ffffff fill) shows the whole height with 60px side bands.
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

const W = 200;
const H = 400;
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const c = y < 130 ? RED : y < 270 ? GREEN : BLUE;
    raw.set(c, (y * W + x) * 4);
  }
}
const fixturePng = handRolledPng(W, H, raw);

const fixtureDir = new URL('../../tests/fixtures/examples/instagram-story-image/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
const fixtureName = 'tall-photo.png';
await writeFile(new URL(fixtureName, fixtureDir), fixturePng);

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

// Verify the hand-rolled fixture decodes to the intended source pixels.
deepStrictEqual(await sharp(fixturePng).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })), { format: 'png', width: 200, height: 400 });
deepStrictEqual(await pixel(fixturePng, 0, 0), RED);
deepStrictEqual(await pixel(fixturePng, 100, 129), RED);
deepStrictEqual(await pixel(fixturePng, 100, 130), GREEN);
deepStrictEqual(await pixel(fixturePng, 100, 269), GREEN);
deepStrictEqual(await pixel(fixturePng, 100, 270), BLUE);
deepStrictEqual(await pixel(fixturePng, 199, 399), BLUE);
console.log('fixture source-pixel assertions passed; bytes:', fixturePng.length);

// --- Analytic expected output pixels for the 200x400 fixture ---
// Inverse-map an output point through the drawn rect: sy = (oy - y) / scale.
// Points are chosen away from band seams and rect edges so canvas smoothing
// in the browser cannot blend them.
function classifySourceY(sy) {
  if (sy < 130) return RED;
  if (sy < 270) return GREEN;
  return BLUE;
}
function expectedPixel(rect, ox, oy) {
  const inside = ox >= rect.x && ox < rect.x + rect.w && oy >= rect.y && oy < rect.y + rect.h;
  if (!inside) return [...BACKGROUND]; // fit side bands: background fillRect shows
  return [...classifySourceY((oy - rect.y) / rect.scale)];
}
const cover = coverRect(W, H);
const fit = fitRect(W, H);
const POINTS = {
  cornerTL: [0, 0],
  cornerTR: [1079, 0],
  cornerBL: [0, 1919],
  cornerBR: [1079, 1919],
  centre: [540, 960],
  centreColTop: [540, 270],
  centreColBottom: [540, 1650],
  fitPadLeftCentre: [30, 960],
  fitPadRightCentre: [1050, 960],
};
const cases = ['cover', 'fit'].map((mode) => {
  const rect = mode === 'cover' ? cover : fit;
  const pixels = {};
  for (const [name, [x, y]] of Object.entries(POINTS)) {
    if (mode === 'cover' && name.startsWith('fitPad')) continue;
    const expected = expectedPixel(rect, x, y);
    const sx = (x - rect.x) / rect.scale;
    const sy = (y - rect.y) / rect.scale;
    pixels[name] = { at: [x, y], source: [Number(sx.toFixed(4)), Number(sy.toFixed(4))], rgba: expected };
  }
  return {
    mode,
    rect,
    background: mode === 'fit' ? '#ffffff' : null, // cover never fills the background
    meta: `Instagram story: resized 200×400 → 1080×1920 (${mode}).`,
    filename: 'tall-photo-1080x1920.png',
    pixels,
  };
});
// Cover corners are the cropped image edges (source sy ~22.2 red, ~377.6 blue),
// never the background: cover sacrificed the outer ~22.2 source rows top and bottom.
deepStrictEqual(cases[0].pixels.cornerTL.rgba, RED);
deepStrictEqual(cases[0].pixels.cornerTR.rgba, RED);
deepStrictEqual(cases[0].pixels.cornerBL.rgba, BLUE);
deepStrictEqual(cases[0].pixels.cornerBR.rgba, BLUE);
deepStrictEqual(cases[0].pixels.centre.rgba, GREEN);
deepStrictEqual(cases[0].pixels.centreColTop.rgba, RED);
deepStrictEqual(cases[0].pixels.centreColBottom.rgba, BLUE);
// Fit corners and side pads are the #ffffff background fill, drawn before the image.
for (const k of ['cornerTL', 'cornerTR', 'cornerBL', 'cornerBR', 'fitPadLeftCentre', 'fitPadRightCentre']) {
  deepStrictEqual(cases[1].pixels[k].rgba, BACKGROUND, `fit ${k} is background`);
}
deepStrictEqual(cases[1].pixels.centre.rgba, GREEN);
deepStrictEqual(cases[1].pixels.centreColTop.rgba, RED);
deepStrictEqual(cases[1].pixels.centreColBottom.rgba, BLUE);

const casesDoc = {
  tool: 'instagram-story-image',
  route: '/social-tools/instagram-story-image/',
  source:
    'src/tools/suite/social-extras.ts:5 (PLATFORM_SIZES 1080x1920), drawCover 28-33, drawFit 35-42, processSocialExtras 91-116; registry src/tools/suite/registry.ts:4029',
  safeArea: 'No safe-area overlay or guide lines are drawn for this slug (social-extras.ts:28-116 contains no overlay drawing); the output is only the 1080x1920 canvas.',
  fixture: {
    name: fixtureName,
    file: fixtureName,
    type: 'image/png',
    width: W,
    height: H,
    size: fixturePng.length,
    description:
      '200 x 400 opaque RGBA with three horizontal bands: y 0-129 red rgb(224,49,49), y 130-269 green rgb(22,163,74), y 270-399 blue rgb(37,99,235). ' +
      'Cover (scale 5.4, drawn 1080x2160 at (0,-120)) crops source y ~22.2..377.8: top corners red, bottom corners blue, centre green. ' +
      'Fit (scale 4.8, drawn 960x1920 at (60,0) over a #ffffff fill) shows the whole height: corners and side pads are white, centre column is red/green/blue.',
    handRolled: 'PNG written by probe.mjs with a local CRC32 + zlib deflate encoder (no image library), then decoded with sharp to verify.',
  },
  geometry,
  cases,
};
await writeFile(new URL('cases.json', fixtureDir), `${JSON.stringify(casesDoc, null, 2)}\n`);
console.log(JSON.stringify({ fixtureBytes: fixturePng.length, geometry, cases }, null, 2));
