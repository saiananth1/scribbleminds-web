// Probe for image-to-ico (src/tools/suite/images-extras.ts slug 'image-to-ico').
//
// What is replicated verbatim from code:
//   - buildIco (images-extras.ts:129-154): 6-byte header (reserved 0, type 1,
//     count LE u16), one 16-byte entry per image (width/height byte 0 when
//     size >= 256, colorCount 0, reserved 0, planes 1, bitCount 32,
//     bytesInRes + cumulative offset LE u32), PNG payloads in entry order.
//   - The size list [16, 32, 48, 256] (line 495), the contain-and-centre scale
//     Math.min(size / bitmap.width, size / bitmap.height) with centred
//     drawImage (lines 499-500), canvas.toBlob('image/png') payloads (501),
//     stemOf filename rule (line 301) and the meta line (line 506).
//
// What is NOT replicated: the browser canvas rasteriser / PNG encoder. Node has
// no canvas, so each entry payload here is a hand-rolled PNG of the drawn
// region on a transparent square, made with node:zlib + a CRC32 table. The
// probe-produced ICO bytes therefore differ from a browser download in payload
// length and pixel encoding, but every structural field the landing quotes —
// magic, count, width/height bytes, colour count, planes, bit count, first
// offset (70 = 6 + 4*16), contiguous offsets, PNG signature at each offset and
// the embedded PNG's own IHDR dimensions — is fixed by buildIco above and is
// what the parse below checks. Live Playwright asserts recompute offsets from
// the downloaded header instead of pinning probe byte counts.
//
// Fixtures are deliberately solid colours (one half-transparent): solid fields
// survive any engine's resampling filter exactly away from edges, so the live
// replay can assert centre-pixel colour/alpha without pinning a kernel.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'image-to-ico');
mkdirSync(fixturesDir, { recursive: true });

// ---------- hand-rolled PNG (colour type 6, bit depth 8, filter 0 rows) ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBytes.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 8 + data.length);
  return out;
}

function encodePng(width, height, rgba) {
  if (rgba.length !== width * height * 4) throw new Error('rgba length mismatch');
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + width * 4)] = 0; // filter: none
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function solidRgba(width, height, [r, g, b, a]) {
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    buf[i * 4] = r; buf[i * 4 + 1] = g; buf[i * 4 + 2] = b; buf[i * 4 + 3] = a;
  }
  return buf;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// ---------- buildIco: verbatim port of images-extras.ts:129-154 (types stripped) ----------
function buildIco(entries) {
  const header = new Uint8Array(6 + entries.length * 16);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, entries.length, true);
  let offset = header.length;
  const parts = [header];
  entries.forEach((entry, i) => {
    const base = 6 + i * 16;
    header[base] = entry.size >= 256 ? 0 : entry.size;
    header[base + 1] = entry.size >= 256 ? 0 : entry.size;
    header[base + 2] = 0;
    header[base + 3] = 0;
    view.setUint16(base + 4, 1, true);
    view.setUint16(base + 6, 32, true);
    view.setUint32(base + 8, entry.png.length, true);
    view.setUint32(base + 12, offset, true);
    parts.push(entry.png);
    offset += entry.png.length;
  });
  const out = new Uint8Array(offset);
  let cursor = 0;
  for (const part of parts) { out.set(part, cursor); cursor += part.length; }
  return out;
}

// ---------- processor loop math: images-extras.ts:495-503 ----------
const SIZES = [16, 32, 48, 256];

function drawPlan(sourceWidth, sourceHeight, size) {
  const scale = Math.min(size / sourceWidth, size / sourceHeight);
  const drawnWidth = sourceWidth * scale;
  const drawnHeight = sourceHeight * scale;
  return {
    size,
    direction: scale > 1 ? 'upscale' : scale < 1 ? 'downscale' : 'same-size',
    scale,
    drawnWidth: Math.round(drawnWidth * 1000) / 1000,
    drawnHeight: Math.round(drawnHeight * 1000) / 1000,
    dx: Math.round(((size - drawnWidth) / 2) * 1000) / 1000,
    dy: Math.round(((size - drawnHeight) / 2) * 1000) / 1000,
  };
}

// Surrogate entry payload: transparent size x size square with the drawn
// (contain, centred) solid rectangle filled in. Stands in for the canvas PNG.
function surrogatePng(sourceWidth, sourceHeight, size, rgba) {
  const plan = drawPlan(sourceWidth, sourceHeight, size);
  const canvas = Buffer.alloc(size * size * 4); // transparent black
  const x0 = Math.round(plan.dx);
  const y0 = Math.round(plan.dy);
  const x1 = Math.round(plan.dx + plan.drawnWidth);
  const y1 = Math.round(plan.dy + plan.drawnHeight);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const o = (y * size + x) * 4;
      canvas[o] = rgba[0]; canvas[o + 1] = rgba[1]; canvas[o + 2] = rgba[2]; canvas[o + 3] = rgba[3];
    }
  }
  return encodePng(size, size, canvas);
}

