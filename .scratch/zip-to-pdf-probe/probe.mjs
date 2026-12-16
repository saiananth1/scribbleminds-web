// Probe for zip-to-pdf: builds ZIPs from scratch (stored + deflate entries),
// replays the reader/filter/naming logic of
// src/tools/office/zip-entries.ts + src/tools/definitions/zip-to-pdf/processor.ts
// in Node (zlib inflateRaw stands in for DecompressionStream), and converts
// each convertible entry with the same LibreOffice WASM engine the browser
// tool uses, via the package's Node/server entry point.
// SECURITY: every archive here is created by this script. Nothing untrusted
// is extracted; entries are only read into memory.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createWorkerConverter } from '@matbee/libreoffice-converter/server';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const outDir = path.join(process.cwd(), '.scratch/zip-to-pdf-probe');
mkdirSync(outDir, { recursive: true });

// ---------- own ZIP writer (stored method 0 / deflate method 8) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let crc = 0xffffffff;
  for (const b of buf) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
// entries: { name, data(Buffer), method?:0|8, flags?:number, declared?:number }
function writeZip(entries) {
  const chunks = []; const central = []; let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name);
    const raw = e.data;
    const stored = e.method === 8 ? zlib.deflateRawSync(raw) : raw;
    const crc = crc32(raw);
    const declared = e.declared ?? raw.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800 | (e.flags ?? 0), 6);
    local.writeUInt16LE(e.method ?? 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(e.declared !== undefined ? declared : stored.length, 18);
    local.writeUInt32LE(e.declared !== undefined ? declared : raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, stored);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800 | (e.flags ?? 0), 8);
    cen.writeUInt16LE(e.method ?? 0, 10);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(e.declared !== undefined ? declared : stored.length, 20);
    cen.writeUInt32LE(e.declared !== undefined ? declared : raw.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + stored.length;
  }
  const cenSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...central, end]);
}

