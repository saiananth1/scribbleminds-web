// Probe for image-palette: hand-rolled RGBA PNGs + a verbatim port of the
// palette branch in src/tools/suite/images-extras.ts:347-380.
// The tool decodes with createImageBitmap, draws at native size onto a
// canvas, samples every 4th pixel (step = 4), skips alpha < 128, buckets by
// (r >> 5, g >> 5, b >> 5), sorts buckets by count descending (stable, so
// ties keep first-met bucket order), keeps the top 8 bucket averages, and
// emits lowercase hex, a Color/HEX/RGB table, and CSS custom-property text.
import { deflateSync, inflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const probeDir = dirname(fileURLToPath(import.meta.url));
const root = join(probeDir, '..', '..');
const outDir = join(root, 'tests', 'fixtures', 'examples', 'image-palette');
mkdirSync(outDir, { recursive: true });

// --- CRC32 (PNG) ---
const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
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
// RGBA PNG (color type 6, bit depth 8), filter byte 0 on every row.
function makePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type 6 = RGBA
  const rowBytes = width * 4;
  const raw = Buffer.alloc(height * (1 + rowBytes));
  for (let y = 0; y < height; y += 1) {
    const start = y * (1 + rowBytes);
    raw[start] = 0; // filter: none
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), start + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
// Decode our own PNG back (filter 0 rows only) to prove the bytes encode the
// intended pixels, and read IHDR dimensions from the encoded bytes.
function decodeOwnPng(png, width, height) {
  if (!png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    throw new Error('Bad PNG signature');
  }
  const w = png.readUInt32BE(16);
  const h = png.readUInt32BE(20);
  if (w !== width || h !== height) throw new Error(`IHDR mismatch: expected ${width}x${height}, got ${w}x${h}`);
  if (png[24] !== 8 || png[25] !== 6) throw new Error(`IHDR depth/type mismatch: ${png[24]}/${png[25]}`);
  const idatParts = [];
  let pos = 8;
  while (pos < png.length) {
    const len = png.readUInt32BE(pos);
    const type = png.subarray(pos + 4, pos + 8).toString('ascii');
    const data = png.subarray(pos + 8, pos + 8 + len);
    const expectedCrc = png.readUInt32BE(pos + 8 + len);
    if (crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])) !== expectedCrc) {
      throw new Error(`CRC mismatch in ${type} chunk`);
    }
    if (type === 'IDAT') idatParts.push(data);
    pos += 12 + len;
    if (type === 'IEND') break;
  }
  const raw = inflateSync(Buffer.concat(idatParts));
  const rowBytes = width * 4;
  if (raw.length !== height * (1 + rowBytes)) throw new Error(`Inflated length ${raw.length}, expected ${height * (1 + rowBytes)}`);
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const start = y * (1 + rowBytes);
    if (raw[start] !== 0) throw new Error(`Unexpected filter byte ${raw[start]} on row ${y}`);
    raw.copy(rgba, y * rowBytes, start + 1, start + 1 + rowBytes);
  }
  return rgba;
}
function buildPixels(width, height, pixelAt) {
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixelAt(x, y);
      const i = (y * width + x) * 4;
      rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = a;
    }
  }
  return rgba;
}

