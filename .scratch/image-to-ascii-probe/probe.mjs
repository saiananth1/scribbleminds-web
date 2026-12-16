// Probe for image-to-ascii. Ported verbatim (resize step modelled, see below)
// from src/tools/suite/images-workbench-suite.ts:450-467 (slug 'image-to-ascii')
// and the registry entry src/tools/suite/registry.ts:2329-2344.
//
// Processor core:
//   const cols = Math.max(24, Math.min(140, Math.round(num('width', 72))));
//   const rows = Math.max(10, Math.round((bitmap.height / bitmap.width) * cols * 0.5));
//   const [, ctx] = makeCanvas(cols, rows);
//   ctx.drawImage(bitmap, 0, 0, cols, rows);
//   const ramp = '@%#*+=-:. ';
//   lum = (0.299*R + 0.587*G + 0.114*B) / 255
//   ramp[Math.min(ramp.length - 1, Math.floor(lum * (ramp.length - 1)))]
//   return { meta: `${cols} x ${rows} ASCII character grid`, text: lines.join('\n'), format: 'code' };
//
// RESIZE MODEL: the code delegates resizing to canvas drawImage() and sets no
// imageSmoothingEnabled / imageSmoothingQuality, so sub-cell filtering is the
// browser engine's, not this code's. This probe models the canvas step as an
// area-weighted average into a Uint8ClampedArray (integer dest pixels, as
// getImageData returns). All PNG-fixture cases are block-aligned (each dest
// cell maps to a uniform source block whose colour sits mid-ramp-band), so
// area-average, centre-sample and bilinear models all give the same dest
// pixel and the same character. The single-bright-pixel cases are the
// deliberate exception: they show the area-model result and are flagged as
// engine-dependent in the guide; no live assertion is made on them.
//
// This probe writes tests/fixtures/examples/image-to-ascii/cases.json and the
// hand-rolled (zlib + crc32) gradient-strip.png fixture.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const probeDir = dirname(fileURLToPath(import.meta.url));
const root = join(probeDir, '..', '..');
const outDir = join(root, 'tests', 'fixtures', 'examples', 'image-to-ascii');
mkdirSync(outDir, { recursive: true });

// --- hand-rolled PNG (zlib + crc32), RGBA colour type 6 ---------------------
const crcTable = (() => {
  const t = new Int32Array(256);
  let n;
  for (n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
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
function makePngRgba(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type 6 = RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter type None
    pixels.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- verbatim port: luminance loop (images-workbench-suite.ts:456-467) ------
const RAMP = '@%#*+=-:. '; // line 456, length 10, last char is a space
function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}
function colsFor(widthInput) {
  // line 451; num('width', 72) fallback only when Number(...) is not finite.
  return Math.max(24, Math.min(140, Math.round(num({ width: widthInput }, 'width', 72))));
}
function rowsFor(srcW, srcH, cols) {
  // line 452: aspect compensation 0.5, minimum 10 rows, no maximum in code.
  return Math.max(10, Math.round((srcH / srcW) * cols * 0.5));
}
function convertDestPixels(dest, cols, rows) {
  const lines = [];
  for (let y = 0; y < rows; y += 1) {
    let line = '';
    for (let x = 0; x < cols; x += 1) {
      const i = (y * cols + x) * 4;
      const lum = (0.299 * dest[i] + 0.587 * dest[i + 1] + 0.114 * dest[i + 2]) / 255;
      line += RAMP[Math.min(RAMP.length - 1, Math.floor(lum * (RAMP.length - 1)))];
    }
    lines.push(line);
  }
  return { meta: `${cols} × ${rows} ASCII character grid`, text: lines.join('\n') };
}

// --- resize model: area-weighted average into integer dest pixels -----------
function resizeAreaAverage(src, srcW, srcH, cols, rows) {
  const dest = new Uint8ClampedArray(cols * rows * 4);
  for (let cy = 0; cy < rows; cy += 1) {
    for (let cx = 0; cx < cols; cx += 1) {
      const x0 = (cx * srcW) / cols;
      const x1 = ((cx + 1) * srcW) / cols;
      const y0 = (cy * srcH) / rows;
      const y1 = ((cy + 1) * srcH) / rows;
      let r = 0, g = 0, b = 0, a = 0, total = 0;
      for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy += 1) {
        const oy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        if (oy <= 0) continue;
        for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx += 1) {
          const ox = Math.min(x1, sx + 1) - Math.max(x0, sx);
          if (ox <= 0) continue;
          const wgt = ox * oy;
          const o = (sy * srcW + sx) * 4;
          r += src[o] * wgt; g += src[o + 1] * wgt; b += src[o + 2] * wgt; a += src[o + 3] * wgt;
          total += wgt;
        }
      }
      const d = (cy * cols + cx) * 4;
      dest[d] = r / total; dest[d + 1] = g / total; dest[d + 2] = b / total; dest[d + 3] = a / total;
    }
  }
  return dest;
}
function convertSource(src, srcW, srcH, widthInput) {
  const cols = colsFor(widthInput);
  const rows = rowsFor(srcW, srcH, cols);
  const dest = resizeAreaAverage(src, srcW, srcH, cols, rows);
  return { cols, rows, ...convertDestPixels(dest, cols, rows) };
}

// --- synthetic source builders ----------------------------------------------
function makePixels(w, h, painter) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [r, g, b, a = 255] = painter(x, y);
      const o = (y * w + x) * 4;
      px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
    }
  }
  return px;
}
const grey = (v) => [v, v, v];

