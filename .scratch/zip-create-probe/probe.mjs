// Probe replicating, verbatim in logic, the two code paths that build a
// zip-create archive:
//   - sanitize + duplicate renaming from src/tools/suite/files-suite.ts
//     (zip-create branch, seen-map in selection order)
//   - createZipArchive from src/tools/zip.ts (stored entries only),
//     except the clock is fixed to a known local date so the DOS timestamp
//     bytes are reproducible. Everything else is byte-for-byte the same
//     construction: CRC-32 table, version 20, flag 0x0800, method 0,
//     30-byte local headers, 46-byte central headers, 22-byte EOCD,
//     no extra fields / comments / data descriptors / ZIP64.
import { readFile, writeFile } from 'node:fs/promises';

// --- files-suite.ts: sanitizeZipFilename (verbatim logic) ---
function sanitizeZipFilename(name) {
  const leaf = name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f]/g, '') ?? '';
  return leaf || 'file.bin';
}
// --- files-suite.ts: duplicate handling (verbatim logic) ---
function entryNames(rawNames) {
  const seen = new Map();
  return rawNames.map((raw) => {
    const base = sanitizeZipFilename(raw);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : base.replace(/(\.[^.]+)?$/, `-${count + 1}$1`);
  });
}

// --- zip.ts: CRC_TABLE + crc32 (verbatim logic) ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let value = 0; value < 256; value += 1) {
    let entry = value;
    for (let bit = 0; bit < 8; bit += 1) {
      entry = entry & 1 ? 0xedb88320 ^ (entry >>> 1) : entry >>> 1;
    }
    table[value] = entry >>> 0;
  }
  return table;
})();
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
// --- zip.ts: dosDateTime (verbatim logic) ---
function dosDateTime(date) {
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  const day = ((Math.max(date.getFullYear(), 1980) - 1980) << 9) | (((date.getMonth() + 1) & 0xf) << 5) | (date.getDate() & 0x1f);
  return { time, day };
}
// --- zip.ts: createZipArchive (verbatim logic, Blob -> concatenated bytes) ---
function createZipArchive(entries, now) {
  const encoder = new TextEncoder();
  const names = entries.map(({ filename }) => encoder.encode(filename));
  const { time, day } = dosDateTime(now);
  const chunks = [];
  const central = [];
  let offset = 0;
  const push = (target, view) => {
    target.push(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  };
  for (const [index, { data }] of entries.entries()) {
    const name = names[index];
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.byteLength, true);
    local.setUint32(22, data.byteLength, true);
    local.setUint16(26, name.byteLength, true);
    local.setUint16(28, 0, true);
    push(chunks, local);
    chunks.push(name, data);
    offset += 30 + name.byteLength + data.byteLength;

    const record = new DataView(new ArrayBuffer(46));
    record.setUint32(0, 0x02014b50, true);
    record.setUint16(4, 20, true);
    record.setUint16(6, 20, true);
    record.setUint16(8, 0x0800, true);
    record.setUint16(10, 0, true);
    record.setUint16(12, time, true);
    record.setUint16(14, day, true);
    record.setUint32(16, crc, true);
    record.setUint32(20, data.byteLength, true);
    record.setUint32(24, data.byteLength, true);
    record.setUint16(28, name.byteLength, true);
    record.setUint32(42, offset - data.byteLength - name.byteLength - 30, true);
    push(central, record);
    central.push(name);
  }
  const centralSize = central.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const parts = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.byteLength, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}

