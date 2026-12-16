// Probe for file-type-detector landing guide.
// Ports src/tools/suite/files-extras.ts verbatim (TS types stripped):
//   formatBytes lines 4-8, sniffType lines 10-43,
//   file-type-detector branch lines 160-178.
// Equivalence: the browser branch reads the whole chosen File via
// file.arrayBuffer(), then calls sniffType(bytes, file.name) and builds
// meta/rows from file.name, file.type, file.size and the first 16 bytes.
// This probe feeds the same name / declared type / byte buffer into the
// identical JS logic (hex startsWith checks in code order, TextDecoder
// decode of subarray(8,12)/subarray(4,8), ascii check over first 64 bytes,
// toLocaleString() grouping, formatBytes thresholds). No decoding or
// library classification is involved in that path; sharp/pdf-lib and the
// hand-built headers below are used only to GENERATE fixture bytes whose
// leading signatures are real (PNG 8-byte signature, JPEG FF D8 FF, GIF8,
// RIFF/WEBP, %PDF-, PK0304 stored ZIP, RIFF/WAVE, ftyp boxes).
// Every case's bytes are written to
// tests/fixtures/examples/file-type-detector/ and its exact meta/rows to
// cases.json there; the Playwright spec replays those files byte-for-byte.
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { mkdir, writeFile } from 'node:fs/promises';

// --- Verbatim port: formatBytes (files-extras.ts lines 4-8) ---
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// --- Verbatim port: sniffType (files-extras.ts lines 10-43) ---
function sniffType(bytes, name) {
  const hex = Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
  const str = (off, len) => new TextDecoder().decode(bytes.subarray(off, off + len));
  if (hex.startsWith('25504446')) return { type: 'PDF Document', mime: 'application/pdf' };
  if (hex.startsWith('89504e47')) return { type: 'PNG Image', mime: 'image/png' };
  if (hex.startsWith('ffd8ff')) return { type: 'JPEG Image', mime: 'image/jpeg' };
  if (hex.startsWith('47494638')) return { type: 'GIF Image', mime: 'image/gif' };
  if (hex.startsWith('52494646') && bytes.length >= 12) {
    if (str(8, 4) === 'WEBP') return { type: 'WebP Image', mime: 'image/webp' };
    if (str(8, 4) === 'WAVE') return { type: 'WAV Audio', mime: 'audio/wav' };
    if (str(8, 4) === 'AVI ') return { type: 'AVI Video', mime: 'video/x-msvideo' };
  }
  if (hex.startsWith('504b0304')) return { type: 'ZIP / Office Open XML', mime: 'application/zip' };
  if (hex.startsWith('1a45dfa3')) return { type: 'WebM / Matroska', mime: 'video/webm' };
  if (bytes.length >= 12 && str(4, 4) === 'ftyp') {
    const brand = str(8, 4);
    if (brand.startsWith('heic') || brand.startsWith('heix') || brand.startsWith('mif1')) return { type: 'HEIC Image', mime: 'image/heic' };
    return { type: 'MP4 / ISO Media', mime: 'video/mp4' };
  }
  if (hex.startsWith('494433') || hex.startsWith('fffb') || hex.startsWith('fff3') || hex.startsWith('fff2')) return { type: 'MP3 Audio', mime: 'audio/mpeg' };
  if (hex.startsWith('664c6143')) return { type: 'FLAC Audio', mime: 'audio/flac' };
  if (hex.startsWith('4f676753')) return { type: 'Ogg Media', mime: 'audio/ogg' };
  if (hex.startsWith('4749')) return { type: 'Binary / Other', mime: 'application/octet-stream' };
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const extMap = {
    txt: ['Plain Text', 'text/plain'], md: ['Markdown', 'text/markdown'], json: ['JSON', 'application/json'],
    csv: ['CSV', 'text/csv'], html: ['HTML', 'text/html'], svg: ['SVG Image', 'image/svg+xml'],
    avif: ['AVIF Image', 'image/avif'], docx: ['Word Document (ZIP-based)', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    xlsx: ['Excel Workbook (ZIP-based)', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  };
  const asciiHead = Array.from(bytes.slice(0, 64)).every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126));
  if (extMap[ext]) return { type: extMap[ext][0], mime: extMap[ext][1] };
  return asciiHead ? { type: 'Plain Text / UTF-8', mime: 'text/plain' } : { type: 'Binary / Other', mime: 'application/octet-stream' };
}

