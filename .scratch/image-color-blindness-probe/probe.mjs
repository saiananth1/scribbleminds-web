// Probe for image-color-blindness landing guide.
// Ports CB_MATRICES and applyMatrix verbatim from
// src/tools/suite/images-extras.ts:111-116 and :74-83 (processor branch :933-938).
// Assignment into a Uint8ClampedArray reproduces the browser storage behaviour
// (clamp to 0-255, round ties to even) used by the real processor.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CB_MATRICES = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

// Verbatim port of applyMatrix (images-extras.ts:74-83): reads r,g,b, writes only
// the first three channels; the alpha byte (data[i+3]) is never written.
function applyMatrix(data, m) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i] = m[0] * r + m[1] * g + m[2] * b;
    data[i + 1] = m[3] * r + m[4] * g + m[5] * b;
    data[i + 2] = m[6] * r + m[7] * g + m[8] * b;
  }
}

function simulate(rgba, type) {
  const data = new Uint8ClampedArray(rgba);
  applyMatrix(data, CB_MATRICES[type]);
  return [...data];
}

const INPUTS = {
  red: [255, 0, 0, 255],
  green: [0, 255, 0, 255],
  blue: [0, 0, 255, 255],
  yellow: [255, 255, 0, 255],
  cyan: [0, 255, 255, 255],
  magenta: [255, 0, 255, 255],
  grey128: [128, 128, 128, 255],
  white: [255, 255, 255, 255],
  black: [0, 0, 0, 255],
};

const TYPES = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'];

// 9 inputs x 4 types = 36 combos.
const results = {};
for (const type of TYPES) {
  results[type] = {};
  for (const [name, rgba] of Object.entries(INPUTS)) {
    results[type][name] = simulate(rgba, type);
  }
}

// Alpha pixel: semi-transparent red; applyMatrix does not write channel 3.
const alphaPixel = [255, 0, 0, 128];
const alphaCases = Object.fromEntries(TYPES.map((t) => [t, simulate(alphaPixel, t)]));

// Hand-checks.
const deutRed = results.deuteranopia.red; // hand: R=.625*255=159.375->159, G=.7*255=178.5->178 (tie to even), B=0
const deutGreen = results.deuteranopia.green; // hand: R=.375*255=95.625->96, G=.3*255=76.5->76 (tie to even), B=.3*255=76.5->76
const deutPairIdentical = deutRed.slice(0, 3).join(',') === deutGreen.slice(0, 3).join(',');
const deutPairDiff = deutRed.slice(0, 3).map((v, i) => v - deutGreen[i]);

// Achromatopsia luminance of primaries (same weights each row):
// red: .299*255=76.245->76, green: .587*255=149.685->150, blue: .114*255=29.07->29
// yellow: (.299+.587)*255=225.93->226 ; grey128: (.299+.587+.114)*128=128
const handChecks = {
  deuteranopia: {
    red: deutRed,
    green: deutGreen,
    identical: deutPairIdentical,
    channelDiffRedMinusGreen: deutPairDiff,
    note: 'Pure red and pure green do NOT become the same RGB under deuteranopia with this matrix: red -> rgb(159, 178, 0), green -> rgb(96, 76, 76). The red/green hue opposition collapses into yellow-olive vs muted brown-grey, but the simulated values still differ (notably the blue channel 0 vs 76).',
  },
  tritanopia: {
    blue: results.tritanopia.blue, // hand: R=0, G=.567*255=144.585->145, B=.525*255=133.875->134
    yellow: results.tritanopia.yellow, // hand: R=(.95+.05)*255=255, G=.433*255=110.415->110, B=.475*255=121.125->121
    identical: results.tritanopia.blue.slice(0, 3).join(',') === results.tritanopia.yellow.slice(0, 3).join(','),
    note: 'Blue and yellow do NOT become the same RGB under tritanopia either: blue -> rgb(0, 145, 134), yellow -> rgb(255, 110, 121).',
  },
  achromatopsia: {
    red: results.achromatopsia.red,
    green: results.achromatopsia.green,
    blue: results.achromatopsia.blue,
    yellow: results.achromatopsia.yellow,
    grey128: results.achromatopsia.grey128,
    note: 'Achromatopsia grey value is .299R+.587G+.114B: red 76.245->76, green 149.685->150, blue 29.07->29, yellow 225.93->226. A neutral grey (128,128,128) is preserved because the weights sum to 1.',
  },
  alpha: {
    input: alphaPixel,
    outputs: alphaCases,
    alphaPreservedInAllTypes: TYPES.every((t) => alphaCases[t][3] === 128),
    note: 'applyMatrix never writes data[i+3]; the alpha byte stays 128 for a [255, 0, 0, 128] pixel in this probe model.',
  },
  rowSums: Object.fromEntries(
    TYPES.map((t) => [
      t,
      [0, 1, 2].map((row) => {
        const m = CB_MATRICES[t].slice(row * 3, row * 3 + 3);
        return Math.round(m.reduce((a, b) => a + b, 0) * 1000) / 1000;
      }),
    ]),
  ),
  anyIdenticalPairsAmongInputs: Object.fromEntries(
    TYPES.map((t) => {
      const pairs = [];
      const names = Object.keys(INPUTS);
      for (let i = 0; i < names.length; i += 1) {
        for (let j = i + 1; j < names.length; j += 1) {
          if (results[t][names[i]].slice(0, 3).join(',') === results[t][names[j]].slice(0, 3).join(',')) {
            pairs.push([names[i], names[j]]);
          }
        }
      }
      return [t, pairs];
    }),
  ),
};

