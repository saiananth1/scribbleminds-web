// Probe for vcard-qr: replicates, verbatim except TypeScript types stripped,
// 1) the vcard-qr branch in src/tools/suite/calc-extras.ts:149-161,189-200
//    (qrOutput + slug branch), and
// 2) the QR encoder/renderer in src/tools/suite/qr-code.ts (whole file).
// Writes the exact downloads the browser tool would produce to
// tests/fixtures/examples/vcard-qr/ and asserts the payload strings.
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

// ---- from src/tools/suite/qr-code.ts (types stripped, logic identical) ----
const CAPACITY_M = [14, 26, 42, 62, 84, 106, 122, 152, 180];
const TOTAL_CODEWORDS = [26, 44, 70, 100, 134, 172, 196, 242, 292];
const ECC_PER_BLOCK_M = [10, 16, 26, 18, 24, 16, 18, 22, 22];
const BLOCKS_M = [
  [1, 16, 0, 0],
  [1, 28, 0, 0],
  [1, 44, 0, 0],
  [2, 32, 0, 0],
  [2, 43, 0, 0],
  [4, 27, 0, 0],
  [4, 31, 0, 0],
  [2, 38, 2, 39],
  [3, 36, 2, 37],
];
const ALIGNMENT_CENTERS = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46],
];
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
}
function gfMul(a, b) {
  return a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
}
function rsDivisor(degree) {
  const result = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < result.length; j += 1) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}
