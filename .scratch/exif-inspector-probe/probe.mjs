import sharp from 'sharp';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';

// --- Parser ported verbatim from src/tools/suite/security-suite.ts ---
// extractJpegExifSummary lines 63-95 (JS-identical; TS types stripped).
function extractJpegExifSummary(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return ['Not a JPEG file — scanning basic container metadata only.'];
  }
  const markers = [];
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (len < 2 || offset + 2 + len > bytes.length) break;
    const segment = bytes.subarray(offset + 4, offset + 2 + len);
    if (marker === 0xe1) {
      const head = String.fromCharCode(...segment.slice(0, 6));
      if (head.startsWith('Exif')) {
        markers.push(`APP1 EXIF segment (${len} bytes) — may contain camera model, timestamps, or GPS tags.`);
      } else {
        const preview = new TextDecoder().decode(segment.slice(0, 48)).replace(/[^\x20-\x7e]/g, ' ');
        markers.push(`APP1 XMP/Extended segment (${len} bytes): ${preview.trim()}`);
      }
    } else if (marker === 0xe2) {
      markers.push(`APP2 ICC Profile / Extended (${len} bytes)`);
    } else if (marker === 0xed) {
      markers.push(`APP13 IPTC / Photoshop metadata (${len} bytes)`);
    } else if (marker === 0xfe) {
      const comment = new TextDecoder().decode(segment).replace(/[^\x20-\x7e]/g, ' ').trim();
      markers.push(`COM JPEG Comment: ${comment || '(binary)'}`);
    }
    offset += 2 + len;
  }
  return markers.length ? markers : ['No EXIF, IPTC, XMP, or comment metadata segments found in this JPEG.'];
}

// Processor branch lines 230-250, with createImageBitmap(file) replaced by
// sharp().metadata() width/height (same pixel dims string format).
async function inspect(name, type, buffer) {
  const bytes = new Uint8Array(buffer.subarray(0, 512 * 1024)); // file.slice(0, 512*1024)
  let dims = 'Unavailable';
  try {
    const meta = await sharp(buffer).metadata();
    if (meta.width && meta.height) dims = `${meta.width} × ${meta.height} px`;
  } catch { dims = 'Unavailable'; }
  const findings = extractJpegExifSummary(bytes);
  const text = [
    `File: ${name}`,
    `Type: ${type || 'Unknown'}`,
    `Size: ${buffer.length.toLocaleString()} bytes`,
    `Dimensions: ${dims}`,
    '',
    'Metadata segments:',
    ...findings.map((line) => `- ${line}`),
  ].join('\n');
  return { meta: `${name} · ${dims}`, text, findings, dims, size: buffer.length };
}

function rawImage(width, height) {
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < data.length; i += 1) data[i] = 180;
  return { create: { width, height, channels: 3, background: { r: 180, g: 90, b: 40 } } };
}

const outDir = '.scratch/exif-inspector-probe';
await mkdir(outDir, { recursive: true });
await mkdir('tests/fixtures/examples/exif-inspector', { recursive: true });

// Attempt 1: sharp withMetadata with EXIF IFD0 + Exif IFD, plus GPS-ish tags in IFD0.
const jpegExifTried = await sharp(rawImage(24, 16))
  .jpeg({ quality: 90 })
  .withMetadata({
    orientation: 1,
    density: 72,
    exif: {
      IFD0: {
        Make: 'ProbeMake',
        Model: 'ProbeModel X1',
        DateTime: '2024:01:15 10:30:00',
        XResolution: '72/1',
        YResolution: '72/1',
        ResolutionUnit: '2',
        Orientation: '1',
      },
      IFD2: {
        DateTimeOriginal: '2024:01:15 10:30:00',
        ISOSpeedRatings: '200',
      },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '48/1 51/1 2400/100',
        GPSLongitudeRef: 'E',
        GPSLongitude: '2/1 21/1 0/100',
      },
    },
  })
  .toBuffer();

console.log('--- sharp metadata of exif jpeg ---');
try { console.log(await sharp(jpegExifTried).metadata()); } catch (e) { console.log('meta err', e.message); }

// TIFF tag scan of sharp's exif payload (independent check, NOT our tool):
// confirms Make/Model/ISO/dates/GPS tags are IN the file even though the
// ported security-suite parser below never prints them.
try {
  const ex = (await sharp(jpegExifTried).metadata()).exif;
  const base = 6; // skip 'Exif\0\0'
  const tags = [];
  const scan = (rel) => {
    const n = ex.readUInt16LE(base + rel);
    for (let i = 0; i < n; i += 1) {
      const e = base + rel + 2 + i * 12;
      const tag = ex.readUInt16LE(e);
      tags.push(`0x${tag.toString(16).padStart(4, '0')}`);
      if (tag === 0x8769 || tag === 0x8825) scan(ex.readUInt32LE(e + 8));
    }
  };
  scan(ex.readUInt32LE(base + 4));
  console.log('TIFF tags present in worked jpeg:', tags.join(' '));
  console.log('(0x010f Make, 0x0110 Model, 0x8827 ISO, 0x9003 DateTimeOriginal, GPS IFD 0x8825 with 0x0001-0x0004)');
} catch (e) { console.log('tag scan err', e.message); }
// Search raw bytes for tell-tale strings
for (const needle of ['ProbeMake', 'ProbeModel', 'GPS', 'Exif', 'ICC_PROFILE']) {
  console.log(needle, jpegExifTried.indexOf(needle));
}