// --- Tiny PNG fixture: hand-rolled PNG via zlib + crc32 ---------------------
// 300 x 60 px, five opaque 60 px blocks: red, green, blue, yellow, grey128.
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
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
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

function writePng(path, width, height, rgbaRows) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  // Each scanline: filter byte 0 + width*4 RGBA bytes.
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    raw.set(rgbaRows[y], rowStart + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const png = Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
  writeFileSync(path, png);
  return png.length;
}

const FIXTURE_BLOCKS = ['red', 'green', 'blue', 'yellow', 'grey128'];
const fixtureWidth = 300;
const fixtureHeight = 60;
const blockWidth = 60;
const rows = [];
for (let y = 0; y < fixtureHeight; y += 1) {
  const row = new Uint8Array(fixtureWidth * 4);
  FIXTURE_BLOCKS.forEach((name, i) => {
    const [r, g, b, a] = INPUTS[name];
    for (let x = i * blockWidth; x < (i + 1) * blockWidth; x += 1) {
      const o = x * 4;
      row[o] = r;
      row[o + 1] = g;
      row[o + 2] = b;
      row[o + 3] = a;
    }
  });
  rows.push(row);
}

// --- Write outputs ------------------------------------------------------------
const here = dirname(fileURLToPath(import.meta.url)); // .scratch/image-color-blindness-probe
const repoRoot = join(here, '..', '..');
const fixtureDir = join(repoRoot, 'tests', 'fixtures', 'examples', 'image-color-blindness');
mkdirSync(fixtureDir, { recursive: true });

const centres = FIXTURE_BLOCKS.map((name, i) => ({
  name,
  x: i * blockWidth + 30,
  y: 30,
  input: INPUTS[name],
}));

const pngBytes = writePng(join(fixtureDir, 'swatches.png'), fixtureWidth, fixtureHeight, rows);

const expectedFixture = Object.fromEntries(
  TYPES.map((t) => [t, centres.map((c) => results[t][c.name])]),
);

const cases = {
  tool: 'image-color-blindness',
  processor: 'src/tools/suite/images-extras.ts:111-116 (CB_MATRICES), :74-83 (applyMatrix), :933-938 (branch)',
  registry: 'src/tools/suite/registry.ts:3860',
  matrices: CB_MATRICES,
  inputs: INPUTS,
  types: TYPES,
  results,
  alphaPixel: { input: alphaPixel, byType: alphaCases },
  handChecks,
  fixture: {
    file: 'swatches.png',
    width: fixtureWidth,
    height: fixtureHeight,
    blocks: centres,
    pngBytes,
    centres,
    expectedByType: expectedFixture,
  },
};

writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(cases, null, 2)}\n`);

console.log(`Wrote ${join(fixtureDir, 'cases.json')}`);
console.log(`Wrote ${join(fixtureDir, 'swatches.png')} (${pngBytes} bytes, ${fixtureWidth}x${fixtureHeight})`);
for (const type of TYPES) {
  console.log(`\n[${type}]`);
  for (const [name, rgba] of Object.entries(INPUTS)) {
    const out = results[type][name];
    console.log(`  ${name.padEnd(8)} ${JSON.stringify(rgba)} -> rgb(${out[0]}, ${out[1]}, ${out[2]}) a=${out[3]}`);
  }
}
console.log('\nAlpha [255,0,0,128] by type:', JSON.stringify(alphaCases));
console.log('\nHand-checks:', JSON.stringify(handChecks, null, 2));
