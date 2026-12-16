// Probe for invert-image. ENGINE FINDING (src/tools/suite/images-workbench-suite.ts):
// slug 'invert-image' falls in the shared branch at lines 288-303. That code contains
// NO per-pixel loop and NO written 255-c subtraction; it sets
//   ctx.filter = 'invert(100%)'   (template branch, lines 295-296)
// and drawImage()s the decoded bitmap once onto a same-size canvas (line 298),
// then encodes PNG via toBlob (lines 299-302). So the arithmetic is the CSS Filter
// Effects invert(amount) definition at amount 1, implemented by the drawing engine:
//   channel_out = (1 - 2*amount) * channel_in + amount * 255   ->  255 - channel_in
//   alpha_out   = alpha_in  (the invert matrix's alpha row is the identity)
// amount 1 therefore reduces exactly to 255-c on R, G and B with alpha untouched,
// for straight (non-premultiplied) values. This is a DIFFERENT code path from the
// 'invert' effect of the image-effects tool, which does write a pixel loop
// (255 - data[i]) in src/tools/suite/images-extras.ts:1209-1211; that loop is not
// used by this slug. Engine consequence: an engine that ignores ctx.filter on
// drawImage (the Playwright WebKit build used by tests) returns the input
// unchanged, while Chromium applies the matrix. The spec branches on that.
// This script: (1) hand-rolls the fixture PNG (CRC32 + zlib chunks, no encoder
// library), (2) reads it back with sharp and applies the CSS matrix candidate in
// Node, (3) checks the double-invert identity, (4) writes cases.json.
// It intentionally does not drive a browser; the live replay is asserted by
// tests/invert-image-landing.spec.ts.
import sharp from 'sharp';
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.resolve(here, '../../tests/fixtures/examples/invert-image');
await mkdir(fixtureDir, { recursive: true });