// ---------- tiny PNG made by hand (8x8 teal) ----------
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32LE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32LE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function makePng() {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolour
  const scan = Buffer.alloc(8 * (1 + 8 * 3));
  for (let y = 0; y < 8; y += 1) {
    const row = y * 25;
    scan[row] = 0;
    for (let x = 0; x < 8; x += 1) {
      scan[row + 1 + x * 3] = 0; scan[row + 2 + x * 3] = 128; scan[row + 3 + x * 3] = 128;
    }
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- RTF documents (self-authored) ----------
function rtf(heading, lines) {
  const body = lines.map((l) => `\\pard\\fs24 ${l}\\par\\n`).join('');
  return `{\\rtf1\\ansi\\deff0
{\\fonttbl{\\f0 Times New Roman;}{\\f1 Arial;}}
{\\colortbl;\\red0\\green0\\blue0;}
\\paperw12240\\paperh15840\\margl1440\\margr1440\\margt1440\\margb1440
\\pard\\qc\\fs32\\b ${heading}\\b0\\par
${body}}`;
}
const zebraRtf = rtf('Zebra Letter ZIP7782', [
  'ZebraQuokka7782 packed the archive in reverse name order.',
  'Porto7782 is the city named on this letter.',
  'Final zebra line for the zip conversion check.',
]);
const middleRtf = rtf('Middle Slip ZIP7782', [
  'MiddleMarmot7782 travelled in a subfolder.',
  'Lisbon7782 is the city named on this slip.',
]);
const appleRtf = rtf('Apple Notes ZIP7782', [
  'AppleNewt7782 ends the archive despite its name.',
  'Turin7782 is the city named in these notes.',
]);

// ---------- sample archive: order is deliberately NOT alphabetical ----------
const sampleEntries = [
  { name: 'zebra-letter.rtf', data: Buffer.from(zebraRtf) }, // stored
  { name: 'scan.png', data: makePng() },
  { name: 'folder/', data: Buffer.alloc(0) },
  { name: 'folder/middle-slip.rtf', data: Buffer.from(middleRtf) },
  { name: 'apple-notes.rtf', data: Buffer.from(appleRtf), method: 8 }, // deflate
  { name: 'readme.txt', data: Buffer.from('Plain notes. Not a supported document for this tool.\n') },
];
const sampleZip = writeZip(sampleEntries);
const sampleZipPath = path.join(outDir, 'sample.zip');
writeFileSync(sampleZipPath, sampleZip);

// ---------- reader equivalent (zip-entries.ts semantics) ----------
class ZipReadError extends Error { constructor(kind) { super(kind); this.kind = kind; } }
const zipEntryLimit = 20, zipEntryBytes = 10 * 1024 * 1024, zipTotalBytes = 30 * 1024 * 1024;
function readZipEntries(bytes) {
  if (bytes.length < 22) throw new ZipReadError('invalid');
  let eocd = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65579); at -= 1) {
    if (bytes.readUInt32LE(at) === 0x06054b50) { eocd = at; break; }
  }
  if (eocd < 0) throw new ZipReadError('invalid');
  const count = bytes.readUInt16LE(eocd + 10);
  const centralSize = bytes.readUInt32LE(eocd + 12);
  const centralOffset = bytes.readUInt32LE(eocd + 16);
  if (count < 1) throw new ZipReadError('invalid');
  if (count > zipEntryLimit) throw new ZipReadError('too-many');
  if (centralOffset + centralSize > bytes.length) throw new ZipReadError('invalid');
  const meta = [];
  let at = centralOffset;
  for (let i = 0; i < count; i += 1) {
    if (bytes.readUInt32LE(at) !== 0x02014b50) throw new ZipReadError('invalid');
    const flags = bytes.readUInt16LE(at + 8);
    const method = bytes.readUInt16LE(at + 10);
    const compressed = bytes.readUInt32LE(at + 20);
    const uncompressed = bytes.readUInt32LE(at + 24);
    const nameLen = bytes.readUInt16LE(at + 28);
    const extraLen = bytes.readUInt16LE(at + 30);
    const commentLen = bytes.readUInt16LE(at + 32);
    const localOffset = bytes.readUInt32LE(at + 42);
    const name = bytes.subarray(at + 46, at + 46 + nameLen).toString('utf8');
    meta.push({ name, flags, method, compressed, uncompressed, localOffset });
    at += 46 + nameLen + extraLen + commentLen;
  }
  const out = []; let total = 0;
  for (const e of meta) {
    const base = e.name.split('/').pop() ?? '';
    if (!base || e.name.endsWith('/') || base.startsWith('._') || base === '.DS_Store') continue;
    if ((e.flags & 0x1) !== 0) throw new ZipReadError('encrypted');
    if (e.method !== 0 && e.method !== 8) throw new ZipReadError('invalid');
    if (e.uncompressed > zipEntryBytes) throw new ZipReadError('too-large');
    total += e.uncompressed;
    if (total > zipTotalBytes) throw new ZipReadError('too-large');
    const localName = bytes.readUInt16LE(e.localOffset + 26);
    const localExtra = bytes.readUInt16LE(e.localOffset + 28);
    const dataOffset = e.localOffset + 30 + localName + localExtra;
    const raw = bytes.subarray(dataOffset, dataOffset + e.compressed);
    const data = e.method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
    out.push({ filename: base, data });
  }
  return out;
}

// officeInputFor equivalent (convert-office.ts lines 11-33)
const extMap = { doc: 'doc', docx: 'docx', xlsx: 'xlsx', pptx: 'pptx', odt: 'odt', ods: 'ods', odp: 'odp', rtf: 'rtf' };
function officeInputFor(name) {
  const lower = name.toLowerCase();
  for (const ext of Object.keys(extMap)) if (lower.endsWith(`.${ext}`)) return extMap[ext];
  return undefined;
}
// pdfFilename + uniqueName equivalents (convert-office.ts:162, processor.ts:13)
function pdfFilename(name) {
  const stem = name.replace(/\.[^.]*$/, '').trim() || 'document';
  return `${stem}.pdf`;
}
function uniqueName(taken, entryName) {
  const wanted = pdfFilename(entryName);
  if (!taken.has(wanted.toLowerCase())) { taken.add(wanted.toLowerCase()); return wanted; }
  const stem = wanted.replace(/\.pdf$/i, '');
  let i = 2;
  while (taken.has(`${stem}-${i}.pdf`.toLowerCase())) i += 1;
  const name = `${stem}-${i}.pdf`;
  taken.add(name.toLowerCase());
  return name;
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);

async function pdfInfo(buf) {
  const task = getDocument({ data: new Uint8Array(buf), useSystemFonts: true });
  const pdf = await task.promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    pages.push({
      widthPt: Math.round(vp.width * 100) / 100,
      heightPt: Math.round(vp.height * 100) / 100,
      text: content.items.flatMap((it) => ('str' in it && it.str.trim() ? [it.str] : [])).join(' '),
    });
  }
  const n = pdf.numPages;
  await task.destroy().catch(() => {});
  return { numPages: n, pages };
}