const cases = [];
async function addCase(name, filename, type, buffer, saveTo) {
  const result = await inspect(filename, type, buffer);
  const entry = { name, file: filename, type, meta: result.meta, text: result.text, findings: result.findings, size: result.size, dims: result.dims };
  cases.push(entry);
  if (saveTo) await writeFile(saveTo, buffer);
  console.log(`\n=== ${name} (${filename}, ${buffer.length} bytes) ===`);
  console.log('META:', result.meta);
  console.log(result.text);
  return entry;
}

await addCase('worked example photo-with-exif.jpg', 'photo-with-exif.jpg', 'image/jpeg', jpegExifTried, 'tests/fixtures/examples/exif-inspector/photo-with-exif.jpg');

// Plain JPEG: sharp without withMetadata
const plainJpeg = await sharp(rawImage(18, 12)).jpeg({ quality: 90 }).toBuffer();
await addCase('plain jpeg no metadata', 'plain-no-metadata.jpg', 'image/jpeg', plainJpeg, 'tests/fixtures/examples/exif-inspector/plain-no-metadata.jpg');

// PNG no EXIF
const png = await sharp(rawImage(20, 10)).png().toBuffer();
await addCase('no-exif png', 'plain.png', 'image/png', png, 'tests/fixtures/examples/exif-inspector/plain.png');

// --- Crafted multi-segment JPEG: insert COM, APP2, APP13, non-EXIF APP1 after SOI of plain jpeg ---
// Segment builder: FF marker, 2-byte BE length INCLUDING length bytes, payload.
function seg(marker, payload) {
  const len = payload.length + 2;
  const head = Buffer.from([0xff, marker, (len >> 8) & 0xff, len & 0xff]);
  return Buffer.concat([head, payload]);
}
const comPayload = Buffer.from('Probe comment 123', 'utf8');
const app2Payload = Buffer.concat([Buffer.from('ICC_PROFILE\0', 'latin1'), Buffer.from([1, 1]), Buffer.alloc(20, 7)]);
const app13Payload = Buffer.concat([Buffer.from('Photoshop 3.0\0', 'latin1'), Buffer.alloc(10, 0)]);
// Non-EXIF APP1: XMP namespace prefix + marker text beyond 48 bytes to show truncation to 48.
const xmpPayload = Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>ProbeXmpText0123456789ABCDEFGHIJ-extra-beyond-48</x:xmpmeta>', 'latin1');
// Insert after SOI (first 2 bytes FF D8) of the plain jpeg, before its own APP0.
const crafted = Buffer.concat([
  plainJpeg.subarray(0, 2),
  seg(0xe1, xmpPayload),
  seg(0xe2, app2Payload),
  seg(0xed, app13Payload),
  seg(0xfe, comPayload),
  plainJpeg.subarray(2),
]);
try {
  const m = await sharp(crafted).metadata();
  console.log('\ncrafted sharp metadata dims:', m.width, m.height, m.format);
} catch (e) { console.log('crafted sharp err', e.message); }
await addCase('crafted multi-segment jpeg', 'segments.jpg', 'image/jpeg', crafted, 'tests/fixtures/examples/exif-inspector/segments.jpg');

// Binary COM -> '(binary)' after replace+trim? bytes 0x00 0x01 -> spaces -> trim empty.
const binaryCom = Buffer.concat([
  plainJpeg.subarray(0, 2),
  seg(0xfe, Buffer.from([0x00, 0x01, 0x02, 0xff])),
  plainJpeg.subarray(2),
]);
await addCase('binary comment jpeg', 'binary-comment.jpg', 'image/jpeg', binaryCom, 'tests/fixtures/examples/exif-inspector/binary-comment.jpg');

// Truncated JPEG (first 20 bytes of plain jpeg): sharp dims fail -> 'Unavailable'
// in probe, matching createImageBitmap(...).catch(() => null) -> 'Unavailable'.
await addCase('truncated jpeg', 'truncated.jpg', 'image/jpeg', plainJpeg.subarray(0, 20));

// Text bytes named .jpg: not JPEG header, dims unavailable.
await addCase('text bytes as jpg', 'notes.jpg', 'image/jpeg', Buffer.from('not an image', 'utf8'));

// Empty file / non-image via processor logic (dims unavailable in probe via sharp; in browser createImageBitmap would fail -> 'Unavailable')
// Not added as fixture; findings only:
console.log('\n=== not a jpeg text bytes ===');
console.log(extractJpegExifSummary(new TextEncoder().encode('hello not an image')));

const casesJson = JSON.stringify({ cases }, null, 2) + '\n';
await writeFile(path.join(outDir, 'cases.json'), casesJson);
await writeFile('tests/fixtures/examples/exif-inspector/cases.json', casesJson);
console.log('\nwrote cases.json + fixtures');