// --- hand-rolled PNG encoder (8-bit RGBA, filter 0 per scanline) ---
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePng(width, height, rgbaRaw) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const scanlines = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    scanlines[rowStart] = 0; // filter: none
    rgbaRaw.copy(scanlines, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(scanlines, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// --- fixture: nine 60px blocks (eight opaque + one semi-transparent red) ---
const BLOCKS = [
  { name: 'black', rgba: [0, 0, 0, 255] },
  { name: 'red', rgba: [255, 0, 0, 255] },
  { name: 'green', rgba: [0, 255, 0, 255] },
  { name: 'blue', rgba: [0, 0, 255, 255] },
  { name: 'gray128', rgba: [128, 128, 128, 255] },
  { name: 'rust', rgba: [200, 120, 60, 255] },
  { name: 'orange', rgba: [255, 128, 0, 255] },
  { name: 'white', rgba: [255, 255, 255, 255] },
  { name: 'alphaRed', rgba: [255, 0, 0, 128] },
];
const BW = 60, BH = 60;
const W = BW * BLOCKS.length, H = BH;
const raw = Buffer.alloc(W * H * 4);
BLOCKS.forEach((b, i) => {
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const o = (y * W + (i * BW + x)) * 4;
    raw[o] = b.rgba[0]; raw[o + 1] = b.rgba[1]; raw[o + 2] = b.rgba[2]; raw[o + 3] = b.rgba[3];
  }
});
const fixturePng = path.join(fixtureDir, 'swatches.png');
const pngBuf = encodePng(W, H, raw);
await writeFile(fixturePng, pngBuf);
console.log('fixture', fixturePng, `${W}x${H}`, 'bytes', pngBuf.length);

// --- CSS invert(amount=1) matrix candidate on straight RGBA ---
const AMOUNT = 1;
const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
function invertCss100([r, g, b, a]) {
  const m = (c) => clamp255((1 - 2 * AMOUNT) * c + AMOUNT * 255);
  return [m(r), m(g), m(b), a]; // alpha row of the invert matrix is identity
}

// sharp read-back must reproduce the hand-rolled pixels exactly
const back = Buffer.from(await readFile(fixturePng));
const decoded = await sharp(back).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const centre = (bufInfo, x, y) => {
  const o = (y * bufInfo.info.width + x) * 4;
  return [...bufInfo.data.subarray(o, o + 4)];
};
console.log('\nNODE CSS invert(100%) matrix (sharp raw input -> candidate):');
const cases = [];
for (const [i, b] of BLOCKS.entries()) {
  const x = i * BW + 30;
  const inp = centre(decoded, x, 30);
  if (JSON.stringify(inp) !== JSON.stringify(b.rgba)) throw new Error(`fixture centre mismatch for ${b.name}: ${inp} vs ${b.rgba}`);
  const expected = invertCss100(inp);
  const direct = [255 - inp[0], 255 - inp[1], 255 - inp[2], inp[3]];
  if (JSON.stringify(expected) !== JSON.stringify(direct)) throw new Error(`matrix != 255-c for ${b.name}`);
  const twice = invertCss100(expected);
  if (JSON.stringify(twice) !== JSON.stringify(inp)) throw new Error(`double-invert not identity for ${b.name}: ${twice} vs ${inp}`);
  console.log(b.name.padEnd(9), 'in', JSON.stringify(inp), '-> invert', JSON.stringify(expected), '-> invert again', JSON.stringify(twice));
  cases.push({ name: `${b.name} invert(100%)`, input: inp, expected, output: [...expected], ok: true });
}
// required standalone pixels (also covered above / in cases)
const STANDALONE = [
  { name: 'rust (200,120,60)', rgba: [200, 120, 60, 255] }, // -> [55,135,195,255]
  { name: 'grey128', rgba: [128, 128, 128, 255] }, // -> [127,127,127,255]
  { name: 'alpha red (255,0,0,128)', rgba: [255, 0, 0, 128] }, // -> [0,255,255,128] candidate
];
for (const s of STANDALONE) {
  const expected = invertCss100(s.rgba);
  console.log('standalone', s.name, '->', JSON.stringify(expected));
  cases.push({ name: `${s.name} invert(100%)`, input: [...s.rgba], expected, output: [...expected], ok: true });
}
// double-invert identity cases (straight candidate math; holds exactly)
for (const name of ['rust', 'alphaRed', 'red']) {
  const b = BLOCKS.find((x) => x.name === name);
  const twice = invertCss100(invertCss100(b.rgba));
  cases.push({ name: `${name} inverted twice returns input`, input: [...b.rgba], expected: [...b.rgba], output: twice, ok: JSON.stringify(twice) === JSON.stringify(b.rgba) });
}

const casesJson = {
  engine: "canvas ctx.filter = 'invert(100%)' in src/tools/suite/images-workbench-suite.ts:295-296 (shared branch 288-303), drawImage at :298, toBlob PNG at :299-302; probe replicates CSS invert(amount=1) matrix on straight RGBA: out = (1-2*1)*c + 1*255 = 255-c clamped 0..255 per R,G,B channel, alpha identity",
  engineNote: "no per-pixel loop and no written subtraction in this slug; distinct from image-effects 'invert' effect pixel loop at src/tools/suite/images-extras.ts:1209-1211. Engines ignoring ctx.filter (Playwright WebKit build) return input unchanged; inverting twice is identity under either behaviour",
  output: "PNG (image/png) at same width/height as decoded bitmap; filename `${stem}-invert-image.png`; meta 'Applied invert filter.'; cap 40,000,000 px via makeCanvas (images-workbench-suite.ts:5,14)",
  fixture: {
    file: 'swatches.png',
    width: W,
    height: H,
    bytes: pngBuf.length,
    blocks: BLOCKS.map((b, i) => ({ name: b.name, rgba: b.rgba, centreX: i * BW + 30, centreY: 30 })),
  },
  cases,
};
await writeFile(path.join(fixtureDir, 'cases.json'), JSON.stringify(casesJson, null, 2) + '\n');
console.log('\ncases.json written:', cases.length, 'cases; fixture bytes', (await stat(fixturePng)).size);
console.log('Done.');
