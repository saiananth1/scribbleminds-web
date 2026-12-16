// Probe for image-dimensions: hand-rolled PNGs + the tool's real row math.
// Source of truth copied below is src/tools/suite/images-extras.ts:568-580.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const probeDir = dirname(fileURLToPath(import.meta.url));
const root = join(probeDir, '..', '..');
const outDir = join(root, 'tests', 'fixtures', 'examples', 'image-dimensions');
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
function makePng(width, height, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type 2 = RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function readDims(png) {
  // IHDR width/height are big-endian uint32 at bytes 16..24.
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

// --- Real tool math, verbatim from images-extras.ts:574-576 ---
function toolRow(name, width, height) {
  const gcd = (a, b2) => (b2 ? gcd(b2, a % b2) : a);
  const g = gcd(width, height);
  return [name, `${width} px`, `${height} px`, `${((width * height) / 1_000_000).toFixed(2)} MP`, `${width / g}:${height / g}`];
}
const HEADER = ['File', 'Width', 'Height', 'Megapixels', 'Aspect ratio']; // images-extras.ts:572

const specs = [
  { file: 'photo-800x600.png', width: 800, height: 600, color: [224, 122, 32] },
  { file: 'hd-1920x1080.png', width: 1920, height: 1080, color: [32, 96, 224] },
  { file: 'tiny-1x1.png', width: 1, height: 1, color: [17, 17, 17] },
  { file: 'portrait-333x777.png', width: 333, height: 777, color: [32, 160, 96] },
];

const cases = specs.map((s) => {
  const png = makePng(s.width, s.height, s.color);
  const dims = readDims(png);
  if (dims.width !== s.width || dims.height !== s.height) throw new Error(`IHDR mismatch for ${s.file}: ${JSON.stringify(dims)}`);
  const row = toolRow(s.file, dims.width, dims.height);
  writeFileSync(join(outDir, s.file), png);
  return {
    name: s.file,
    file: s.file,
    type: 'image/png',
    width: dims.width,
    height: dims.height,
    size: png.length,
    row,
    megapixels: row[3],
    aspect: row[4],
  };
});

// Assertions against independently computed expectations.
function assertEq(actual, expected, label) {
  const a = JSON.stringify(actual); const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Assertion failed (${label}): expected ${e}, got ${a}`);
}
assertEq(HEADER, ['File', 'Width', 'Height', 'Megapixels', 'Aspect ratio'], 'header');
assertEq(cases[0].row, ['photo-800x600.png', '800 px', '600 px', '0.48 MP', '4:3'], '800x600 gcd 200 -> 4:3, 0.48 MP');
assertEq(cases[1].row, ['hd-1920x1080.png', '1920 px', '1080 px', '2.07 MP', '16:9'], '1920x1080 gcd 120 -> 16:9, 2.07 MP');
assertEq(cases[2].row, ['tiny-1x1.png', '1 px', '1 px', '0.00 MP', '1:1'], '1x1 -> 1:1, 0.00 MP (toFixed(2) rounds 0.000001 down)');
assertEq(cases[3].row, ['portrait-333x777.png', '333 px', '777 px', '0.26 MP', '3:7'], '333x777 gcd 111 -> 3:7, 0.26 MP');
// The tool emits no orientation label: every row has exactly the 5 columns above.
for (const c of cases) assertEq(c.row.length, 5, `row column count ${c.file}`);

const payload = {
  tool: 'image-dimensions',
  route: '/image-tools/image-dimensions/',
  header: HEADER,
  metaMulti: `${cases.length} image(s) measured.`,
  metaSingle: '1 image(s) measured.',
  cases,
};
writeFileSync(join(outDir, 'cases.json'), JSON.stringify(payload, null, 2) + '\n');
console.log(JSON.stringify(payload, null, 2));
