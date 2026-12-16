// Probe for zip-extract: replicate src/tools/suite/files-suite.ts
// parseZipDirectory + extractZip + sanitizeZipFilename + formatBytes exactly,
// and replicate src/tools/zip.ts createZipArchive header layout for stored
// entries (extended with method 8 raw-deflate entries via node:zlib).
// inflateRaw below uses the same DecompressionStream('deflate-raw') API the
// browser code uses; Node >=24 provides it globally.

import { deflateRawSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const MAX_BYTES = 100 * 1024 * 1024;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
function sanitizeZipFilename(name) {
  const leaf = name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f]/g, '') ?? '';
  return leaf || 'file.bin';
}
async function inflateRaw(data) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support native DEFLATE decompression.');
  }
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

// ---- replica of parseZipDirectory (verbatim logic) ----
function parseZipDirectory(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocdOffset = i; break; }
  }
  if (eocdOffset < 0) throw new Error('Not a valid ZIP archive (missing End of Central Directory).');
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  if (centralOffset >= bytes.length) throw new Error('Corrupted ZIP central directory.');
  const decoder = new TextDecoder();
  const entries = [];
  let ptr = centralOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('Invalid ZIP central directory entry.');
    }
    const flags = view.getUint16(ptr + 8, true);
    if (flags & 1) throw new Error('Encrypted ZIP archives are not supported.');
    const compression = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const filename = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;
    if (!filename.endsWith('/')) {
      entries.push({ filename, compression, compressedSize, uncompressedSize, localHeaderOffset });
    }
  }
  return entries;
}

// ---- replica of extractZip loop (file.size check done by caller param) ----
async function extractZipBytes(bytes, fileName, fileSize = bytes.length) {
  if (fileSize > MAX_BYTES) throw new Error('Choose a ZIP archive up to 100 MB.');
  const entries = parseZipDirectory(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let totalOut = 0;
  const downloads = [];
  const rows = [['File', 'Method', 'Compressed', 'Uncompressed']];
  for (const entry of entries) {
    totalOut += entry.uncompressedSize;
    if (totalOut > MAX_BYTES) throw new Error('Extracted archive contents exceed the 100 MB browser limit.');
    const off = entry.localHeaderOffset;
    if (off + 30 > bytes.length || view.getUint32(off, true) !== 0x04034b50) {
      throw new Error(`Invalid local header for ${entry.filename}.`);
    }
    const nameLen = view.getUint16(off + 26, true);
    const extraLen = view.getUint16(off + 28, true);
    const dataStart = off + 30 + nameLen + extraLen;
    const slice = bytes.subarray(dataStart, dataStart + entry.compressedSize);
    let out;
    if (entry.compression === 0) out = new Uint8Array(slice);
    else if (entry.compression === 8) out = await inflateRaw(slice);
    else throw new Error(`Unsupported ZIP compression method (${entry.compression}) for ${entry.filename}.`);
    const cleanName = sanitizeZipFilename(entry.filename);
    downloads.push({ filename: cleanName, bytes: Buffer.from(out) });
    rows.push([entry.filename, entry.compression === 0 ? 'Store' : 'Deflate', formatBytes(entry.compressedSize), formatBytes(out.byteLength)]);
  }
  return { meta: `Extracted ${downloads.length} file(s) from ${fileName} (${formatBytes(totalOut)} total).`, rows, downloads, parsedEntries: entries };
}

// ---- ZIP builder: same header layout as src/tools/zip.ts createZipArchive
// (30B local, 46B central, 22B EOCD, UTF-8 flag 0x0800, version 20),
// with per-entry method/flags/CRC/size overrides for probing. ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let v = 0; v < 256; v++) { let e = v; for (let b = 0; b < 8; b++) e = e & 1 ? 0xedb88320 ^ (e >>> 1) : e >>> 1; t[v] = e >>> 0; }
  return t;
})();
function crc32(data) { let c = 0xffffffff; for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function makeZip(entries) {
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  // fixed DOS timestamp 2024-01-02 03:04:06 for deterministic fixtures
  const time = ((3 & 0x1f) << 11) | ((4 & 0x3f) << 5) | ((3) & 0x1f);
  const day = (((2024 - 1980) & 0x7f) << 9) | ((1 & 0xf) << 5) | (2 & 0x1f);
  for (const e of entries) {
    const name = enc.encode(e.name);
    const data = e.data; // original bytes
    const method = e.method ?? 0;
    const payload = e.payload ?? (method === 8 ? deflateRawSync(data) : data);
    const crc = e.crcOverride ?? crc32(data);
    const flags = e.flags ?? 0x0800;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, flags, true);
    local.setUint16(8, method, true); local.setUint16(10, time, true); local.setUint16(12, day, true);
    local.setUint32(14, crc, true); local.setUint32(18, payload.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, payload);
    const rec = new DataView(new ArrayBuffer(46));
    rec.setUint32(0, 0x02014b50, true); rec.setUint16(4, 20, true); rec.setUint16(6, 20, true);
    rec.setUint16(8, flags, true); rec.setUint16(10, method, true); rec.setUint16(12, time, true); rec.setUint16(14, day, true);
    rec.setUint32(16, crc, true);
    rec.setUint32(20, e.centralCompressedSizeOverride ?? payload.length, true);
    rec.setUint32(24, e.centralUncompressedSizeOverride ?? data.length, true);
    rec.setUint16(28, name.length, true); rec.setUint16(42, offset, true);
    central.push(new Uint8Array(rec.buffer), name);
    offset += 30 + name.length + payload.length;
  }
  const centralSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const total = all.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total); let p = 0;
  for (const part of all) { out.set(part, p); p += part.length; }
  return Buffer.from(out);
}