const results = { sampleZip: { path: sampleZipPath, bytes: sampleZip.length, sha256_16: sha(sampleZip) } };

async function main() {
  // --- main sample: reader/filter/naming, then real conversion ---
  const entries = readZipEntries(sampleZip);
  const convertible = entries.filter(({ filename }) => officeInputFor(filename));
  const skipped = entries.filter(({ filename }) => !officeInputFor(filename));
  results.sample = {
    centralDirectoryNames: sampleEntries.map((e) => e.name),
    readableEntries: entries.map(({ filename, data }) => ({ filename, bytes: data.length })),
    convertibleInArchiveOrder: convertible.map(({ filename }) => filename),
    skippedInArchiveOrder: skipped.map(({ filename }) => filename),
    skippedWarning: `Skipped ${skipped.length} unsupported ${skipped.length === 1 ? 'file' : 'files'}: ${skipped.map(({ filename }) => filename).join(', ')}. Supported: .doc, .docx, .xlsx, .pptx, .odt, .ods, .odp, .rtf.`,
  };

  const wasmPath = path.join(process.cwd(), 'node_modules/@matbee/libreoffice-converter/wasm');
  const converter = await createWorkerConverter({ wasmPath });
  await converter.initialize();
  const taken = new Set();
  const outputs = [];
  for (const entry of convertible) {
    const input = officeInputFor(entry.filename);
    const isRtf = input === 'rtf';
    const magicOk = isRtf
      ? entry.data.length > 5 && entry.data.subarray(0, 5).toString() === '{\\rtf'
      : entry.data.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    if (!magicOk) { outputs.push({ entry: entry.filename, skippedByConverter: 'invalid-magic' }); continue; }
    const res = await converter.convert(new Uint8Array(entry.data), { outputFormat: 'pdf', inputFormat: input }, entry.filename);
    const filename = uniqueName(taken, entry.filename);
    const filePath = path.join(outDir, filename);
    writeFileSync(filePath, res.data);
    const info = await pdfInfo(res.data);
    outputs.push({
      entry: entry.filename,
      inputFormat: input,
      outputFilename: filename,
      bytes: res.data.length,
      sha256_16: sha(res.data),
      pdfMagic: Buffer.from(res.data.subarray(0, 5)).toString(),
      numPages: info.numPages,
      pages: info.pages,
    });
  }
  results.sample.outputs = outputs;
  await converter.destroy().catch(() => {});

  // --- naming probe: duplicate basenames in different folders ---
  const dupZip = writeZip([
    { name: 'a/same.rtf', data: Buffer.from(middleRtf) },
    { name: 'b/same.rtf', data: Buffer.from(middleRtf) },
    { name: 'c/SAME.RTF', data: Buffer.from(middleRtf) },
  ]);
  const dupEntries = readZipEntries(dupZip);
  const taken2 = new Set();
  results.duplicateNaming = dupEntries.map(({ filename }) => uniqueName(taken2, filename));

  // --- refusal probes (reader kinds; processor maps to definition copy) ---
  const refusals = {};
  const tryRead = (label, buf) => {
    try { const e = readZipEntries(buf); refusals[label] = { ok: true, entries: e.map((x) => x.filename) }; }
    catch (err) { refusals[label] = { ok: false, kind: err.kind }; }
  };
  tryRead('emptyZip (0 entries)', writeZip([]));
  tryRead('unsupportedOnly (txt+png)', writeZip([
    { name: 'readme.txt', data: Buffer.from('hello\n') },
    { name: 'scan.png', data: makePng() },
  ]));
  tryRead('encryptedFlag', writeZip([{ name: 'secret.rtf', data: Buffer.from(zebraRtf), flags: 0x1 }]));
  tryRead('tooMany (21 entries)', writeZip(Array.from({ length: 21 }, (_, i) => ({ name: `f${i}.txt`, data: Buffer.from('x') }))));
  tryRead('tooLargeDeclared (11MiB declared, tiny data)', writeZip([{ name: 'huge.rtf', data: Buffer.from('{\\rtf tiny}'), declared: 11 * 1024 * 1024 }]));
  tryRead('notAZip', Buffer.from('definitely not a zip archive at all, padded past 22 bytes'));
  results.refusals = refusals;

  writeFileSync(path.join(outDir, 'probe-results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error('PROBE FAILED', err);
  writeFileSync(path.join(outDir, 'probe-failure.txt'), String(err && err.stack || err));
  process.exit(1);
});
