// Probe mirroring the linkedin-post-image processor:
//   src/tools/suite/registry.ts:4032 (slug linkedin-post-image, suite social):
//     fields: file (12-extension accept list), mode select cover|fit (initial cover),
//     background color (initial #ffffff); liveRun false; action "Linkedin Post Image";
//     description "LinkedIn Post (1200×627) — Feed images and article covers."
//   src/tools/suite/social-extras.ts:
//     PLATFORM_SIZES line 8: 'linkedin-post-image': [1200, 627, 'LinkedIn post']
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
//       filename `${stem}-${targetW}x${targetH}.png` (stem = source name minus extension, or 'image');
//       meta `${label}: resized ${bitmap.width}x${bitmap.height} -> ${targetW}x${targetH} (${mode}).`
//       with label 'LinkedIn post' for this slug (line 96 via fixed[2]).
//     Shared-branch trap: drawCover/drawFit and processSocialExtras also serve
//     instagram-post-image, instagram-story-image, x-post-image, x-header-image,
//     linkedin-banner-image, youtube-*-image and social-image-resizer presets; only the
//     [1200, 627] constants and the 'LinkedIn post' label above are specific to this slug.
// Geometry below replicates those formulas verbatim (pure form, no canvas) and asserts
// the drawn rects exactly against hardcoded doubles. The PNG fixture is hand-rolled
// (CRC32 + zlib deflate, no encoder library); sharp is used only to decode and verify it.
import { deflateSync } from 'node:zlib';
import { writeFile, mkdir } from 'node:fs/promises';
import { deepStrictEqual } from 'node:assert/strict';
import sharp from 'sharp';

const TARGET_W = 1200;
const TARGET_H = 627;
const BACKGROUND = [255, 255, 255, 255]; // #ffffff initial
const RED = [224, 49, 49, 255];
const GREEN = [22, 163, 74, 255];
const BLUE = [37, 99, 235, 255];
const YELLOW = [234, 179, 8, 255];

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
  { input: [1200, 627], cover: { scale: 1, x: 0, y: 0, w: 1200, h: 627 }, fit: { scale: 1, x: 0, y: 0, w: 1200, h: 627 } },
  { input: [800, 800], cover: { scale: 1.5, x: 0, y: -286.5, w: 1200, h: 1200 }, fit: { scale: 0.78375, x: 286.5, y: 0, w: 627, h: 627 } },
  { input: [200, 100], cover: { scale: 6.27, x: -27, y: 0, w: 1254, h: 627 }, fit: { scale: 6, x: 0, y: 13.5, w: 1200, h: 600 } },
  { input: [50, 50], cover: { scale: 24, x: 0, y: -286.5, w: 1200, h: 1200 }, fit: { scale: 12.54, x: 286.5, y: 0, w: 627, h: 627 } },
  { input: [240, 240], cover: { scale: 5, x: 0, y: -286.5, w: 1200, h: 1200 }, fit: { scale: 2.6125, x: 286.5, y: 0, w: 627, h: 627 } },
];

const geometry = EXPECTED.map(({ input: [w, h], cover, fit }) => {
  const actualCover = coverRect(w, h);
  const actualFit = fitRect(w, h);
  deepStrictEqual(actualCover, cover, `cover rect for ${w}x${h}`);
  deepStrictEqual(actualFit, fit, `fit rect for ${w}x${h}`);
  return { input: { width: w, height: h }, cover: actualCover, fit: actualFit };
});
console.log('geometry assertions passed for', geometry.length, 'synthetic sizes');

// --- Hand-rolled PNG fixture: 240x240 RGBA, offset quadrants ---
// Seams at x=80 and y=80 (one third in), not at the centre, so the exact centre
// pixel lands well inside the bottom-right quadrant in both modes:
//   x<80,  y<80  red     x>=80, y<80  green
//   x<80,  y>=80 blue    x>=80, y>=80 yellow
// A square source is the common LinkedIn mistake this tool exposes: cover scales
// it to 1200 wide (1200 tall drawn, top/bottom cropped by the 627-tall canvas),
// fit scales it to 627 tall and pads 286.5px on each side.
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

function classifySource(sx, sy) {
  if (sx < 80) return sy < 80 ? RED : BLUE;
  return sy < 80 ? GREEN : YELLOW;
}

const W = 240;
const H = 240;
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    raw.set(classifySource(x, y), (y * W + x) * 4);
  }
}
const fixturePng = handRolledPng(W, H, raw);

const fixtureDir = new URL('../../tests/fixtures/examples/linkedin-post-image/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
const fixtureName = 'square-graphic.png';
await writeFile(new URL(fixtureName, fixtureDir), fixturePng);

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

// Verify the hand-rolled fixture decodes to the intended source pixels.
deepStrictEqual(await sharp(fixturePng).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })), { format: 'png', width: 240, height: 240 });
deepStrictEqual(await pixel(fixturePng, 0, 0), RED);
deepStrictEqual(await pixel(fixturePng, 79, 79), RED);
deepStrictEqual(await pixel(fixturePng, 80, 0), GREEN);
deepStrictEqual(await pixel(fixturePng, 239, 0), GREEN);
deepStrictEqual(await pixel(fixturePng, 0, 80), BLUE);
deepStrictEqual(await pixel(fixturePng, 79, 239), BLUE);
deepStrictEqual(await pixel(fixturePng, 80, 80), YELLOW);
deepStrictEqual(await pixel(fixturePng, 120, 120), YELLOW); // source centre, inside bottom-right quadrant
deepStrictEqual(await pixel(fixturePng, 239, 239), YELLOW);
console.log('fixture source-pixel assertions passed; bytes:', fixturePng.length);