const show = (label, r) => {
  console.log(`\n=== ${label} ===`);
  console.log('meta:', r.meta);
  console.log('rows:', JSON.stringify(r.rows));
  console.log('downloads:', r.downloads.map(d => ({
    filename: d.filename, length: d.bytes.length,
    text: d.bytes.toString('utf8'), hex: d.bytes.toString('hex'),
  })));
};
async function expectError(label, bytes, fileName) {
  try { const r = await extractZipBytes(bytes, fileName); console.log(`\n=== ${label} === NO ERROR`, r.meta); }
  catch (e) { console.log(`\n=== ${label} === ERROR:`, e.message); }
}

// ---------- main worked-example fixture ----------
const readme = Buffer.from('Read me first. Stored entries keep their bytes unchanged.\n');
const csv = Buffer.from('name,score\nalpha,10\nbeta,20\nalpha,10\nbeta,20\nalpha,10\nbeta,20\n');
const bin = Buffer.from([0x00, 0x01, 0x02, 0x7f, 0x80, 0xfe, 0xff, 0x0a]);
const worked = makeZip([
  { name: 'docs/', data: Buffer.alloc(0), method: 0 },
  { name: 'docs/readme.txt', data: readme, method: 0 },
  { name: 'docs/data.csv', data: csv, method: 8 },
  { name: 'media/bytes.bin', data: bin, method: 0 },
]);
console.log('worked zip length', worked.length, 'crc readme', crc32(readme).toString(16), 'csv', crc32(csv).toString(16), 'bin', crc32(bin).toString(16));
show('worked-example.zip', await extractZipBytes(worked, 'worked-example.zip'));

// ---------- paths fixture ----------
const pathsZip = makeZip([
  { name: '../evil.txt', data: Buffer.from('Traversal name, leaf download.\n'), method: 0 },
  { name: 'a/b/report.txt', data: Buffer.from('First report.\n'), method: 0 },
  { name: 'other/report.txt', data: Buffer.from('Second report, deflated.\n'), method: 8 },
  { name: 'win\\notes.txt', data: Buffer.from('Backslash path.\n'), method: 0 },
  { name: 'empty.txt', data: Buffer.alloc(0), method: 0 },
]);
console.log('\npaths zip length', pathsZip.length);
show('paths.zip', await extractZipBytes(pathsZip, 'paths.zip'));

