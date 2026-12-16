// Probe for file-info (src/tools/suite/files-suite.ts, slug === 'file-info').
//
// Equivalence: MAX_BYTES, formatBytes, sniffMagic, sha256Hex, the head/hex
// derivation and the meta/rows construction are copied verbatim from
// files-suite.ts lines 5-11, 18-41 and 152-170. Browser File objects are
// replaced by { name, size, type, lastModified } records plus the same
// bytes; the hash still uses crypto.subtle.digest('SHA-256', buffer), the
// same API and algorithm the processor uses, so hex digests match.
// size.toLocaleString() and new Date(lastModified).toISOString() keep their
// plain JS semantics in Node (locale recorded in cases.json).
// Two probe-only derivations separate the size field from the byte buffer
// (unknown declared type, >100 MB skip, size boundaries) so no 1 MB / 100 MB
// fixture is needed; in a real File, size is always the bytes' length.
import { writeFileSync, utimesSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 100 * 1024 * 1024;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sniffMagic(bytes) {
  const hex = Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.startsWith('25504446')) return 'PDF Document (%PDF)';
  if (hex.startsWith('89504e470d0a1a0a')) return 'PNG Image';
  if (hex.startsWith('ffd8ff')) return 'JPEG Image';
  if (hex.startsWith('47494638')) return 'GIF Image';
  if (hex.startsWith('52494646') && bytes.length >= 12) {
    const fourcc = String.fromCharCode(...bytes.slice(8, 12));
    if (fourcc === 'WEBP') return 'WebP Image';
    if (fourcc === 'WAVE') return 'WAV Audio';
    if (fourcc === 'AVI ') return 'AVI Video';
  }
  if (hex.startsWith('504b0304') || hex.startsWith('504b0506')) return 'ZIP / Office Open XML Archive';
  if (hex.startsWith('494433') || hex.startsWith('fffb') || hex.startsWith('fff3')) return 'MP3 Audio';
  if (hex.startsWith('1a45dfa3')) return 'WebM / Matroska Media';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp') return 'MP4 / HEIC / ISO Base Media';
  const ascii = Array.from(bytes.slice(0, 64)).every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126));
  return ascii ? 'Plain Text / UTF-8' : 'Binary / Other';
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Verbatim file-info branch, with File -> { name, size, type, lastModified }
// record and `bytes` standing in for file.slice/arrayBuffer reads.
async function inspect(file, bytes) {
  if (!file) throw new Error('Choose a file to inspect.');
  const head = bytes.slice(0, 64);
  const hex = Array.from(head.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join(' ');
  const sha256 = file.size <= MAX_BYTES ? await sha256Hex(bytes) : 'Skipped (> 100 MB)';
  return {
    meta: `${file.name} · ${formatBytes(file.size)}`,
    rows: [
      ['Property', 'Value'],
      ['Filename', file.name],
      ['Size', `${file.size.toLocaleString()} bytes (${formatBytes(file.size)})`],
      ['Declared MIME', file.type || 'Unknown'],
      ['Detected Signature', sniffMagic(head)],
      ['Last Modified', new Date(file.lastModified).toISOString()],
      ['Header (Hex)', hex || '(empty)'],
      ['SHA-256', sha256],
    ],
  };
}

const FIXED_LAST_MODIFIED = Date.UTC(2024, 0, 15, 10, 30, 0); // 2024-01-15T10:30:00.000Z
const enc = new TextEncoder();
const scratchDir = path.dirname(fileURLToPath(import.meta.url));
const fixDir = path.join(scratchDir, '..', '..', 'tests', 'fixtures', 'examples', 'file-info');

// --- Fixture files the Playwright spec replays (deterministic bytes). ---
const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const workedFiller = enc.encode('Scribbleminds probe padding.0123456789\n'.repeat(40)).slice(0, 1537 - pngHeader.length);
const fixtures = [
  { name: 'worked example png over 1 KiB', file: 'worked.png', declaredType: 'image/png', bytes: new Uint8Array(Buffer.concat([Buffer.from(pngHeader), Buffer.from(workedFiller)])) },
  { name: 'plain text notes', file: 'notes.txt', declaredType: 'text/plain', bytes: enc.encode('Probe notes: file inspection checks name, size, type, dates, header bytes and hash.\n') },
  { name: 'png bytes named jpg', file: 'renamed.jpg', declaredType: 'image/jpeg', bytes: new Uint8Array(Buffer.concat([Buffer.from(pngHeader), Buffer.from(enc.encode('renamed payload\n'))])) },
  { name: 'empty text file', file: 'empty.txt', declaredType: 'text/plain', bytes: new Uint8Array(0) },
  { name: 'zip header bytes', file: 'archive.zip', declaredType: 'application/zip', bytes: new Uint8Array(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]), Buffer.from(enc.encode('probe zip payload 0123456789\n'))])) },
  { name: 'jpeg header bytes', file: 'photo.jpg', declaredType: 'image/jpeg', bytes: new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from(enc.encode('JFIF\0')), new Uint8Array([1, 1]), Buffer.from(enc.encode('probe jpeg payload\n'))])) },
  { name: 'non-ascii binary bytes', file: 'data.bin', declaredType: 'application/octet-stream', bytes: new Uint8Array(Buffer.concat([new Uint8Array([0x00, 0x01, 0x02, 0x03, 0xfe, 0xff, 0x80, 0x7f]), Buffer.from(enc.encode('probe binary'))])) },
  { name: 'ftyp media header', file: 'movie.mp4', declaredType: 'video/mp4', bytes: new Uint8Array(Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from(enc.encode('ftypisom')), new Uint8Array([0, 0, 0, 0]), Buffer.from(enc.encode('probe media payload\n'))])) },
  { name: 'id3 mp3 header', file: 'track.mp3', declaredType: 'audio/mpeg', bytes: new Uint8Array(Buffer.concat([Buffer.from(enc.encode('ID3')), new Uint8Array([3, 0, 0, 0, 0, 0, 0]), Buffer.from(enc.encode('probe audio\n'))])) },
];

