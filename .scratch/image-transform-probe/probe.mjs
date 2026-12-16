// Probe for the image-transform landing worked example.
//
// Replicates, verbatim, the geometry in src/tools/suite/images-extras.ts:
//   :296-299 num()              Number(values[k]), finite else fallback
//   :771     degrees gate       [0,90,180,270].includes(Math.round(v)) ? round : 0
//   :774     frame clamp        Math.max(0, Math.min(120, Math.round(frame)))
//   :776     ratioValue map     1:1, 4:5, 16:9, 4:3, 3:2
//   :118-121 rotatedSize()      normalized 90/270 swap w/h, else keep
//   :783-790 crop on rotated dims (rw/rh > target ? round(rh*target) : round(rw/target))
//   :792-803 translate(centre) -> rotate() -> scale(-1,1)/(1,-1) -> drawImage
//               centred; then fill whole final canvas with frameColor and
//               drawImage the centre crop at (frame, frame) at 1:1 size.
// Canvas applies the later scale() to source points first (transform stack
// T*R*S means S acts on the point first), so the pixel model is: flip the
// source, then rotate clockwise, then centre-crop, then frame. That order
// was confirmed against the batch-rotate sibling probe/spec.
import { mkdir, writeFile } from 'node:fs/promises';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';

// ---------- hand-rolled PNG (zlib + crc32, no encoder library) ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(img) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0); ihdr.writeUInt32BE(img.height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(img.height * (1 + img.width * 4));
  for (let y = 0; y < img.height; y++) {
    raw[y * (1 + img.width * 4)] = 0; // filter: none
    Buffer.from(img.data.buffer, img.data.byteOffset + y * img.width * 4, img.width * 4)
      .copy(raw, y * (1 + img.width * 4) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- fixture: 80x40, eight 20px blocks (4 columns x 2 rows) ----------
const PALETTE = {
  red: [224, 49, 49, 255],
  orange: [234, 120, 20, 255],
  green: [27, 158, 80, 255],
  blue: [37, 99, 235, 255],
  violet: [124, 58, 237, 255],
  pink: [219, 39, 119, 255],
  cyan: [6, 182, 212, 255],
  yellow: [234, 179, 8, 255],
  white: [255, 255, 255, 255],
};
const GRID = [
  ['red', 'orange', 'green', 'blue'],      // y 0-19
  ['violet', 'pink', 'cyan', 'yellow'],    // y 20-39
];
const FW = 80, FH = 40, BLOCK = 20;
function fixtureImage() {
  const data = new Uint8ClampedArray(FW * FH * 4);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const c = PALETTE[GRID[Math.floor(y / BLOCK)][Math.floor(x / BLOCK)]];
    const o = (y * FW + x) * 4;
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = c[3];
  }
  return { width: FW, height: FH, data };
}
const getPx = (img, x, y) => { const o = (y * img.width + x) * 4; return [img.data[o], img.data[o + 1], img.data[o + 2], img.data[o + 3]]; };
function blank(w, h, fill) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = fill[0]; data[i + 1] = fill[1]; data[i + 2] = fill[2]; data[i + 3] = fill[3]; }
  return { width: w, height: h, data };
}
function setPx(img, x, y, c) { const o = (y * img.width + x) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c[3]; }