// ---------- name edge cases (probe only) ----------
const edge = makeZip([
  { name: '..', data: Buffer.from('dotdot\n') },
  { name: 'folder/..', data: Buffer.from('folder dotdot\n') },
  { name: '.', data: Buffer.from('dot\n') },
  { name: 'folder\\', data: Buffer.from('backslash dir name\n') },
  { name: 'a\u0001b.txt', data: Buffer.from('control\n') },
  { name: 'résumé.txt', data: Buffer.from('cv\n') },
  { name: '/abs/path/file.txt', data: Buffer.from('absolute\n') },
]);
show('name edge cases (cleanName only)', await extractZipBytes(edge, 'edge.zip'));
console.log('sanitize direct:', ['..','folder/..','.','folder\\','a\u0001b.txt','../evil.txt','a/b/report.txt','win\\notes.txt','/abs/path/file.txt','docs/',''].map(n => [JSON.stringify(n), JSON.stringify(sanitizeZipFilename(n))] ));

// ---------- empty zip ----------
const empty = makeZip([]);
console.log('\nempty zip length', empty.length, empty.toString('hex'));
show('empty.zip', await extractZipBytes(empty, 'empty.zip'));

// ---------- directory-only ----------
show('dir-only', await extractZipBytes(makeZip([{ name: 'only/', data: Buffer.alloc(0) }]), 'only.zip'));

// ---------- refusals ----------
await expectError('not-a-zip bytes', Buffer.from('this is not a zip archive at all, plain text bytes\n'), 'not-a-zip.zip');
await expectError('encrypted flag bit0', makeZip([{ name: 'secret.txt', data: Buffer.from('x\n'), flags: 0x0801 }]), 'enc.zip');
await expectError('encrypted directory entry', makeZip([{ name: 'd/', data: Buffer.alloc(0), flags: 0x0801 }, { name: 'd/a.txt', data: Buffer.from('x\n') }]), 'encdir.zip');
await expectError('unsupported method 12', makeZip([{ name: 'weird.txt', data: Buffer.from('x\n'), method: 12, payload: Buffer.from('x\n') }]), 'm12.zip');
await expectError('declared uncompressed >100MB (central override)', makeZip([{ name: 'big.txt', data: Buffer.from('x\n'), centralUncompressedSizeOverride: 100 * 1024 * 1024 + 1 }]), 'big.zip');

// bad CRC still extracts (CRC never read)
show('wrong CRC stored entry', await extractZipBytes(makeZip([{ name: 'crc.txt', data: Buffer.from('crc ignored\n'), crcOverride: 0xdeadbeef }]), 'crc.zip'));

// ZIP64 sentinel EOCD fields
{
  const z = Buffer.from(makeZip([{ name: 'a.txt', data: Buffer.from('hi\n') }]));
  const eocd = z.length - 22;
  z.writeUInt16LE(0xffff, eocd + 10);
  z.writeUInt32LE(0xffffffff, eocd + 16);
  await expectError('zip64 sentinel EOCD (count FFFF offset FFFFFFFF)', z, 'z64.zip');
}
// invalid central sig
{
  const z = Buffer.from(makeZip([{ name: 'a.txt', data: Buffer.from('hi\n') }]));
  const view = new DataView(z.buffer, z.byteOffset, z.byteLength);
  const centralOffset = view.getUint32(z.length - 22 + 16, true);
  z[centralOffset] = 0x00;
  await expectError('bad central sig', z, 'badcentral.zip');
}

// ---------- write fixtures ----------
const fixtureDir = 'tests/fixtures/examples/zip-extract';
mkdirSync(fixtureDir, { recursive: true });
writeFileSync(`${fixtureDir}/worked-example.zip`, worked);
writeFileSync(`${fixtureDir}/paths.zip`, pathsZip);
writeFileSync(`${fixtureDir}/empty.zip`, empty);
writeFileSync(`${fixtureDir}/not-a-zip.zip`, Buffer.from('this is not a zip archive at all, plain text bytes\n'));
console.log('\nwrote fixtures to', fixtureDir);