function assertEq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Assertion failed (${label}):\n  expected ${e}\n  got      ${a}`);
}

// --- clamp behaviour (line 451, in code, not only input attrs) --------------
assertEq(RAMP.length, 10, 'ramp length');
assertEq(colsFor(72), 72, 'default width 72');
assertEq(colsFor(24), 24, 'min width');
assertEq(colsFor(10), 24, 'width 10 clamped up to 24 in code');
assertEq(colsFor(0), 24, 'width 0 clamped up to 24 in code');
assertEq(colsFor(140), 140, 'max width');
assertEq(colsFor(200), 140, 'width 200 clamped down to 140 in code');
assertEq(colsFor(72.6), 73, 'width rounded');
assertEq(colsFor(undefined), 72, 'missing width falls back to 72 via num()');
assertEq(colsFor(''), 24, 'empty string: Number("")=0 is finite, clamped to 24 (not the 72 fallback)');
const clampCases = [
  { widthInput: 10, cols: colsFor(10) },
  { widthInput: 0, cols: colsFor(0) },
  { widthInput: 24, cols: colsFor(24) },
  { widthInput: 72, cols: colsFor(72) },
  { widthInput: 140, cols: colsFor(140) },
  { widthInput: 200, cols: colsFor(200) },
];

// --- row math (line 452) ------------------------------------------------------
assertEq(rowsFor(48, 48, 24), 12, 'square 48x48 at 24 cols -> round(24*0.5)=12');
assertEq(rowsFor(240, 120, 24), 10, 'wide 240x120 at 24 cols -> round(6) clamped to min 10');
assertEq(rowsFor(120, 240, 24), 24, 'tall 120x240 at 24 cols -> round(2*24*0.5)=24');
assertEq(rowsFor(480, 480, 24), 12, 'fixture 480x480 at 24 cols -> 12');
assertEq(rowsFor(480, 480, 48), 24, 'fixture 480x480 at 48 cols -> 24');
const rowCases = [
  { source: '480x480 square', widthInput: 24, cols: 24, formulaRows: Math.round((480 / 480) * 24 * 0.5), rows: rowsFor(480, 480, 24) },
  { source: '240x120 wide', widthInput: 24, cols: 24, formulaRows: Math.round((120 / 240) * 24 * 0.5), rows: rowsFor(240, 120, 24) },
  { source: '120x240 tall', widthInput: 24, cols: 24, formulaRows: Math.round((240 / 120) * 24 * 0.5), rows: rowsFor(120, 240, 24) },
];

// --- ramp bands for neutral grey (weights sum to 1, so lum = v/255) ----------
// idx = floor(v/255 * 9); bands (weighted sum): @ [0,28.3) % [28.3,56.7)
// # [56.7,85) * [85,113.3) + [113.3,141.7) = [141.7,170) - [170,198.3)
// : [198.3,226.7) . [226.7,255) and space only at exactly 255 (floor(1*9)=9).
const LEVELS = [0, 42, 71, 99, 128, 156, 184, 212, 240, 255];
const LEVEL_CHARS = ['@', '%', '#', '*', '+', '=', '-', ':', '.', ' '];
LEVELS.forEach((v, i) => {
  assertEq(convertDestPixels(new Uint8ClampedArray([v, v, v, 255]), 1, 1).text, LEVEL_CHARS[i], `grey ${v} -> '${LEVEL_CHARS[i]}'`);
});
assertEq(convertDestPixels(new Uint8ClampedArray([254, 254, 254, 255]), 1, 1).text, '.', 'grey 254 -> dot, not space');
assertEq(convertDestPixels(new Uint8ClampedArray([128, 128, 128, 255]), 1, 1).text, '+', 'mid-grey 128 -> +');
// Pure colours separate the weights: red lum .299 -> idx2 '#'; green .587 -> idx5 '='; blue .114 -> idx1 '%'.
assertEq(convertDestPixels(new Uint8ClampedArray([255, 0, 0, 255]), 1, 1).text, '#', 'pure red 255 -> #');
assertEq(convertDestPixels(new Uint8ClampedArray([0, 255, 0, 255]), 1, 1).text, '=', 'pure green 255 -> =');
assertEq(convertDestPixels(new Uint8ClampedArray([0, 0, 255, 255]), 1, 1).text, '%', 'pure blue 255 -> %');

// --- cases through the full source -> resize -> convert port -----------------
const cases = [];
function addCase(name, description, srcW, srcH, widthInput, src, expectedText) {
  const got = convertSource(src, srcW, srcH, widthInput);
  assertEq(got.text, expectedText, `${name} exact text (independent construction vs port)`);
  const entry = {
    name,
    description,
    source: { width: srcW, height: srcH },
    widthInput,
    cols: got.cols,
    rows: got.rows,
    meta: got.meta,
    expected: got.text,
  };
  cases.push(entry);
  return entry;
}
const rep = (s, n) => Array.from({ length: n }, () => s).join('\n');

addCase('all-black', '48x48 all rgb(0,0,0) at width 24', 48, 48, 24,
  makePixels(48, 48, () => grey(0)), rep('@'.repeat(24), 12));
addCase('all-white', '48x48 all rgb(255,255,255) at width 24; every line is 24 spaces', 48, 48, 24,
  makePixels(48, 48, () => grey(255)), rep(' '.repeat(24), 12));
addCase('mid-grey', '48x48 all rgb(128,128,128) at width 24', 48, 48, 24,
  makePixels(48, 48, () => grey(128)), rep('+'.repeat(24), 12));
addCase('grey-254', '48x48 all rgb(254,254,254) at width 24: dot, not space', 48, 48, 24,
  makePixels(48, 48, () => grey(254)), rep('.'.repeat(24), 12));
addCase('half-black-half-white', '48x48, left half black, right half white, at width 24', 48, 48, 24,
  makePixels(48, 48, (x) => grey(x < 24 ? 0 : 255)), rep('@'.repeat(12) + ' '.repeat(12), 12));
// Single bright pixel, AREA-MODEL result (engine-dependent live; see header).
// At width 24 the dest cell is 2x4 source px: 1 white of 8 -> avg 32 -> '%'.
{
  const src = makePixels(48, 48, (x, y) => grey(x === 12 && y === 10 ? 255 : 0));
  const lines = Array.from({ length: 12 }, () => '@'.repeat(24));
  lines[2] = '@'.repeat(6) + '%' + '@'.repeat(17);
  addCase('single-bright-pixel-width24', '48x48 black with one white pixel at (12,10); area model: cell (6,2) averages 1 white + 7 black px -> 32 -> %', 48, 48, 24, src, lines.join('\n'));
}
// Same pixel at custom width 48 (allowed: 24..140): dest cell 1x2 -> avg 128 -> '+'.
{
  const src = makePixels(48, 48, (x, y) => grey(x === 12 && y === 10 ? 255 : 0));
  const lines = Array.from({ length: 24 }, () => '@'.repeat(48));
  lines[5] = '@'.repeat(12) + '+' + '@'.repeat(35);
  addCase('single-bright-pixel-width48', 'same 48x48 source at custom width 48: cell (12,5) averages white+black -> 128 -> +', 48, 48, 48, src, lines.join('\n'));
}
addCase('pure-red', '48x48 all rgb(255,0,0) at width 24', 48, 48, 24,
  makePixels(48, 48, () => [255, 0, 0]), rep('#'.repeat(24), 12));
addCase('pure-green', '48x48 all rgb(0,255,0) at width 24', 48, 48, 24,
  makePixels(48, 48, () => [0, 255, 0]), rep('='.repeat(24), 12));
addCase('pure-blue', '48x48 all rgb(0,0,255) at width 24', 48, 48, 24,
  makePixels(48, 48, () => [0, 0, 255]), rep('%'.repeat(24), 12));

// --- gradient-strip PNG fixture (main worked example) ------------------------
// 480x480 source; at width 24 each cell is 20x40 source px; at width 48, 10x20.
// Blocks are uniform and mid-band, so resize model choice cannot flip a char.
const FW = 480, FH = 480, BLOCK = 20;
const fixturePixels = makePixels(FW, FH, (x) => grey(LEVELS[Math.floor(x / BLOCK) % 10]));
const gradientRow24 = LEVEL_CHARS.concat(LEVEL_CHARS, LEVEL_CHARS.slice(0, 4)).join('');
assertEq(gradientRow24, '@%#*+=-:. @%#*+=-:. @%#*', 'gradient row at width 24 (24 chars)');
const gradient24 = addCase('gradient-strip-width24', 'gradient-strip.png (480x480, twenty-px grey blocks tiling ramp levels) at width 24', FW, FH, 24, fixturePixels, rep(gradientRow24, 12));
const gradientRow48 = LEVEL_CHARS.map((c) => c + c).join('').repeat(2) + LEVEL_CHARS.slice(0, 4).map((c) => c + c).join('');
assertEq(gradientRow48.length, 48, 'gradient row at width 48 length');
const gradient48 = addCase('gradient-strip-width48', 'same gradient-strip.png at custom width 48: each level block is now 2 columns wide, 24 rows', FW, FH, 48, fixturePixels, rep(gradientRow48, 24));

const png = makePngRgba(FW, FH, Buffer.from(fixturePixels.buffer));
writeFileSync(join(outDir, 'gradient-strip.png'), png);
// IHDR sanity read-back.
assertEq(png.readUInt32BE(12), 0x49484452, 'PNG IHDR tag');
assertEq(png.readUInt32BE(16), FW, 'PNG width in IHDR');
assertEq(png.readUInt32BE(20), FH, 'PNG height in IHDR');

// --- alpha: the luminance loop never reads dest[i+3] (line 462) --------------
// Post-canvas dest pixels with alpha 0: char comes from RGB alone. This is a
// statement about the code loop; what RGB a transparent source pixel yields
// after canvas compositing is engine behaviour (no background fill is coded).
const alphaCases = [];
function addAlphaCase(name, rgba, expectedChar) {
  const cols = 24, rows = 12;
  const dest = new Uint8ClampedArray(cols * rows * 4);
  for (let i = 0; i < cols * rows; i += 1) dest.set(rgba, i * 4);
  const got = convertDestPixels(dest, cols, rows);
  const expected = rep(expectedChar.repeat(cols), rows);
  assertEq(got.text, expected, `${name}: alpha byte ignored by loop`);
  alphaCases.push({ name, rgba, cols, rows, meta: got.meta, expected: got.text });
}
addAlphaCase('dest-rgb255-alpha0', [255, 255, 255, 0], ' ');
addAlphaCase('dest-rgb0-alpha0', [0, 0, 0, 0], '@');
addAlphaCase('dest-red255-alpha0', [255, 0, 0, 0], '#');

const payload = {
  tool: 'image-to-ascii',
  route: '/image-tools/image-to-ascii/',
  ramp: RAMP,
  luminance: '(0.299*R + 0.587*G + 0.114*B) / 255, index floor(lum * 9) capped at 9',
  fixture: {
    file: 'gradient-strip.png',
    width: FW,
    height: FH,
    blockWidthPx: BLOCK,
    levels: LEVELS,
    size: png.length,
    caseWidth24: gradient24.name,
    caseWidth48: gradient48.name,
  },
  clampCases,
  rowCases,
  cases,
  alphaCases,
};
writeFileSync(join(outDir, 'cases.json'), JSON.stringify(payload, null, 2) + '\n');

console.log('ramp', JSON.stringify(RAMP), 'length', RAMP.length);
console.log('clamps', JSON.stringify(clampCases));
console.log('rows', JSON.stringify(rowCases));
for (const c of cases) console.log(c.name, c.meta, 'lines=' + c.expected.split('\n').length, 'firstLine=' + JSON.stringify(c.expected.split('\n')[0]));
console.log('gradient24 row', JSON.stringify(gradientRow24));
console.log('gradient48 row', JSON.stringify(gradientRow48));
console.log('fixture PNG bytes', png.length);
console.log('OK');