function parseIco(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const reserved = view.getUint16(0, true);
  const type = view.getUint16(2, true);
  const count = view.getUint16(4, true);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    const base = 6 + i * 16;
    const widthByte = bytes[base];
    const heightByte = bytes[base + 1];
    const bytesInRes = view.getUint32(base + 8, true);
    const offset = view.getUint32(base + 12, true);
    const payload = bytes.subarray(offset, offset + bytesInRes);
    const isPng = PNG_SIGNATURE.every((b, j) => payload[j] === b);
    const ihdrWidth = isPng ? view.getUint32(offset + 16, false) : null;
    const ihdrHeight = isPng ? view.getUint32(offset + 20, false) : null;
    entries.push({
      index: i,
      widthByte,
      heightByte,
      declaredSize: widthByte === 0 ? 256 : widthByte,
      colorCount: bytes[base + 2],
      reservedByte: bytes[base + 3],
      planes: view.getUint16(base + 4, true),
      bitCount: view.getUint16(base + 6, true),
      bytesInRes,
      probeOffset: offset,
      isPngPayload: isPng,
      payloadIhdrWidth: ihdrWidth,
      payloadIhdrHeight: ihdrHeight,
    });
  }
  return { magic: [...bytes.subarray(0, 4)], reserved, type, count, entries, totalBytes: bytes.length };
}

const FIXTURES = [
  { file: 'probe-64.png', width: 64, height: 64, rgba: [34, 81, 255, 255], note: 'opaque solid blue; 16/32/48 downscale, 256 upscales x4' },
  { file: 'small-16.png', width: 16, height: 16, rgba: [255, 90, 40, 128], note: 'half-transparent solid orange; smallest listed size, every larger entry is an upscale' },
  { file: 'big-300.png', width: 300, height: 300, rgba: [20, 160, 90, 255], note: 'opaque solid green; larger than the largest entry, all four entries downscale' },
  { file: 'wide-120x60.png', width: 120, height: 60, rgba: [140, 60, 200, 255], note: 'opaque solid purple, 2:1; contain fit centres it with transparent bands top and bottom' },
];

const stemOf = (name) => name.replace(/\.[^.]+$/, '') || 'image'; // images-extras.ts:301

const cases = [];
for (const fixture of FIXTURES) {
  const png = encodePng(fixture.width, fixture.height, solidRgba(fixture.width, fixture.height, fixture.rgba));
  writeFileSync(join(fixturesDir, fixture.file), png);

  const plans = SIZES.map((size) => drawPlan(fixture.width, fixture.height, size));
  const entries = SIZES.map((size) => ({
    size,
    png: surrogatePng(fixture.width, fixture.height, size, fixture.rgba),
  }));
  const ico = buildIco(entries);
  const parsed = parseIco(ico);

  // Structural assertions (code-fixed, encoder-independent).
  const assert = (cond, msg) => { if (!cond) throw new Error(`${fixture.file}: ${msg}`); };
  assert(parsed.reserved === 0 && parsed.type === 1 && parsed.count === 4, 'header reserved/type/count');
  assert(parsed.magic.join(',') === '0,0,1,0', 'magic 00 00 01 00');
  parsed.entries.forEach((entry, i) => {
    assert(entry.declaredSize === SIZES[i], `entry ${i} declared size`);
    assert(entry.widthByte === entry.heightByte, `entry ${i} square bytes`);
    assert(entry.colorCount === 0 && entry.reservedByte === 0, `entry ${i} colour/reserved bytes`);
    assert(entry.planes === 1 && entry.bitCount === 32, `entry ${i} planes/bitCount`);
    assert(entry.isPngPayload, `entry ${i} PNG signature at offset`);
    assert(entry.payloadIhdrWidth === SIZES[i] && entry.payloadIhdrHeight === SIZES[i], `entry ${i} IHDR dims`);
    const expectedOffset = i === 0 ? 70 : parsed.entries[i - 1].probeOffset + parsed.entries[i - 1].bytesInRes;
    assert(entry.probeOffset === expectedOffset, `entry ${i} contiguous offset`);
  });
  const last = parsed.entries[parsed.entries.length - 1];
  assert(last.probeOffset + last.bytesInRes === parsed.totalBytes, 'last entry ends at EOF');

  cases.push({
    input: fixture.file,
    width: fixture.width,
    height: fixture.height,
    solidRgba: fixture.rgba,
    note: fixture.note,
    fixtureBytes: png.length,
    outputFilename: `${stemOf(fixture.file)}.ico`,
    meta: `Built multi-size .ico (16, 32, 48, 256) from ${fixture.file}.`,
    drawPlan: plans,
    probeIcoBytes: ico.length,
    probeHeaderBytes: parsed.magic,
    probeEntries: parsed.entries.map(({ index, widthByte, heightByte, declaredSize, colorCount, reservedByte, planes, bitCount, bytesInRes, probeOffset, isPngPayload, payloadIhdrWidth, payloadIhdrHeight }) => ({
      index, entrySize: SIZES[index], widthByte, heightByte, declaredSize, colorCount, reservedByte, planes, bitCount,
      probeBytesInRes: bytesInRes, probeOffset, isPngPayload, payloadIhdrWidth, payloadIhdrHeight,
    })),
  });

  console.log(`\n${fixture.file} (${fixture.width}x${fixture.height} rgba ${fixture.rgba.join(',')}) -> ${stemOf(fixture.file)}.ico (${ico.length} B in probe)`);
  console.log(`  header: reserved=${parsed.reserved} type=${parsed.type} count=${parsed.count} magic=[${parsed.magic.join(', ')}]`);
  for (const e of parsed.entries) {
    console.log(`  entry ${e.index}: wByte=${e.widthByte} hByte=${e.heightByte} (declared ${e.declaredSize}) colour=${e.colorCount} reserved=${e.reservedByte} planes=${e.planes} bitCount=${e.bitCount} bytesInRes=${e.bytesInRes} offset=${e.probeOffset} png=${e.isPngPayload} ihdr=${e.payloadIhdrWidth}x${e.payloadIhdrHeight}`);
  }
  for (const p of plans) {
    console.log(`  draw ${p.size}: ${p.direction} scale=${p.scale} drawn=${p.drawnWidth}x${p.drawnHeight} at dx=${p.dx} dy=${p.dy}`);
  }
}

