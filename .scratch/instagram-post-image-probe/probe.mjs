// Probe mirroring the instagram-post-image processor:
//   src/tools/suite/registry.ts:4028 (slug instagram-post-image, suite social):
//     fields: file (12-extension accept list), mode select cover|fit (initial cover),
//     background color (initial #ffffff); liveRun false; action "Instagram Post Image";
//     description "Instagram Post (1080x1080) — Square posts."
//   src/tools/suite/social-extras.ts:
//     PLATFORM_SIZES line 4: 'instagram-post-image': [1080, 1080, 'Instagram post']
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
//     instagram-story-image, x-post-image, x-header-image, linkedin-*-image,
//     youtube-*-image and social-image-resizer presets; only the [1080, 1080] constants
//     and the 'Instagram post' label above are specific to this slug.
// Geometry below replicates those formulas verbatim (pure form, no canvas) and asserts
// the drawn rects exactly against hardcoded doubles. The PNG fixture is hand-rolled
// (CRC32 + zlib deflate, no encoder library); sharp is used only to decode and verify it.
import { deflateSync } from 'node:zlib';
import { writeFile, mkdir } from 'node:fs/promises';
import { deepStrictEqual } from 'node:assert/strict';
import sharp from 'sharp';

const TARGET_W = 1080;
const TARGET_H = 1080;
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
const EXPECTED = [
  { input: [200, 100], cover: { scale: 10.8, x: -540, y: 0, w: 2160, h: 1080 }, fit: { scale: 5.4, x: 0, y: 270, w: 1080, h: 540 } },
  { input: [100, 200], cover: { scale: 10.8, x: 0, y: -540, w: 1080, h: 2160 }, fit: { scale: 5.4, x: 270, y: 0, w: 540, h: 1080 } },
  { input: [333, 777], cover: { scale: 3.2432432432432434, x: 0, y: -720, w: 1080, h: 2520 }, fit: { scale: 1.38996138996139, x: 308.57142857142856, y: 0, w: 462.8571428571429, h: 1080 } },
  { input: [1080, 1080], cover: { scale: 1, x: 0, y: 0, w: 1080, h: 1080 }, fit: { scale: 1, x: 0, y: 0, w: 1080, h: 1080 } },
  { input: [50, 50], cover: { scale: 21.6, x: 0, y: 0, w: 1080, h: 1080 }, fit: { scale: 21.6, x: 0, y: 0, w: 1080, h: 1080 } },
];

const geometry = EXPECTED.map(({ input: [w, h], cover, fit }) => {
  const actualCover = coverRect(w, h);
  const actualFit = fitRect(w, h);
  deepStrictEqual(actualCover, cover, `cover rect for ${w}x${h}`);
  deepStrictEqual(actualFit, fit, `fit rect for ${w}x${h}`);
  return { input: { width: w, height: h }, cover: actualCover, fit: actualFit };
});
console.log('geometry assertions passed for', geometry.length, 'synthetic sizes');

// --- Hand-rolled PNG fixture: 200x100 RGBA, three vertical bands ---
// x 0-79 red, x 80-119 green, x 120-199 blue. The green centre band keeps the
// exact centre pixel unambiguous in both modes: cover crops source x 50..150
// (red edge, green centre, blue edge all survive); fit shows the whole width.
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
const H = 100;
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const c = x < 80 ? RED : x < 120 ? GREEN : BLUE;
    raw.set(c, (y * W + x) * 4);
  }
}
const fixturePng = handRolledPng(W, H, raw);

const fixtureDir = new URL('../../tests/fixtures/examples/instagram-post-image/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
const fixtureName = 'wide-photo.png';
await writeFile(new URL(fixtureName, fixtureDir), fixturePng);

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

// Verify the hand-rolled fixture decodes to the intended source pixels.
deepStrictEqual(await sharp(fixturePng).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })), { format: 'png', width: 200, height: 100 });
deepStrictEqual(await pixel(fixturePng, 0, 0), RED);
deepStrictEqual(await pixel(fixturePng, 79, 50), RED);
deepStrictEqual(await pixel(fixturePng, 80, 50), GREEN);
deepStrictEqual(await pixel(fixturePng, 119, 50), GREEN);
deepStrictEqual(await pixel(fixturePng, 120, 50), BLUE);
deepStrictEqual(await pixel(fixturePng, 199, 99), BLUE);
console.log('fixture source-pixel assertions passed; bytes:', fixturePng.length);