// ---------- verbatim geometry from images-extras.ts ----------
const num = (v, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
const snapDegrees = (v) => ([0, 90, 180, 270].includes(Math.round(num(v, 0))) ? Math.round(num(v, 0)) : 0); // :771
function rotatedSize(w, h, degrees) { // :118-121
  const normalized = ((degrees % 360) + 360) % 360;
  return normalized === 90 || normalized === 270 ? [h, w] : [w, h];
}
const RATIO_VALUE = { '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 3 / 2 }; // :776
function cropRect(rw, rh, ratio) { // :784-790, :803 source rect
  let cropW = rw, cropH = rh;
  if (RATIO_VALUE[ratio]) {
    const target = RATIO_VALUE[ratio];
    if (rw / rh > target) cropW = Math.round(rh * target);
    else cropH = Math.round(rw / target);
  }
  return { cropW, cropH, srcX: (rw - cropW) / 2, srcY: (rh - cropH) / 2 };
}
const snapFrame = (v) => Math.max(0, Math.min(120, Math.round(num(v, 0)))); // :774
const hexToRgb = (hex) => { const s = String(hex).trim().replace(/^#/, ''); return /^[0-9a-f]{6}$/i.test(s) ? [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), 255] : null; };
function metaFor(degrees, flip, ratio, frame) { // :811 template applied to snapped/clamped values
  return `Transformed image (${degrees}°, flip ${flip}${ratio !== 'none' ? `, crop ${ratio}` : ''}${frame ? `, ${frame}px frame` : ''}).`;
}

// ---------- pixel model: flip (reversal) -> rotate CW -> centre crop -> frame ----------
function flipImage(img, flip) {
  const out = blank(img.width, img.height, [0, 0, 0, 0]);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const sx = flip === 'horizontal' ? img.width - 1 - x : x;
    const sy = flip === 'vertical' ? img.height - 1 - y : y;
    setPx(out, x, y, getPx(img, sx, sy));
  }
  return out;
}
function rotateCW(img, degrees) {
  if (degrees === 0) return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
  const [ow, oh] = rotatedSize(img.width, img.height, degrees);
  const out = blank(ow, oh, [0, 0, 0, 0]);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const c = getPx(img, x, y);
    if (degrees === 90) setPx(out, img.height - 1 - y, x, c);
    else if (degrees === 180) setPx(out, img.width - 1 - x, img.height - 1 - y, c);
    else if (degrees === 270) setPx(out, y, img.width - 1 - x, c);
  }
  return out;
}
function compositeOver(src, dst) { // source-over, dst opaque in this tool (frame fill)
  const a = src[3];
  return [Math.round(src[0] * a / 255 + dst[0] * (255 - a) / 255), Math.round(src[1] * a / 255 + dst[1] * (255 - a) / 255), Math.round(src[2] * a / 255 + dst[2] * (255 - a) / 255), 255];
}
function transform(img, raw) {
  const degrees = snapDegrees(raw.degrees);
  const flip = raw.flip || 'none';
  const ratio = raw.cropRatio || 'none';
  const frame = snapFrame(raw.frame ?? 0);
  const frameColor = hexToRgb(raw.frameColor || '#ffffff');
  const [rw, rh] = rotatedSize(img.width, img.height, degrees);
  const { cropW, cropH, srcX, srcY } = cropRect(rw, rh, ratio);
  const rotated = rotateCW(flipImage(img, flip), degrees);
  assert.equal(rotated.width, rw); assert.equal(rotated.height, rh);
  assert.ok(Number.isInteger(srcX) && Number.isInteger(srcY), `pixel model needs integer crop origin, got ${srcX},${srcY}`);
  // final canvas: filled with frameColor everywhere (:800-802), crop drawn at (frame,frame) 1:1 (:803)
  const fin = blank(cropW + frame * 2, cropH + frame * 2, frameColor);
  for (let y = 0; y < cropH; y++) for (let x = 0; x < cropW; x++) {
    setPx(fin, frame + x, frame + y, compositeOver(getPx(rotated, srcX + x, srcY + y), getPx(fin, frame + x, frame + y)));
  }
  return { degrees, flip, ratio, frame, rotatedSize: [rw, rh], crop: { cropW, cropH, srcX, srcY }, width: fin.width, height: fin.height, image: fin, meta: metaFor(degrees, flip, ratio, frame), filename: 'eight-blocks-transformed.png' };
}

// ---------- write fixture ----------
await mkdir(new URL('../../tests/fixtures/examples/image-transform/', import.meta.url), { recursive: true });
const fixture = fixtureImage();
const png = encodePng(fixture);
await writeFile(new URL('../../tests/fixtures/examples/image-transform/eight-blocks.png', import.meta.url), png);
console.log(`fixture eight-blocks.png bytes=${png.length} ${FW}x${FH}`);

// ---------- geometry assertions: degrees snap + rotated size ----------
const degreeRows = [];
for (const raw of [0, 90, 180, 270, 45, -90, 360, 89.6, 89.4]) {
  const snapped = snapDegrees(raw);
  const [rw, rh] = rotatedSize(400, 200, snapped);
  degreeRows.push({ rawDegrees: raw, snapped, rotatedFrom400x200: `${rw}x${rh}` });
  console.log(JSON.stringify(degreeRows.at(-1)));
}
assert.equal(snapDegrees(90), 90); assert.equal(snapDegrees(180), 180); assert.equal(snapDegrees(270), 270);
assert.equal(snapDegrees(45), 0); assert.equal(snapDegrees(-90), 0); assert.equal(snapDegrees(360), 0);
assert.equal(snapDegrees(89.6), 90); assert.equal(snapDegrees(89.4), 0);
assert.deepEqual(rotatedSize(400, 200, 90), [200, 400]);
assert.deepEqual(rotatedSize(400, 200, 180), [400, 200]);
assert.deepEqual(rotatedSize(333, 777, 90), [777, 333]);

// frame clamp (:774)
assert.equal(snapFrame(-5), 0); assert.equal(snapFrame(121), 120); assert.equal(snapFrame(6.4), 6); assert.equal(snapFrame(6.6), 7);

// ---------- geometry assertions: crop rects (on rw x rh, i.e. after rotation) ----------
function cropTable(w, h) {
  const rows = {};
  for (const ratio of ['none', '1:1', '4:5', '16:9', '4:3', '3:2']) {
    const r = cropRect(w, h, ratio);
    rows[ratio] = { width: r.cropW, height: r.cropH, srcX: r.srcX, srcY: r.srcY };
  }
  return rows;
}
const crop400x200 = cropTable(400, 200);
const crop333x777 = cropTable(333, 777);
assert.deepEqual(crop400x200['1:1'], { width: 200, height: 200, srcX: 100, srcY: 0 });
assert.deepEqual(crop400x200['4:5'], { width: 160, height: 200, srcX: 120, srcY: 0 });
assert.deepEqual(crop400x200['16:9'], { width: 356, height: 200, srcX: 22, srcY: 0 });
assert.deepEqual(crop400x200['4:3'], { width: 267, height: 200, srcX: 66.5, srcY: 0 });
assert.deepEqual(crop400x200['3:2'], { width: 300, height: 200, srcX: 50, srcY: 0 });
assert.deepEqual(crop333x777['1:1'], { width: 333, height: 333, srcX: 0, srcY: 222 });
assert.deepEqual(crop333x777['4:5'], { width: 333, height: 416, srcX: 0, srcY: 180.5 });
assert.deepEqual(crop333x777['16:9'], { width: 333, height: 187, srcX: 0, srcY: 295 });
assert.deepEqual(crop333x777['4:3'], { width: 333, height: 250, srcX: 0, srcY: 263.5 });
assert.deepEqual(crop333x777['3:2'], { width: 333, height: 222, srcX: 0, srcY: 277.5 });
// crop acts on the ROTATED size: 400x200 at 90deg is 200x400, 1:1 keeps 200x200 starting y=100
assert.deepEqual(cropRect(200, 400, '1:1'), { cropW: 200, cropH: 200, srcX: 0, srcY: 100 });
console.log('crop 400x200', JSON.stringify(crop400x200));
console.log('crop 333x777', JSON.stringify(crop333x777));

// ---------- pixel assertions ----------
const INSET = 5;
function samples(img, centre) {
  return {
    TL: { x: INSET, y: INSET, rgb: getPx(img, INSET, INSET) },
    TR: { x: img.width - 1 - INSET, y: INSET, rgb: getPx(img, img.width - 1 - INSET, INSET) },
    BL: { x: INSET, y: img.height - 1 - INSET, rgb: getPx(img, INSET, img.height - 1 - INSET) },
    BR: { x: img.width - 1 - INSET, y: img.height - 1 - INSET, rgb: getPx(img, img.width - 1 - INSET, img.height - 1 - INSET) },
    centre: { x: centre[0], y: centre[1], rgb: getPx(img, centre[0], centre[1]) },
  };
}
function expectCorners(s, expected) {
  for (const k of ['TL', 'TR', 'BL', 'BR']) assert.deepEqual(s[k].rgb, PALETTE[expected[k]], `${k} should be ${expected[k]}`);
}
const pixelCases = {};

// (a) rotate 90, registry defaults otherwise
{
  const r = transform(fixture, { degrees: 90, flip: 'none', cropRatio: 'none', frame: 0 });
  const s = samples(r.image, [20, 40]);
  expectCorners(s, { TL: 'violet', TR: 'red', BL: 'yellow', BR: 'blue' });
  assert.deepEqual(s.centre.rgb, PALETTE.green);
  assert.deepEqual(getPx(r.image, 19, 39), PALETTE.pink);
  assert.equal(r.meta, 'Transformed image (90°, flip none).');
  pixelCases.rotate90 = { settings: { degrees: 90, flip: 'none', cropRatio: 'none', frame: 0, frameColor: '#ffffff' }, width: r.width, height: r.height, rotatedSize: r.rotatedSize, crop: r.crop, meta: r.meta, filename: r.filename, samples: s, extra: { '19,39': getPx(r.image, 19, 39) } };
  console.log('rotate90', r.width, r.height, JSON.stringify(s));
}

// (b) flip horizontal at 0 degrees
{
  const r = transform(fixture, { degrees: 0, flip: 'horizontal', cropRatio: 'none', frame: 0 });
  const s = samples(r.image, [40, 20]);
  expectCorners(s, { TL: 'blue', TR: 'red', BL: 'yellow', BR: 'violet' });
  assert.deepEqual(s.centre.rgb, PALETTE.pink);
  assert.equal(r.meta, 'Transformed image (0°, flip horizontal).');
  pixelCases.flipHorizontal = { settings: { degrees: 0, flip: 'horizontal', cropRatio: 'none', frame: 0, frameColor: '#ffffff' }, width: r.width, height: r.height, rotatedSize: r.rotatedSize, crop: r.crop, meta: r.meta, filename: r.filename, samples: s };
  console.log('flipHorizontal', r.width, r.height, JSON.stringify(s));
}

// (c) crop 1:1 on the non-square source at 0 degrees
{
  const r = transform(fixture, { degrees: 0, flip: 'none', cropRatio: '1:1', frame: 0 });
  const s = samples(r.image, [20, 20]);
  expectCorners(s, { TL: 'orange', TR: 'green', BL: 'pink', BR: 'cyan' });
  assert.deepEqual(s.centre.rgb, PALETTE.cyan);
  assert.deepEqual(getPx(r.image, 0, 0), PALETTE.orange);
  assert.equal(r.meta, 'Transformed image (0°, flip none, crop 1:1).');
  pixelCases.crop1x1 = { settings: { degrees: 0, flip: 'none', cropRatio: '1:1', frame: 0, frameColor: '#ffffff' }, width: r.width, height: r.height, rotatedSize: r.rotatedSize, crop: r.crop, meta: r.meta, filename: r.filename, samples: s, extra: { '0,0': getPx(r.image, 0, 0) } };
  console.log('crop1x1', r.width, r.height, JSON.stringify(s));
}

// (d) frame 6px at 0 degrees, default white frame colour
{
  const r = transform(fixture, { degrees: 0, flip: 'none', cropRatio: 'none', frame: 6 });
  assert.equal(r.width, 92); assert.equal(r.height, 52);
  const pts = { '0,0': [0, 0], '5,5': [5, 5], '6,6': [6, 6], '85,6': [85, 6], '6,45': [6, 45], '85,45': [85, 45], centre: [46, 26] };
  const got = {}; for (const [k, [x, y]] of Object.entries(pts)) got[k] = { x, y, rgb: getPx(r.image, x, y) };
  assert.deepEqual(got['0,0'].rgb, PALETTE.white); assert.deepEqual(got['5,5'].rgb, PALETTE.white);
  assert.deepEqual(got['6,6'].rgb, PALETTE.red); assert.deepEqual(got['85,6'].rgb, PALETTE.blue);
  assert.deepEqual(got['6,45'].rgb, PALETTE.violet); assert.deepEqual(got['85,45'].rgb, PALETTE.yellow);
  assert.deepEqual(got.centre.rgb, PALETTE.cyan); // dest (46,26) = source (40,20): bottom row, third block
  assert.equal(r.meta, 'Transformed image (0°, flip none, 6px frame).');
  pixelCases.frame6 = { settings: { degrees: 0, flip: 'none', cropRatio: 'none', frame: 6, frameColor: '#ffffff' }, width: r.width, height: r.height, rotatedSize: r.rotatedSize, crop: r.crop, meta: r.meta, filename: r.filename, samples: got };
  console.log('frame6', r.width, r.height, JSON.stringify(got));
}

// combined pipeline: flip horizontal + rotate 90 + crop 1:1 + frame 4
{
  const r = transform(fixture, { degrees: 90, flip: 'horizontal', cropRatio: '1:1', frame: 4 });
  assert.equal(r.width, 48); assert.equal(r.height, 48);
  assert.deepEqual(r.crop, { cropW: 40, cropH: 40, srcX: 0, srcY: 20 });
  const pts = { '0,0': [0, 0], '3,3': [3, 3], '4,4': [4, 4], '43,4': [43, 4], '4,43': [4, 43], '43,43': [43, 43], centre: [24, 24] };
  const got = {}; for (const [k, [x, y]] of Object.entries(pts)) got[k] = { x, y, rgb: getPx(r.image, x, y) };
  assert.deepEqual(got['0,0'].rgb, PALETTE.white); assert.deepEqual(got['3,3'].rgb, PALETTE.white);
  assert.deepEqual(got['4,4'].rgb, PALETTE.cyan); assert.deepEqual(got['43,4'].rgb, PALETTE.green);
  assert.deepEqual(got['4,43'].rgb, PALETTE.pink); assert.deepEqual(got['43,43'].rgb, PALETTE.orange);
  assert.deepEqual(got.centre.rgb, PALETTE.orange);
  assert.equal(r.meta, 'Transformed image (90°, flip horizontal, crop 1:1, 4px frame).');
  pixelCases.combined = { settings: { degrees: 90, flip: 'horizontal', cropRatio: '1:1', frame: 4, frameColor: '#ffffff' }, width: r.width, height: r.height, rotatedSize: r.rotatedSize, crop: r.crop, meta: r.meta, filename: r.filename, samples: got };
  console.log('combined', r.width, r.height, JSON.stringify(got));
}

// extra probe-only orientations
{
  const r180 = transform(fixture, { degrees: 180, flip: 'none', cropRatio: 'none', frame: 0 });
  const s180 = samples(r180.image, [40, 20]);
  expectCorners(s180, { TL: 'yellow', TR: 'violet', BL: 'blue', BR: 'red' });
  const rV = transform(fixture, { degrees: 0, flip: 'vertical', cropRatio: 'none', frame: 0 });
  const sV = samples(rV.image, [40, 20]);
  expectCorners(sV, { TL: 'violet', TR: 'yellow', BL: 'red', BR: 'blue' });
  const r45 = transform(fixture, { degrees: 45, flip: 'none', cropRatio: 'none', frame: 0 });
  assert.equal(r45.degrees, 0); assert.equal(r45.width, 80); assert.equal(r45.height, 40);
  pixelCases.rotate180 = { width: r180.width, height: r180.height, samples: s180 };
  pixelCases.flipVertical = { width: rV.width, height: rV.height, samples: sV };
  console.log('rotate180 corners', JSON.stringify(s180), 'flipVertical', JSON.stringify(sV));
}

// alpha: final canvas is filled with frameColor first (:801-802), then the
// rotated crop is drawn over it (:803), so transparent source pixels show
// the frame colour and semi-transparent pixels blend with it.
assert.deepEqual(compositeOver([255, 0, 0, 0], PALETTE.white), [255, 255, 255, 255]);
assert.deepEqual(compositeOver([255, 0, 0, 128], PALETTE.white), [255, 127, 127, 255]);
assert.deepEqual(compositeOver([255, 0, 0, 255], PALETTE.white), [255, 0, 0, 255]);

const cases = {
  tool: 'image-transform',
  processor: 'src/tools/suite/images-extras.ts:769-812 (batch-rotate/image-transform branch), :118-121 rotatedSize, :296-301 num/stemOf, :4-8 MAX_PIXELS, :31-33 loadBitmaps (first 20), :17-21 toBlob (image/png default)',
  registry: 'src/tools/suite/registry.ts:3861',
  descriptionClaim: 'Rotate, Flip & Crop (Batch) — Rotate, flip, crop to a ratio and frame, one image or hundreds.',
  descriptionFlags: [
    'hundreds: loadBitmaps loads at most 20 files (:5,:31-33) and the loop then expects a bitmap for every chosen file, so 21+ files stop the run with an error and no download rather than trimming to 20.',
    'arbitrary degrees: only 0/90/180/270 after rounding survive (:771); 45, -90, 360 and 270-via-negative all run as 0, with no expanded canvas or fill wedges because no free angle ever runs.',
  ],
  defaults: { degrees: 90, flip: 'none', cropRatio: 'none', frame: 0, frameColor: '#ffffff', ratios: Object.keys(RATIO_VALUE) },
  pipelineOrder: [
    '1. snap degrees to 0/90/180/270 (anything else -> 0) and clamp frame to 0..120 rounded',
    '2. rotated size from source dims (90/270 swap)',
    '3. crop size from the ROTATED dims vs target ratio, centred (source rect may start at a half pixel when the trim is odd)',
    '4. flip + rotate onto a temp canvas at rotated size: translate(centre) -> rotate(deg) -> scale(-1,1) or (1,-1) -> drawImage centred; scale acts on source points first, so flip happens in source axes before the clockwise turn',
    '5. final canvas cropW+2*frame x cropH+2*frame filled with frameColor, centre crop drawn at (frame,frame) at original size, source-over (transparent source shows frameColor)',
    '6. encode PNG once per file; one file downloads alone, two or more only as transformed-images.zip (stored entries)',
  ],
  fixture: {
    file: 'eight-blocks.png', width: FW, height: FH, pngBytes: png.length,
    blocks: GRID.map((row, ry) => row.map((name, cx) => ({ name, x: cx * BLOCK, y: ry * BLOCK, rgb: PALETTE[name] }))),
    palette: PALETTE,
    cornerSamplesInsetPx: INSET,
  },
  degreeRows,
  cropTables: { '400x200 (rw x rh)': crop400x200, '333x777 (rw x rh)': crop333x777, '200x400 (400x200 rotated 90) 1:1': cropRect(200, 400, '1:1') },
  frameClamp: { '-5': snapFrame(-5), '121': snapFrame(121), '6.4': snapFrame(6.4), '6.6': snapFrame(6.6) },
  pixelCases,
};
await writeFile(new URL('../../tests/fixtures/examples/image-transform/cases.json', import.meta.url), JSON.stringify(cases, null, 2) + '\n');
console.log('cases.json written; ALL ASSERTIONS PASSED');