const filenameCases = ['probe-64.png', 'archive.tar.png', 'holiday.jpg', 'photo', '.png', 'my.photo.JPEG']
  .map((input) => ({ input, output: `${stemOf(input)}.ico` }));

const record = {
  slug: 'image-to-ico',
  generatedBy: '.scratch/image-to-ico-probe/probe.mjs',
  workflow: {
    type: 'workbench (makeJellyTool) — NOT conversionDefinition/BrowserWorkflow',
    registry: 'src/tools/suite/registry.ts:3870 (single file field, accept .png/.jpg/.jpeg/.webp/.gif/.avif/.bmp/.svg/.tiff/.heic/.ico/.tga, no size fields, liveRun false)',
    processor: 'src/tools/suite/images-extras.ts:491-510 (slug image-to-ico)',
    runSelector: '[data-wb-run]',
    runLabel: 'Image to ICO (registry action)',
    metaSelector: '[data-wb-meta]',
    downloadLink: 'Download <stem>.ico',
    fields: { file: 'input[type=file], NOT multiple (registry.ts:3870); processor reads files[0] (images-extras.ts:300)' },
  },
  sourceRefs: {
    sizes: 'images-extras.ts:495 const sizes = [16, 32, 48, 256] — always all four, no picker, no filtering by source size',
    containFit: 'images-extras.ts:499-500 scale = Math.min(size / bitmap.width, size / bitmap.height); drawImage centred at ((size - w*scale)/2, (size - h*scale)/2) — non-square sources are letterboxed onto a transparent square canvas, never stretched and never cropped',
    upscale: 'same lines: a 16x16 source is drawn at scale 16 into the 256 entry — larger entries are always written, upscaled, so a small source produces soft large entries rather than fewer entries (probe small-16 case)',
    payloads: 'images-extras.ts:501 canvas.toBlob(image/png) per size; buildIco stores each complete PNG — no BMP/DIB entries at any size (129-153)',
    headerAndEntries: 'images-extras.ts:132-146 reserved=0, type=1, count=entries.length (LE u16); per entry width/height byte = size >= 256 ? 0 : size (0 means 256), colorCount=0, reserved=0, planes=1, bitCount=32, bytesInRes=png.length, offset cumulative from 6 + count*16 (first offset 70 for this tool)',
    alpha: 'canvas starts transparent and no fill is painted (498-500), toBlob PNG carries alpha: source transparency and the letterbox bands stay transparent in every entry (probe wide case); directory bitCount is written as 32 regardless',
    outputFilename: 'images-extras.ts:507 `${stemOf(file)}.ico`; stemOf line 301 strips only the last extension, falls back to "image"',
    meta: 'images-extras.ts:506 `Built multi-size .ico (16, 32, 48, 256) from ${file.name}.` — verbatim for every successful run, whatever the source size',
    cap: 'makeCanvas (images-extras.ts:4, 8) caps a canvas at 40,000,000 px, but this slug only ever makes 16/32/48/256 px canvases (498), so the cap cannot refuse a source here; there is no source byte or dimension check in the branch — decoding limits are the browser bitmap decoder\u2019s',
    errors: 'images-extras.ts:492 "Choose an image to convert to .ico first." (no file); line 13 "Canvas 2D context is unavailable."; line 19 "Could not encode image."; an undecodable file rejects at createImageBitmap (493)',
    descriptionFlag: 'registry description "Convert PNG, JPG or SVG to a multi-size .ico file." (registry.ts:3870) vs code: the file field accepts 12 extensions (.png/.jpg/.jpeg/.webp/.gif/.avif/.bmp/.svg/.tiff/.heic/.ico/.tga) and every decodable image is processed the same way — the description names three examples, not the accepted set (flagged, no shared edits). The multi-size claim itself is exact: 16, 32, 48, 256.',
  },
  filenameCases,
  cases,
};

writeFileSync(join(fixturesDir, 'cases.json'), `${JSON.stringify(record, null, 2)}\n`);
console.log(`\nwrote ${cases.length} fixtures + cases.json to ${fixturesDir}`);