function rsRemainder(data, divisor) {
  const result = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let i = 0; i < divisor.length; i += 1) {
      result[i] ^= gfMul(divisor[i], factor);
    }
  }
  return result;
}
function encodeQr(text) {
  const bytes = new TextEncoder().encode(text);
  const versionIdx = CAPACITY_M.findIndex((cap) => bytes.length <= cap);
  if (versionIdx < 0) throw new Error(`Text is too long for a local QR code (max ${CAPACITY_M[8]} bytes at ECC medium). Shorten it or split it across codes.`);
  const version = versionIdx + 1;
  const size = version * 4 + 17;
  const [g1Blocks, g1Len, g2Blocks, g2Len] = BLOCKS_M[versionIdx];
  const dataCapacity = g1Blocks * g1Len + g2Blocks * g2Len;
  const bits = [];
  const appendBits = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  appendBits(0b0100, 4);
  appendBits(bytes.length, 8);
  for (const b of bytes) appendBits(b, 8);
  const capacityBits = dataCapacity * 8;
  appendBits(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const dataCodewords = new Uint8Array(dataCapacity);
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i]) dataCodewords[i >>> 3] |= 0x80 >>> (i & 7);
  }
  for (let i = bits.length >>> 3, pad = 0xec; i < dataCapacity; i += 1, pad ^= 0xec ^ 0x11) {
    dataCodewords[i] = pad;
  }
  const eccLen = ECC_PER_BLOCK_M[versionIdx];
  const divisor = rsDivisor(eccLen);
  const blocks = [];
  const eccBlocks = [];
  {
    let offset = 0;
    const takeBlocks = (count, len) => {
      for (let i = 0; i < count; i += 1) {
        const block = dataCodewords.subarray(offset, offset + len);
        offset += len;
        blocks.push(block);
        eccBlocks.push(rsRemainder(block, divisor));
      }
    };
    takeBlocks(g1Blocks, g1Len);
    takeBlocks(g2Blocks, g2Len);
  }
  const finalBits = [];
  const appendByteBits = (arr, index) => {
    const byte = arr[index];
    for (let i = 7; i >= 0; i -= 1) finalBits.push((byte >>> i) & 1);
  };
  const maxDataLen = Math.max(g1Len, g2Len);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of blocks) if (i < block.length) appendByteBits(block, i);
  }
  for (let i = 0; i < eccLen; i += 1) {
    for (const ecc of eccBlocks) appendByteBits(ecc, i);
  }
  void TOTAL_CODEWORDS;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFunction = (x, y, dark) => {
    if (x >= 0 && x < size && y >= 0 && y < size) {
      modules[y][x] = dark;
      isFunction[y][x] = true;
    }
  };
  const drawFinder = (x0, y0) => {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const dark = (dx >= 0 && dx <= 6 && (dy === 0 || dy === 6))
          || (dy >= 0 && dy <= 6 && (dx === 0 || dx === 6))
          || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
        setFunction(x0 + dx, y0 + dy, dark);
      }
    }
  };
  for (let i = 0; i < size; i += 1) {
    setFunction(6, i, i % 2 === 0);
    setFunction(i, 6, i % 2 === 0);
  }
  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);
  const centers = ALIGNMENT_CENTERS[versionIdx];
  for (const cy of centers) {
    for (const cx of centers) {
      const overlapsFinder = (cx <= 8 && cy <= 8) || (cx >= size - 9 && cy <= 8) || (cx <= 8 && cy >= size - 9);
      if (overlapsFinder) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }
  for (let i = 0; i <= 8; i += 1) {
    setFunction(8, i, false);
    setFunction(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    setFunction(size - 1 - i, 8, false);
    setFunction(8, size - 1 - i, false);
  }
  setFunction(8, size - 8, true);
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const versionBits = (version << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const dark = ((versionBits >>> i) & 1) === 1;
      setFunction(size - 11 + (i % 3), (i / 3) | 0, dark);
      setFunction((i / 3) | 0, size - 11 + (i % 3), dark);
    }
  }
  let bitIndex = 0;
  const nextBit = () => {
    const bit = bitIndex < finalBits.length ? finalBits[bitIndex] === 1 : false;
    bitIndex += 1;
    return bit;
  };
  let upward = true;
  for (let colPair = size - 1; colPair > 0; colPair -= 2) {
    if (colPair === 6) colPair = 5;
    for (let v = 0; v < size; v += 1) {
      const row = upward ? size - 1 - v : v;
      for (let d = 0; d < 2; d += 1) {
        const col = colPair - d;
        if (!isFunction[row][col]) {
          let dark = nextBit();
          if ((row + col) % 2 === 0) dark = !dark;
          modules[row][col] = dark;
        }
      }
    }
    upward = !upward;
  }
  {
    let data = 0b00000;
    let rem = data;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const formatBits = ((data << 10) | rem) ^ 0x5412;
    const bitAt = (i) => ((formatBits >>> i) & 1) === 1;
    const pos1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    pos1.forEach(([x, y], idx) => { modules[y][x] = bitAt(idx); });
    for (let i = 0; i < 8; i += 1) modules[8][size - 1 - i] = bitAt(i);
    for (let i = 8; i < 15; i += 1) modules[size - 15 + i][8] = bitAt(i);
    modules[size - 8][8] = true;
  }
  return { size, version, modules };
}
function qrToSvg(modules, size, scale = 8, foreground = '#051c2c', background = '#ffffff') {
  const quiet = 4;
  const dim = (size + quiet * 2) * scale;
  let rects = '';
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (modules[y][x]) rects += `<rect x="${(x + quiet) * scale}" y="${(y + quiet) * scale}" width="${scale}" height="${scale}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}"><rect width="${dim}" height="${dim}" fill="${background}"/><g fill="${foreground}">${rects}</g></svg>`;
}

// ---- from src/tools/suite/calc-extras.ts qrOutput + vcard-qr branch ----
function qrOutput(payload, filename, label) {
  const qr = encodeQr(payload);
  const svg = qrToSvg(qr.modules, qr.size);
  return {
    meta: `${label} QR (${qr.size}×${qr.size}, version ${qr.version}). Payload: ${payload.slice(0, 120)}${payload.length > 120 ? '…' : ''}`,
    text: svg,
    format: 'code',
    downloads: [
      { filename: `${filename}.svg`, content: svg },
      { filename: `${filename}.txt`, content: payload },
    ],
    qr,
  };
}
function vcard(values) {
  const name = String(values.name || '').trim() || 'Contact';
  const phone = String(values.phone || '').trim();
  const email = String(values.email || '').trim();
  const org = String(values.org || '').trim();
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`];
  if (org) lines.push(`ORG:${org}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
  if (email) lines.push(`EMAIL:${email}`);
  lines.push('END:VCARD');
  return qrOutput(lines.join('\n'), 'contact-qr', `vCard for ${name}`);
}

