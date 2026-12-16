// Probe for the image-to-base64 landing guide.
// Replicates src/tools/suite/images-workbench-suite.ts:254-265 exactly:
//   buf = Uint8Array(await file.arrayBuffer())
//   bin built in 32768-byte String.fromCharCode chunks
//   mime = file.type || 'image/png'
//   dataUri = `data:${mime};base64,${btoa(bin)}`
//   meta = `${file.name} → ${dataUri.length.toLocaleString()} chars`
//   text = `${dataUri}\n\n<!-- HTML -->\n<img src="${dataUri}" alt="${file.name}" />`
// Node's global btoa() over a Latin-1 byte string and Buffer's base64 both emit
// the RFC 4648 standard alphabet (A-Za-z0-9+/) with '=' padding, so the Node
// replication is byte-identical to the browser encoding; we assert the two
// agree on every case below. (toLocaleString grouping pinned to 'en-US' here
// for determinism; the fixture meta is 3 digits so no grouping occurs anyway.)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const outDir = `${root}tests/fixtures/examples/image-to-base64`;
mkdirSync(outDir, { recursive: true });

// --- CRC32 (PNG chunk CRC) and Adler32 (zlib trailer), hand-rolled ---
const crcTable = [];
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable.push(c >>> 0);
}
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function adler32(buf) {
  let a = 1;
  let b = 0;
  for (const x of buf) {
    a = (a + x) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

// --- Hand-rolled 1x1 opaque red PNG ---
// Scanline: filter byte 0 + RGBA(255,0,0,255). zlib stream built by hand:
// header 0x78 0x01, one stored (uncompressed) final block, Adler32 trailer.
const scanline = Buffer.from([0x00, 0xff, 0x00, 0x00, 0xff]);
const zlibStored = Buffer.concat([
  Buffer.from([0x78, 0x01, 0x01]), // zlib header + stored, final block
  Buffer.from([scanline.length & 0xff, scanline.length >> 8]), // LEN little-endian
  Buffer.from([~scanline.length & 0xff, (~scanline.length >> 8) & 0xff]), // NLEN
  scanline,
  (() => {
    const t = Buffer.alloc(4);
    t.writeUInt32BE(adler32(scanline), 0);
    return t;
  })(),
]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(1, 0); // width
ihdr.writeUInt32BE(1, 4); // height
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // colour type RGBA
// bytes 10-12: compression 0, filter 0, interlace 0
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlibStored),
  chunk('IEND', Buffer.alloc(0)),
]);
// Sanity: signature and trailing IEND CRC (AE 42 60 82) are the canonical ones.
if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('bad PNG signature');
if (png.subarray(-4).toString('hex') !== 'ae426082') throw new Error('bad IEND crc');
writeFileSync(`${outDir}/dot.png`, png);

// --- Replication of the browser branch ---
function encode(bytes, fileType, fileName) {
  const buf = Uint8Array.from(bytes);
  let bin = '';
  for (let i = 0; i < buf.length; i += 32768) {
    bin += String.fromCharCode(...buf.subarray(i, i + 32768));
  }
  const mime = fileType || 'image/png';
  const payloadViaBtoa = btoa(bin);
  const payloadViaBuffer = Buffer.from(buf).toString('base64');
  if (payloadViaBtoa !== payloadViaBuffer) throw new Error(`btoa/Buffer mismatch for ${fileName}`);
  const dataUri = `data:${mime};base64,${payloadViaBtoa}`;
  const imgSnippet = `<img src="${dataUri}" alt="${fileName}" />`;
  return {
    mimeUsed: mime,
    payload: payloadViaBtoa,
    dataUri,
    imgSnippet,
    text: `${dataUri}\n\n<!-- HTML -->\n${imgSnippet}`,
    meta: `${fileName} → ${dataUri.length.toLocaleString('en-US')} chars`,
  };
}

const tiny = (label, text, fileType, fileName, note) => {
  const bytes = Buffer.from(text, 'latin1');
  const out = encode(bytes, fileType, fileName);
  return {
    name: label,
    note,
    filename: fileName,
    fileType,
    bytesHex: bytes.toString('hex'),
    byteCount: bytes.length,
    ...out,
  };
};