// --- Verbatim port: file-type-detector branch (files-extras.ts lines 160-178) ---
// Browser: file = files[0]; bytes = await file.arrayBuffer();
// Here the same buffer/name/declared type/size are supplied directly.
function detect(name, declaredType, buffer) {
  const bytes = new Uint8Array(buffer);
  const size = buffer.length;
  const detected = sniffType(bytes, name);
  const hexHead = Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join(' ');
  return {
    detectedType: detected.type,
    detectedMime: detected.mime,
    magic: hexHead,
    size,
    meta: `${name}: ${detected.type} (${detected.mime})`,
    rows: [
      ['Property', 'Value'],
      ['Filename', name],
      ['Detected type', detected.type],
      ['MIME (detected)', detected.mime],
      ['Declared type', declaredType || '(browser did not declare one)'],
      ['Extension', name.split('.').pop()?.toLowerCase() ?? '—'],
      ['Size', `${size.toLocaleString()} bytes (${formatBytes(size)})`],
      ['Magic bytes (first 16)', hexHead],
    ],
  };
}

// --- Fixture byte generation (generation only, not classification) ---
const solid = (width, height) => ({ create: { width, height, channels: 3, background: { r: 180, g: 90, b: 40 } } });
const pngBytes = await sharp(solid(20, 10)).png().toBuffer();
const jpegBytes = await sharp(solid(18, 12)).jpeg({ quality: 90 }).toBuffer();
const gifBytes = await sharp(solid(12, 8)).gif().toBuffer();
const webpBytes = await sharp(solid(16, 12)).webp().toBuffer();

const pdfDoc = await PDFDocument.create();
pdfDoc.addPage([200, 200]);
const pdfBytes = await pdfDoc.save();

// Minimal stored ZIP (local header + central directory + EOCD), one entry.
function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function storedZip(entryName, dataText) {
  const name = Buffer.from(entryName, 'utf8');
  const data = Buffer.from(dataText, 'utf8');
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.write('PK\x03\x04', 0, 'latin1');
  local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(0, 8);
  local.writeUInt16LE(0, 10); local.writeUInt16LE(0, 12);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
  const central = Buffer.alloc(46);
  central.write('PK\x01\x02', 0, 'latin1');
  central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0, 14);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(name.length, 28);
  const eocd = Buffer.alloc(22);
  eocd.write('PK\x05\x06', 0, 'latin1');
  eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + name.length, 12);
  eocd.writeUInt32LE(local.length + name.length + data.length, 16);
  return Buffer.concat([local, name, data, central, name, eocd]);
}
const zipBytes = storedZip('hello.txt', 'probe zip entry\n');

// Canonical 44-byte WAV header + 16 bytes of sample data.
function wavBytes() {
  const dataLen = 16;
  const b = Buffer.alloc(44 + dataLen);
  b.write('RIFF', 0, 'ascii'); b.writeUInt32LE(36 + dataLen, 4); b.write('WAVE', 8, 'ascii');
  b.write('fmt ', 12, 'ascii'); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); // PCM, mono
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36, 'ascii'); b.writeUInt32LE(dataLen, 40);
  return b;
}

// ISOBMFF ftyp box: size(4 BE) + 'ftyp' + major brand + minor + compatible brands.
function ftypBytes(brand) {
  const compat = Buffer.from('isomiso2', 'ascii');
  const total = 8 + 4 + 4 + compat.length; // 24
  const b = Buffer.alloc(total);
  b.writeUInt32BE(total, 0); b.write('ftyp', 4, 'ascii'); b.write(brand, 8, 'ascii');
  b.writeUInt32BE(0, 12); compat.copy(b, 16);
  return b;
}

const mp3Bytes = Buffer.concat([Buffer.from('ID3', 'ascii'), Buffer.from([0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x21]), Buffer.from('probeprobe', 'ascii')]);
const flacBytes = Buffer.concat([Buffer.from('fLaC', 'ascii'), Buffer.from([0x80, 0x00, 0x00, 0x22]), Buffer.alloc(34)]);
const oggBytes = Buffer.concat([Buffer.from('OggS', 'ascii'), Buffer.from([0x00, 0x00]), Buffer.alloc(8), Buffer.alloc(4), Buffer.alloc(4), Buffer.alloc(4), Buffer.from([0x01, 0x00])]);
const webmBytes = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from([0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81, 0x01, 0x42, 0xf2, 0x81, 0x04, 0x42, 0xf3, 0x81, 0x08]), Buffer.from('webmprobe', 'ascii')]);
const unknownRiffBytes = Buffer.concat([Buffer.from('RIFF', 'ascii'), Buffer.from([36, 0, 0, 0]), Buffer.from('XXXX', 'ascii'), Buffer.from([0x00, 0x01, 0x02, 0x03])]);