const cases = [];
for (const fx of fixtures) {
  writeFileSync(path.join(fixDir, fx.file), fx.bytes);
  utimesSync(path.join(fixDir, fx.file), new Date(FIXED_LAST_MODIFIED), new Date(FIXED_LAST_MODIFIED));
  const out = await inspect(
    { name: fx.file, size: fx.bytes.length, type: fx.declaredType, lastModified: FIXED_LAST_MODIFIED },
    fx.bytes,
  );
  cases.push({ name: fx.name, file: fx.file, declaredType: fx.declaredType, lastModifiedMs: FIXED_LAST_MODIFIED, size: fx.bytes.length, meta: out.meta, rows: out.rows });
  console.log(`\n=== ${fx.name} (${fx.file}, ${fx.bytes.length} bytes) ===`);
  console.log(`meta: ${JSON.stringify(out.meta)}`);
  for (const row of out.rows) console.log(`row: ${JSON.stringify(row)}`);
}

// --- Probe-only derivations: size boundaries, dates, Unknown, >100 MB. ---
const sizeBoundaries = [0, 1, 999, 1000, 1023, 1024, 1025, 1536, 2048, 1048575, 1048576, 1572864, MAX_BYTES, MAX_BYTES + 1, 1073741824].map((size) => ({
  size,
  formatted: formatBytes(size),
  exactRow: `${size.toLocaleString()} bytes (${formatBytes(size)})`,
}));
console.log('\n=== size boundaries ===');
for (const b of sizeBoundaries) console.log(`${b.size} -> ${b.exactRow}`);