const cases = [
  tiny("'>' x3 -> payload contains '+'", '>>>', 'image/png', 'plus.png', '0x3e3e3e'),
  tiny("'?' x3 -> payload contains '/'", '???', 'image/png', 'slash.png', '0x3f3f3f'),
  tiny("'A' x1 -> '==' padding", 'A', 'image/png', 'one.png', 'single byte, remainder 1'),
  tiny("'AB' x2 -> '=' padding, jpeg mime from file.type", 'AB', 'image/jpeg', 'two.jpg', 'two bytes, remainder 2'),
  tiny("'ABC' x3 -> no padding, svg mime", 'ABC', 'image/svg+xml', 'three.svg', 'three bytes, remainder 0'),
  tiny('mime fallback: empty File.type falls back to image/png', 'ABC', '', 'no-type.png', 'file.type is empty string'),
  {
    name: 'empty file, image/png',
    note: 'zero bytes encode to an empty payload; no error is thrown by this branch',
    filename: 'empty.png',
    fileType: 'image/png',
    bytesHex: '',
    byteCount: 0,
    ...encode(Buffer.alloc(0), 'image/png', 'empty.png'),
  },
  {
    name: 'empty file, empty File.type -> image/png fallback',
    note: 'zero bytes plus fallback mime',
    filename: 'empty-no-type.png',
    fileType: '',
    bytesHex: '',
    byteCount: 0,
    ...encode(Buffer.alloc(0), '', 'empty-no-type.png'),
  },
  tiny('filename with spaces interpolated verbatim into alt', 'ABC', 'image/png', 'my dot.png', 'spaces survive inside the quoted alt attribute'),
  tiny('filename with double quotes interpolated verbatim (breaks alt attribute)', 'ABC', 'image/png', 'my "dot".png', 'no escaping in the processor: alt="my "dot".png"'),
];

// Overhead arithmetic: payload chars = 4 * ceil(n/3); data URI adds the
// `data:<mime>;base64,` prefix (22 chars for image/png).
const overheadChecks = [0, 1, 2, 3, 4, png.length, 1024, 3000, 100000].map((n) => {
  const payloadChars = 4 * Math.ceil(n / 3);
  const actual = Buffer.alloc(n, 0x61).toString('base64').length;
  if (n > 0 && actual !== payloadChars) throw new Error(`payload formula mismatch n=${n}`);
  if (n === 0 && actual !== 0) throw new Error('empty payload mismatch');
  const prefixChars = 'data:image/png;base64,'.length;
  return {
    fileBytes: n,
    payloadChars,
    prefixChars,
    dataUriChars: prefixChars + payloadChars,
    overheadVsFilePct: n === 0 ? null : Math.round(((payloadChars - n) / n) * 10000) / 100,
  };
});

const fixtureRun = encode(png, 'image/png', 'dot.png');

const casesJson = {
  processor:
    'src/tools/suite/images-workbench-suite.ts:254-265 (slug image-to-base64): raw file.arrayBuffer() bytes, 32768-byte String.fromCharCode chunks, btoa(), mime = file.type || image/png, no canvas/decode on this branch. No-file guard at line 252.',
  equivalence:
    'Node btoa() over the chunk-built Latin-1 binary string and Buffer.toString(base64) both produce the RFC 4648 standard alphabet with = padding; asserted equal on every case.',
  fixture: {
    name: 'worked example: 1x1 opaque red PNG',
    file: 'dot.png',
    type: 'image/png',
    width: 1,
    height: 1,
    byteCount: png.length,
    bytesHex: png.toString('hex'),
    ...fixtureRun,
    payloadChars: fixtureRun.payload.length,
    dataUriChars: fixtureRun.dataUri.length,
    textChars: fixtureRun.text.length,
  },
  cases,
  overhead: {
    formula: 'payloadChars = 4 * ceil(fileBytes / 3); dataUriChars = "data:image/png;base64,".length (22) + payloadChars. Each base64 char is one ASCII byte.',
    prefixChars: 22,
    checks: overheadChecks,
  },
};
writeFileSync(`${outDir}/cases.json`, `${JSON.stringify(casesJson, null, 2)}\n`);

console.log(`fixture dot.png: ${png.length} bytes`);
console.log(`bytesHex=${png.toString('hex')}`);
console.log(`payload (${fixtureRun.payload.length} chars): ${fixtureRun.payload}`);
console.log(`dataUri (${fixtureRun.dataUri.length} chars): ${fixtureRun.dataUri}`);
console.log(`meta: ${fixtureRun.meta}`);
console.log(`text (${fixtureRun.text.length} chars):`);
console.log(fixtureRun.text);
console.log('--- tiny cases ---');
for (const c of cases) console.log(`${c.name} :: ${c.dataUri} :: ${c.meta}`);
console.log('--- overhead checks ---');
for (const o of overheadChecks) console.log(JSON.stringify(o));
console.log(`wrote ${dirname(`${outDir}/cases.json`)}/cases.json and dot.png`);