const casesDef = [
  { name: 'disguised pdf as txt', file: 'disguised-invoice.txt', type: 'text/plain', buffer: pdfBytes },
  { name: 'disguised jpeg as png', file: 'disguised-receipt.png', type: 'image/png', buffer: jpegBytes },
  { name: 'plain png', file: 'plain.png', type: 'image/png', buffer: pngBytes },
  { name: 'gif image', file: 'animation.gif', type: 'image/gif', buffer: gifBytes },
  { name: 'zip archive', file: 'archive.zip', type: 'application/zip', buffer: zipBytes },
  { name: 'webp image', file: 'photo.webp', type: 'image/webp', buffer: webpBytes },
  { name: 'wav audio', file: 'sound.wav', type: 'audio/wav', buffer: wavBytes() },
  { name: 'mp4 media', file: 'clip.mp4', type: 'video/mp4', buffer: ftypBytes('isom') },
  { name: 'heic image', file: 'photo.heic', type: 'image/heic', buffer: ftypBytes('heic') },
  { name: 'avif brand reads mp4', file: 'picture.avif', type: 'image/avif', buffer: ftypBytes('avif') },
  { name: 'mp3 audio', file: 'song.mp3', type: 'audio/mpeg', buffer: mp3Bytes },
  { name: 'flac audio', file: 'track.flac', type: 'audio/flac', buffer: flacBytes },
  { name: 'ogg media', file: 'stream.ogg', type: 'audio/ogg', buffer: oggBytes },
  { name: 'webm media', file: 'movie.webm', type: 'video/webm', buffer: webmBytes },
  { name: 'unknown binary', file: 'blob.bin', type: 'application/octet-stream', buffer: Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0xfe, 0xff, 0x10, 0x7f, 0x80, 0x42]) },
  { name: 'plain text fallback', file: 'notes.log', type: 'text/plain', buffer: Buffer.from('Probe notes\nSecond line here\n', 'utf8') },
  { name: 'extension json fallback', file: 'data.json', type: 'application/json', buffer: Buffer.from('this is not json\n', 'utf8') },
  { name: 'svg extension fallback', file: 'icon.svg', type: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>\n', 'utf8') },
  { name: 'extensionless text', file: 'notes', type: 'text/plain', buffer: Buffer.from('Extensionless probe text\n', 'utf8') },
  { name: 'riff unknown subtype', file: 'unknown-riff.bin', type: 'application/octet-stream', buffer: unknownRiffBytes },
  { name: 'truncated gif', file: 'truncated.gif', type: 'image/gif', buffer: Buffer.from('GIF', 'ascii') },
  { name: 'truncated jpeg', file: 'truncated.jpg', type: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8]) },
  { name: 'truncated riff', file: 'truncated.webp', type: 'image/webp', buffer: Buffer.concat([Buffer.from('RIFF', 'ascii'), Buffer.from([24, 0, 0, 0]), Buffer.from('WEB', 'ascii')]) },
  { name: 'empty file', file: 'empty.dat', type: '', buffer: Buffer.alloc(0) },
];

const fixtureDir = 'tests/fixtures/examples/file-type-detector';
await mkdir(fixtureDir, { recursive: true });
await mkdir('.scratch/file-type-detector-probe', { recursive: true });

const cases = [];
for (const def of casesDef) {
  const buffer = Buffer.from(def.buffer);
  await writeFile(`${fixtureDir}/${def.file}`, buffer);
  const result = detect(def.file, def.type, buffer);
  cases.push({ name: def.name, file: def.file, type: def.type, ...result });
  console.log(`${def.name.padEnd(28)} ${def.file.padEnd(24)} size=${String(buffer.length).padStart(5)} -> ${result.meta} | magic=[${result.magic}]`);
}
await writeFile(`${fixtureDir}/cases.json`, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${cases.length} cases + fixtures to ${fixtureDir}/`);