// ---- cases ----
const cases = [
  {
    id: 'ada-full',
    values: { name: 'Ada Lovelace', phone: '+1-555-0100', email: 'ada@example.com', org: 'Scribbleminds' },
    payload: 'BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nORG:Scribbleminds\nTEL;TYPE=CELL:+1-555-0100\nEMAIL:ada@example.com\nEND:VCARD',
  },
  {
    id: 'minimal-empty',
    values: { name: '', phone: '', email: '', org: '' },
    payload: 'BEGIN:VCARD\nVERSION:3.0\nFN:Contact\nEND:VCARD',
  },
  {
    id: 'name-only',
    values: { name: 'Elena Rossi', phone: '', email: '', org: '' },
    payload: 'BEGIN:VCARD\nVERSION:3.0\nFN:Elena Rossi\nEND:VCARD',
  },
  {
    id: 'special-chars',
    values: { name: 'Doe, Jane; Ops', phone: '+1-555-0100', email: '', org: 'Foo, Inc.; Ltd \\ Co' },
    payload: 'BEGIN:VCARD\nVERSION:3.0\nFN:Doe, Jane; Ops\nORG:Foo, Inc.; Ltd \\ Co\nTEL;TYPE=CELL:+1-555-0100\nEND:VCARD',
  },
];

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/vcard-qr/', import.meta.url));
await mkdir(fixtureDir, { recursive: true });

for (const c of cases) {
  const out = vcard(c.values);
  const txt = out.downloads[1].content;
  const svg = out.downloads[0].content;
  assert.equal(txt, c.payload, `${c.id} payload`);
  assert.ok(!txt.includes('\r'), `${c.id} LF only, no CR`);
  assert.ok(!txt.includes('\\,'), `${c.id} no comma escaping`);
  assert.ok(!txt.includes('\\;'), `${c.id} no semicolon escaping`);
  assert.equal(out.downloads[0].filename, 'contact-qr.svg');
  assert.equal(out.downloads[1].filename, 'contact-qr.txt');
  const bytes = new TextEncoder().encode(txt).length;
  const rects = (svg.match(/<rect x=/g) || []).length;
  const [, w, h] = svg.match(/<svg[^>]*width="(\d+)" height="(\d+)"/);
  console.log(JSON.stringify({
    id: c.id,
    payload: txt,
    payloadBytes: bytes,
    payloadChars: txt.length,
    meta: out.meta,
    version: out.qr.version,
    size: out.qr.size,
    svgDim: `${w}x${h}`,
    darkRects: rects,
    svgBytes: Buffer.byteLength(svg),
  }));
  await writeFile(path.join(fixtureDir, `${c.id}.txt`), txt, 'utf8');
  await writeFile(path.join(fixtureDir, `${c.id}.svg`), svg, 'utf8');
}

// Too-long refusal, verbatim from encodeQr.
try {
  vcard({ name: 'A'.repeat(200), phone: '', email: '', org: '' });
  assert.fail('expected too-long throw');
} catch (e) {
  console.log(JSON.stringify({ id: 'too-long', error: e.message }));
  assert.equal(e.message, 'Text is too long for a local QR code (max 180 bytes at ECC medium). Shorten it or split it across codes.');
}

// Trim behaviour: surrounding whitespace removed, inner spaces kept.
{
  const out = vcard({ name: '  Ada  Lovelace  ', phone: '  +1-555-0100 ', email: ' ada@example.com', org: ' Scribbleminds ' });
  assert.equal(out.downloads[1].content, cases[0].payload.replace('FN:Ada Lovelace', 'FN:Ada  Lovelace'));
  console.log(JSON.stringify({ id: 'trim', payload: out.downloads[1].content }));
}

// Boundary: exactly 180 UTF-8 bytes fits version 9; 181 refuses.
{
  const base = 'BEGIN:VCARD\nVERSION:3.0\nFN:\nEND:VCARD';
  const padLen = 180 - base.length;
  const ok = vcard({ name: 'A'.repeat(padLen), phone: '', email: '', org: '' });
  assert.equal(new TextEncoder().encode(ok.downloads[1].content).length, 180);
  assert.equal(ok.qr.version, 9);
  assert.equal(ok.qr.size, 53);
  console.log(JSON.stringify({ id: 'boundary-180', version: ok.qr.version, size: ok.qr.size, dim: (ok.qr.size + 8) * 8 }));
}
console.log('probe OK');