// --- Real tool logic, verbatim port of images-extras.ts:354-378 ---
// (canvas creation / getImageData replaced by the decoded RGBA bytes above;
// the 40-megapixel cap in makeCanvas is images-extras.ts:4,8.)
function extractPalette(data) {
  const buckets = new Map();
  const step = 4;
  let visited = 0;
  let skippedAlpha = 0;
  for (let i = 0; i < data.length; i += step * 4) {
    visited += 1;
    if (data[i + 3] < 128) { skippedAlpha += 1; continue; }
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = `${r >> 5},${g >> 5},${b >> 5}`;
    const cur = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    cur.count += 1;
    cur.r += r;
    cur.g += g;
    cur.b += b;
    buckets.set(key, cur);
  }
  const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
  const topBuckets = sorted.slice(0, 8);
  const top = topBuckets
    .map((c) => [c.r / c.count, c.g / c.count, c.b / c.count]);
  const hexes = top.map(([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`);
  return {
    meta: `Dominant palette (${top.length} colors).`,
    hexes,
    counts: topBuckets.map((c) => c.count),
    bucketsTotal: buckets.size,
    visited,
    skippedAlpha,
    counted: visited - skippedAlpha,
    rows: hexes.map((h, i) => [String(i + 1), h, top[i].map((v) => Math.round(v)).join(', ')]),
    text: hexes.map((h, i) => `--palette-${i + 1}: ${h};`).join('\n'),
  };
}
const HEADER = ['Color', 'HEX', 'RGB']; // images-extras.ts:375

function assertEq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Assertion failed (${label}): expected ${e}, got ${a}`);
}

const RED = [204, 32, 24, 255]; // #cc2018, bucket (6,1,0)
const GREEN = [24, 160, 72, 255]; // #18a048, bucket (0,5,2)
const BLUE = [32, 64, 192, 255]; // #2040c0, bucket (1,2,6)
const GRAYS = [16, 48, 80, 112, 144, 176, 208, 240]; // buckets 0..7

const specs = [
  {
    name: 'blocks',
    file: 'blocks-40x100.png',
    width: 40,
    height: 100,
    description: '40 x 100 opaque horizontal bands: rows 0-59 rgb(204, 32, 24) (top 60%), rows 60-89 rgb(24, 160, 72) (middle 30%), rows 90-99 rgb(32, 64, 192) (bottom 10%). Width 40 is divisible by the step of 4, so each row contributes exactly 10 sampled pixels and the sampled counts keep the 60/30/10 proportions.',
    pixelAt: (_x, y) => (y < 60 ? RED : y < 90 ? GREEN : BLUE),
    expected: {
      hexes: ['#cc2018', '#18a048', '#2040c0'],
      counts: [600, 300, 100],
      visited: 1000,
      counted: 1000,
      skippedAlpha: 0,
      bucketsTotal: 3,
      meta: 'Dominant palette (3 colors).',
      rows: [
        ['1', '#cc2018', '204, 32, 24'],
        ['2', '#18a048', '24, 160, 72'],
        ['3', '#2040c0', '32, 64, 192'],
      ],
      text: '--palette-1: #cc2018;\n--palette-2: #18a048;\n--palette-3: #2040c0;',
    },
  },
  {
    name: 'single',
    file: 'single-32x32.png',
    width: 32,
    height: 32,
    description: '32 x 32 opaque solid rgb(18, 144, 207).',
    pixelAt: () => [18, 144, 207, 255],
    expected: {
      hexes: ['#1290cf'],
      counts: [256],
      visited: 256,
      counted: 256,
      skippedAlpha: 0,
      bucketsTotal: 1,
      meta: 'Dominant palette (1 colors).',
      rows: [['1', '#1290cf', '18, 144, 207']],
      text: '--palette-1: #1290cf;',
    },
  },
  {
    name: 'grey-gradient',
    file: 'grey-gradient-40x80.png',
    width: 40,
    height: 80,
    description: '40 x 80 opaque horizontal grey bands, 10 rows each: 16, 48, 80, 112, 144, 176, 208, 240. Each value sits alone in its >>5 bucket (0..7) and every band contributes the same sampled count (100), so the tie keeps first-met scan order, top band first.',
    pixelAt: (_x, y) => {
      const g = GRAYS[Math.floor(y / 10)];
      return [g, g, g, 255];
    },
    expected: {
      hexes: ['#101010', '#303030', '#505050', '#707070', '#909090', '#b0b0b0', '#d0d0d0', '#f0f0f0'],
      counts: [100, 100, 100, 100, 100, 100, 100, 100],
      visited: 800,
      counted: 800,
      skippedAlpha: 0,
      bucketsTotal: 8,
      meta: 'Dominant palette (8 colors).',
      rows: [
        ['1', '#101010', '16, 16, 16'],
        ['2', '#303030', '48, 48, 48'],
        ['3', '#505050', '80, 80, 80'],
        ['4', '#707070', '112, 112, 112'],
        ['5', '#909090', '144, 144, 144'],
        ['6', '#b0b0b0', '176, 176, 176'],
        ['7', '#d0d0d0', '208, 208, 208'],
        ['8', '#f0f0f0', '240, 240, 240'],
      ],
      text: '--palette-1: #101010;\n--palette-2: #303030;\n--palette-3: #505050;\n--palette-4: #707070;\n--palette-5: #909090;\n--palette-6: #b0b0b0;\n--palette-7: #d0d0d0;\n--palette-8: #f0f0f0;',
    },
  },
  {
    name: 'transparent',
    file: 'transparent-16x16.png',
    width: 16,
    height: 16,
    description: '16 x 16 fully transparent red rgb(255, 0, 0) at alpha 0. Every sampled pixel is below alpha 128, so no bucket is formed.',
    pixelAt: () => [255, 0, 0, 0],
    expected: {
      hexes: [],
      counts: [],
      visited: 64,
      counted: 0,
      skippedAlpha: 64,
      bucketsTotal: 0,
      meta: 'Dominant palette (0 colors).',
      rows: [],
      text: '',
    },
  },
];

const cases = specs.map((s) => {
  const rgba = buildPixels(s.width, s.height, s.pixelAt);
  const png = makePng(s.width, s.height, rgba);
  const decoded = decodeOwnPng(png, s.width, s.height);
  if (!decoded.equals(rgba)) throw new Error(`PNG round-trip mismatch for ${s.file}`);
  const out = extractPalette(decoded);
  assertEq(out.hexes, s.expected.hexes, `${s.name} hexes/order`);
  assertEq(out.counts, s.expected.counts, `${s.name} sampled bucket counts`);
  assertEq(out.visited, s.expected.visited, `${s.name} visited (every 4th pixel)`);
  assertEq(out.counted, s.expected.counted, `${s.name} counted`);
  assertEq(out.skippedAlpha, s.expected.skippedAlpha, `${s.name} skipped alpha`);
  assertEq(out.bucketsTotal, s.expected.bucketsTotal, `${s.name} bucket total`);
  assertEq(out.meta, s.expected.meta, `${s.name} meta`);
  assertEq(out.rows, s.expected.rows, `${s.name} rows (no header)`);
  assertEq(out.text, s.expected.text, `${s.name} CSS text`);
  // Lowercase hex check: no uppercase A-F anywhere in the emitted hexes.
  for (const h of out.hexes) {
    if (h !== h.toLowerCase()) throw new Error(`Hex not lowercase in ${s.name}: ${h}`);
  }
  writeFileSync(join(outDir, s.file), png);
  return {
    name: s.name,
    file: s.file,
    type: 'image/png',
    width: s.width,
    height: s.height,
    size: png.length,
    description: s.description,
    visited: out.visited,
    counted: out.counted,
    skippedAlpha: out.skippedAlpha,
    bucketsTotal: out.bucketsTotal,
    counts: out.counts,
    meta: out.meta,
    hexes: out.hexes,
    rows: out.rows,
    text: out.text,
  };
});

assertEq(HEADER, ['Color', 'HEX', 'RGB'], 'header');
// Blocks: order is by sampled count descending (600 > 300 > 100), so the
// top band leads even though all three colours are met in scan order too.
assertEq(cases[0].hexes, ['#cc2018', '#18a048', '#2040c0'], 'blocks order by count');
// Single colour: exactly one bucket, one lowercase hex, meta keeps the
// (unpluralised) "1 colors" wording from the template.
assertEq(cases[1].meta, 'Dominant palette (1 colors).', 'single meta wording');
// All-transparent: no buckets, header-only table, empty CSS text.
assertEq(cases[3].rows, [], 'transparent rows empty');
assertEq(cases[3].text, '', 'transparent text empty');

const payload = {
  tool: 'image-palette',
  route: '/image-tools/image-palette/',
  source: 'src/tools/suite/images-extras.ts:347-380 (slug === image-palette), registry src/tools/suite/registry.ts:3844',
  header: HEADER,
  cases,
};
writeFileSync(join(outDir, 'cases.json'), JSON.stringify(payload, null, 2) + '\n');
console.log(JSON.stringify(payload, null, 2));