// --- Analytic expected output pixels for the 200x100 fixture ---
// Inverse-map an output point through the drawn rect: sx = (ox - x) / scale.
// Points are chosen away from band seams and rect edges so canvas smoothing
// in the browser cannot blend them.
function classifySource(sx) {
  if (sx < 80) return RED;
  if (sx < 120) return GREEN;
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
  cornerTR: [1079, 0],
  cornerBL: [0, 1079],
  cornerBR: [1079, 1079],
  centre: [540, 540],
  centreRowLeft: [270, 540],
  centreRowRight: [810, 540],
  fitPadTopCentre: [540, 100],
};
const cases = ['cover', 'fit'].map((mode) => {
  const rect = mode === 'cover' ? cover : fit;
  const pixels = {};
  for (const [name, [x, y]] of Object.entries(POINTS)) {
    if (mode === 'cover' && name === 'fitPadTopCentre') continue;
    const expected = expectedPixel(rect, mode, x, y);
    const sx = (x - rect.x) / rect.scale;
    const sy = (y - rect.y) / rect.scale;
    pixels[name] = { at: [x, y], source: [Number(sx.toFixed(4)), Number(sy.toFixed(4))], rgba: expected };
  }
  return {
    mode,
    rect,
    background: mode === 'fit' ? '#ffffff' : null, // cover never fills the background
    meta: `Instagram post: resized 200×100 → 1080×1080 (${mode}).`,
    filename: 'wide-photo-1080x1080.png',
    pixels,
  };
});
// Cover corners are the cropped image edges (source sx 50 and ~149.9), never the background.
deepStrictEqual(cases[0].pixels.cornerTL.rgba, RED);
deepStrictEqual(cases[0].pixels.cornerTR.rgba, BLUE);
deepStrictEqual(cases[0].pixels.centre.rgba, GREEN);
// Fit corners are the #ffffff background fill, drawn before the image.
for (const k of ['cornerTL', 'cornerTR', 'cornerBL', 'cornerBR', 'fitPadTopCentre']) {
  deepStrictEqual(cases[1].pixels[k].rgba, BACKGROUND, `fit ${k} is background`);
}
deepStrictEqual(cases[1].pixels.centre.rgba, GREEN);

const casesDoc = {
  tool: 'instagram-post-image',
  route: '/social-tools/instagram-post-image/',
  source:
    'src/tools/suite/social-extras.ts:4 (PLATFORM_SIZES 1080x1080), drawCover 28-33, drawFit 35-42, processSocialExtras 91-116; registry src/tools/suite/registry.ts:4028',
  fixture: {
    name: fixtureName,
    file: fixtureName,
    type: 'image/png',
    width: W,
    height: H,
    size: fixturePng.length,
    description:
      '200 x 100 opaque RGBA with three vertical bands: x 0-79 red rgb(224,49,49), x 80-119 green rgb(22,163,74), x 120-199 blue rgb(37,99,235). ' +
      'Cover (scale 10.8, drawn 2160x1080 at (-540,0)) shows source x 50..150: left corners red, right corners blue, centre green. ' +
      'Fit (scale 5.4, drawn 1080x540 at (0,270) over a #ffffff fill) shows the whole photo: corners and top pad are white, centre row is red/green/blue.',
    handRolled: 'PNG written by probe.mjs with a local CRC32 + zlib deflate encoder (no image library), then decoded with sharp to verify.',
  },
  geometry,
  cases,
};
await writeFile(new URL('cases.json', fixtureDir), `${JSON.stringify(casesDoc, null, 2)}\n`);
console.log(JSON.stringify({ fixtureBytes: fixturePng.length, geometry, cases }, null, 2));