// --- parser: walk local headers, then central directory via EOCD ---
function parse(zip) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const dec = new TextDecoder();
  const locals = [];
  let p = 0;
  while (p + 30 <= zip.length && v.getUint32(p, true) === 0x04034b50) {
    const nameLen = v.getUint16(p + 26, true);
    const extraLen = v.getUint16(p + 28, true);
    const comp = v.getUint32(p + 18, true);
    const uncomp = v.getUint32(p + 22, true);
    const dataStart = p + 30 + nameLen + extraLen;
    locals.push({
      offset: p,
      versionNeeded: v.getUint16(p + 4, true),
      flags: v.getUint16(p + 6, true),
      method: v.getUint16(p + 8, true),
      time: v.getUint16(p + 10, true),
      day: v.getUint16(p + 12, true),
      crc: v.getUint32(p + 14, true),
      compressedSize: comp,
      uncompressedSize: uncomp,
      nameLen, extraLen,
      name: dec.decode(zip.subarray(p + 30, p + 30 + nameLen)),
      data: zip.subarray(dataStart, dataStart + comp),
    });
    p = dataStart + comp;
  }
  const centralStart = p;
  const centrals = [];
  while (p + 46 <= zip.length && v.getUint32(p, true) === 0x02014b50) {
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
    centrals.push({
      offset: p,
      versionMadeBy: v.getUint16(p + 4, true),
      versionNeeded: v.getUint16(p + 6, true),
      flags: v.getUint16(p + 8, true),
      method: v.getUint16(p + 10, true),
      time: v.getUint16(p + 12, true), day: v.getUint16(p + 14, true),
      crc: v.getUint32(p + 16, true),
      compressedSize: v.getUint32(p + 20, true), uncompressedSize: v.getUint32(p + 24, true),
      nameLen, extraLen, commentLen,
      localOffset: v.getUint32(p + 42, true),
      name: dec.decode(zip.subarray(p + 46, p + 46 + nameLen)),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  const eocd = {
    offset: p,
    sig: v.getUint32(p, true),
    diskEntries: v.getUint16(p + 8, true), totalEntries: v.getUint16(p + 10, true),
    centralSize: v.getUint32(p + 12, true), centralOffset: v.getUint32(p + 16, true),
    commentLen: v.getUint16(p + 20, true),
  };
  return { locals, centrals, centralStart, eocd, total: zip.length };
}

const hex = (n) => '0x' + n.toString(16).padStart(8, '0');
const FIX = new URL('../../tests/fixtures/examples/zip-create/', import.meta.url);
const fixtureNames = ['notes.txt', 'data.csv', 'bytes.bin'];
const inputs = [];
for (const n of fixtureNames) inputs.push(new Uint8Array(await readFile(new URL(n, FIX))));

// Fixed clock: 2026-01-02 03:04:06 local. Only difference vs a live browser
// run is the wall-clock moment encoded in the DOS timestamp fields.
const NOW = new Date(2026, 0, 2, 3, 4, 6);
const names = entryNames(fixtureNames);
const zip = createZipArchive(inputs.map((data, i) => ({ filename: names[i], data })), NOW);
await writeFile(new URL('worked-example.zip', import.meta.url), zip);
const parsed = parse(zip);

const report = {
  inputs: fixtureNames.map((n, i) => ({ name: n, size: inputs[i].byteLength, crc: hex(crc32(inputs[i])) })),
  entryNames: names,
  archiveSize: zip.length,
  locals: parsed.locals.map((l) => ({
    offset: l.offset, name: l.name, nameBytes: l.nameLen, versionNeeded: l.versionNeeded,
    flags: '0x' + l.flags.toString(16), method: l.method, time: l.time, day: l.day,
    crc: hex(l.crc), compressedSize: l.compressedSize, uncompressedSize: l.uncompressedSize,
    extraLen: l.extraLen, byteEqualToInput: Buffer.compare(l.data, inputs[parsed.locals.indexOf(l)]) === 0,
    crcRecomputedMatches: crc32(l.data) === l.crc,
  })),
  centrals: parsed.centrals.map((c) => ({
    name: c.name, versionMadeBy: c.versionMadeBy, versionNeeded: c.versionNeeded,
    flags: '0x' + c.flags.toString(16), method: c.method, crc: hex(c.crc),
    compressedSize: c.compressedSize, uncompressedSize: c.uncompressedSize,
    extraLen: c.extraLen, commentLen: c.commentLen, localOffset: c.localOffset,
  })),
  centralStart: parsed.centralStart,
  centralSize: parsed.eocd.centralSize,
  eocd: { ...parsed.eocd, sig: hex(parsed.eocd.sig) },
  overheadPerEntry: parsed.locals.map((l) => 30 + l.nameLen + 46 + l.nameLen),
  metaLine: `Bundled 3 file(s) (${zip.length < 1024 ? `${zip.length} B` : `${(zip.length / 1024).toFixed(1)} KB`}).`,
};

// Naming edge cases through the exact files-suite logic.
const edgeRaw = [
  'notes.txt', 'notes.txt', 'notes.txt',
  'folder/notes.txt', 'C:\\docs\\notes.txt',
  'résumé.txt', 'résumé.txt',
  'archive.tar.gz', 'archive.tar.gz',
  'noext', 'noext',
  '', 'a\u0001b.txt', 'trailing/',
];
report.edgeNames = edgeRaw.map((raw, i) => ({ raw: JSON.stringify(raw), sanitized: sanitizeZipFilename(raw) }));
report.edgeEntryNames = entryNames(edgeRaw);
// Archive-name rule from files-suite zip-create branch (verbatim logic).
const archiveNameOf = (v) => String(v || 'archive').trim().replace(/\.zip$/i, '') || 'archive';
report.archiveNames = ['', '   ', 'bundle', 'bundle.zip', 'bundle.ZIP', 'bundle.zip.zip', '  padded.zip  ', 'my archive']
  .map((v) => ({ input: v, filename: `${archiveNameOf(v)}.zip` }));
// Empty file entry: stored, size 0, crc 0.
const emptyZip = createZipArchive([{ filename: 'empty.txt', data: new Uint8Array(0) }], NOW);
const ep = parse(emptyZip);
report.emptyEntry = {
  size: emptyZip.length, method: ep.locals[0].method, crc: hex(ep.locals[0].crc),
  compressedSize: ep.locals[0].compressedSize, uncompressedSize: ep.locals[0].uncompressedSize,
  totalEntries: ep.eocd.totalEntries,
};

console.log(JSON.stringify(report, null, 2));
await writeFile(new URL('probe-report.json', import.meta.url), JSON.stringify(report, null, 2));

// Hard asserts so a mismatch fails loudly.
const assert = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); };
assert(parsed.locals.length === 3 && parsed.centrals.length === 3, '3 entries');
assert(parsed.eocd.totalEntries === 3 && parsed.eocd.diskEntries === 3, 'eocd counts');
assert(parsed.eocd.sig === 0x06054b50 && parsed.eocd.commentLen === 0, 'eocd sig/comment');
assert(parsed.eocd.centralOffset === parsed.centralStart, 'central offset');
assert(parsed.eocd.centralSize === parsed.centrals.reduce((s, c) => s + 46 + c.nameLen, 0), 'central size');
assert(parsed.eocd.offset + 22 === zip.length, 'eocd ends file');
for (let i = 0; i < 3; i++) {
  const l = parsed.locals[i], c = parsed.centrals[i];
  assert(l.method === 0 && c.method === 0, `method 0 entry ${i}`);
  assert(l.versionNeeded === 20 && c.versionMadeBy === 20 && c.versionNeeded === 20, `version 20 entry ${i}`);
  assert(l.flags === 0x0800 && c.flags === 0x0800, `utf8 flag entry ${i}`);
  assert(l.extraLen === 0 && c.extraLen === 0 && c.commentLen === 0, `no extra entry ${i}`);
  assert(l.crc === crc32(inputs[i]) && c.crc === l.crc, `crc entry ${i}`);
  assert(l.compressedSize === inputs[i].byteLength && l.uncompressedSize === inputs[i].byteLength, `sizes entry ${i}`);
  assert(Buffer.compare(l.data, inputs[i]) === 0, `data byte-equal entry ${i}`);
  assert(c.localOffset === l.offset && c.name === l.name, `central link entry ${i}`);
  assert(l.time === parsed.locals[0].time && l.day === parsed.locals[0].day, 'shared timestamp');
}
console.log('PROBE OK');