// --- Analytic expected output pixels for the 240x240 fixture ---
// Inverse-map an output point through the drawn rect: sx = (ox - x) / scale.
// Points are chosen away from quadrant seams (x=80, y=80) and rect edges so
// canvas smoothing in the browser cannot blend them.
function expectedPixel(rect, ox, oy) {
  const inside = ox >= rect.x && ox < rect.x + rect.w && oy >= rect.y && oy < rect.y + rect.h;
  if (!inside) return [...BACKGROUND]; // fit side pads: background fillRect shows
  return [...classifySource((ox - rect.x) / rect.scale, (oy - rect.y) / rect.scale)];
}
const cover = coverRect(W, H);
const fit = fitRect(W, H);
const POINTS_COVER = {
  cornerTL: [0, 0],
  cornerTR: [1199, 0],
  cornerBL: [0, 626],
  cornerBR: [1199, 626],
  centre: [600, 313],
  centreRowLeft: [350, 313],
  centreRowRight: [850, 313],
};
const POINTS_FIT = {
  ...POINTS_COVER,
  padLeftCentre: [100, 313],
  padRightCentre: [1100, 313],
  interiorTopLeft: [350, 100],
  interiorTopRight: [850, 100],
  interiorBottomLeft: [350, 500],
  interiorBottomRight: [850, 500],
};

function buildCase(mode, rect, points) {
  const pixels = {};
  for (const [name, [x, y]] of Object.entries(points)) {
    const sx = (x - rect.x) / rect.scale;
    const sy = (y - rect.y) / rect.scale;
    pixels[name] = { at: [x, y], source: [Number(sx.toFixed(4)), Number(sy.toFixed(4))], rgba: expectedPixel(rect, x, y) };
  }
  return {
    mode,
    rect,
    background: mode === 'fit' ? '#ffffff' : null, // cover never fills the background
    meta: `LinkedIn post: resized 240×240 → 1200×627 (${mode}).`,
    filename: 'square-graphic-1200x627.png',
    pixels,
  };
}
const cases = [buildCase('cover', cover, POINTS_COVER), buildCase('fit', fit, POINTS_FIT)];
// Cover corners are the cropped image edges (source y ~57.3 at the top, ~182.5 at
// the bottom), never the background: red, green, blue, yellow respectively.
deepStrictEqual(cases[0].pixels.cornerTL.rgba, RED);
deepStrictEqual(cases[0].pixels.cornerTR.rgba, GREEN);
deepStrictEqual(cases[0].pixels.cornerBL.rgba, BLUE);
deepStrictEqual(cases[0].pixels.cornerBR.rgba, YELLOW);
deepStrictEqual(cases[0].pixels.centre.rgba, YELLOW); // source (120, 119.9)
// Fit corners and side pads are the #ffffff background fill, drawn before the image;
// the drawn 627x627 rect keeps all four quadrants.
for (const k of ['cornerTL', 'cornerTR', 'cornerBL', 'cornerBR', 'padLeftCentre', 'padRightCentre']) {
  deepStrictEqual(cases[1].pixels[k].rgba, BACKGROUND, `fit ${k} is background`);
}
deepStrictEqual(cases[1].pixels.centre.rgba, YELLOW);
deepStrictEqual(cases[1].pixels.interiorTopLeft.rgba, RED);
deepStrictEqual(cases[1].pixels.interiorTopRight.rgba, GREEN);
deepStrictEqual(cases[1].pixels.interiorBottomLeft.rgba, BLUE);
deepStrictEqual(cases[1].pixels.interiorBottomRight.rgba, YELLOW);

const casesDoc = {
  tool: 'linkedin-post-image',
  route: '/social-tools/linkedin-post-image/',
  source:
    'src/tools/suite/social-extras.ts:8 (PLATFORM_SIZES 1200x627, label LinkedIn post), drawCover 28-33, drawFit 35-42, processSocialExtras 91-116; registry src/tools/suite/registry.ts:4032',
  fixture: {
    name: fixtureName,
    file: fixtureName,
    type: 'image/png',
    width: W,
    height: H,
    size: fixturePng.length,
    description:
      '240 x 240 opaque RGBA with offset quadrants (seams at x=80 and y=80): x<80,y<80 red rgb(224,49,49); ' +
      'x>=80,y<80 green rgb(22,163,74); x<80,y>=80 blue rgb(37,99,235); x>=80,y>=80 yellow rgb(234,179,8). ' +
      'Cover (scale 5, drawn 1200x1200 at (0,-286.5)) shows source y 57.3..182.5 across the full width: ' +
      'top corners red/green, bottom corners blue/yellow, centre yellow. ' +
      'Fit (scale 2.6125, drawn 627x627 at (286.5,0) over a #ffffff fill) keeps the whole square: ' +
      'corners and side pads are white, interior points keep red/green/blue/yellow.',
    handRolled: 'PNG written by probe.mjs with a local CRC32 + zlib deflate encoder (no image library), then decoded with sharp to verify.',
  },
  geometry,
  cases,
};
await writeFile(new URL('cases.json', fixtureDir), `${JSON.stringify(casesDoc, null, 2)}\n`);
console.log(JSON.stringify({ fixtureBytes: fixturePng.length, geometry, cases }, null, 2));