const dateCases = [0, FIXED_LAST_MODIFIED, FIXED_LAST_MODIFIED + 123, 1700000000000].map((ms) => ({ lastModifiedMs: ms, iso: new Date(ms).toISOString() }));
console.log('\n=== date cases (toISOString, UTC) ===');
for (const d of dateCases) console.log(`${d.lastModifiedMs} -> ${d.iso}`);

const notesBytes = fixtures[1].bytes;
const unknownType = await inspect({ name: 'notes.txt', size: notesBytes.length, type: '', lastModified: FIXED_LAST_MODIFIED }, notesBytes);
const overLimit = await inspect({ name: 'notes.txt', size: MAX_BYTES + 1, type: 'text/plain', lastModified: FIXED_LAST_MODIFIED }, notesBytes);
console.log('\n=== probe-only: empty declared type ===');
for (const row of unknownType.rows) console.log(`row: ${JSON.stringify(row)}`);
console.log('\n=== probe-only: size over 100 MB (size field only) ===');
console.log(`meta: ${JSON.stringify(overLimit.meta)}`);
for (const row of overLimit.rows) console.log(`row: ${JSON.stringify(row)}`);

// Signature labels not covered by a live fixture, from the same sniffMagic.
const signatureCases = [
  ['pdf', new Uint8Array(Buffer.concat([Buffer.from(enc.encode('%PDF-1.7\n')), new Uint8Array([0x25, 0xe2, 0xe3])]))],
  ['gif', Buffer.from(enc.encode('GIF89a probe'))],
  ['riff webp', new Uint8Array(Buffer.concat([Buffer.from(enc.encode('RIFF')), new Uint8Array([0, 0, 0, 0]), Buffer.from(enc.encode('WEBPprobe'))]))],
  ['riff wave', new Uint8Array(Buffer.concat([Buffer.from(enc.encode('RIFF')), new Uint8Array([0, 0, 0, 0]), Buffer.from(enc.encode('WAVEprobe'))]))],
  ['riff avi', new Uint8Array(Buffer.concat([Buffer.from(enc.encode('RIFF')), new Uint8Array([0, 0, 0, 0]), Buffer.from(enc.encode('AVI probe'))]))],
  ['riff unknown fourcc', new Uint8Array(Buffer.concat([Buffer.from(enc.encode('RIFF')), new Uint8Array([0, 0, 0, 0]), Buffer.from(enc.encode('XXXXprobe'))]))],
  ['zip empty archive', new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0])],
  ['mp3 frame sync fffb', new Uint8Array([0xff, 0xfb, 0x90, 0x00])],
  ['webm ebml', new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42])],
  ['truncated png magic only', new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
  ['text first 64 bytes then binary at 65', new Uint8Array(Buffer.concat([Buffer.from(enc.encode('a'.repeat(64))), new Uint8Array([0x00])]))],
  ['empty', new Uint8Array(0)],
].map(([label, bytes]) => ({ label, detected: sniffMagic(bytes.slice(0, 64)) }));
console.log('\n=== signature labels (first 64 bytes) ===');
for (const s of signatureCases) console.log(`${s.label} -> ${s.detected}`);

let noFileError = null;
try {
  await inspect(null, new Uint8Array(0));
} catch (err) {
  noFileError = err.message;
}
console.log(`\nno file -> ${JSON.stringify(noFileError)}`);

writeFileSync(
  path.join(fixDir, 'cases.json'),
  `${JSON.stringify({
    generatedBy: '.scratch/file-info-probe/probe.mjs replicating src/tools/suite/files-suite.ts file-info branch verbatim',
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
    fixedLastModifiedMs: FIXED_LAST_MODIFIED,
    cases,
    probeOnly: { sizeBoundaries, dateCases, unknownDeclaredTypeRows: unknownType.rows, over100Mb: { meta: overLimit.meta, rows: overLimit.rows }, signatureCases, noFileError },
  }, null, 2)}\n`,
);
console.log('\nwrote tests/fixtures/examples/file-info/cases.json');
