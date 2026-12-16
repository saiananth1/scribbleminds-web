// Probe for the duplicate-files landing guide.
//
// Replicates src/tools/suite/files-extras.ts verbatim for slug
// 'duplicate-files':
//   - formatBytes (lines 4-8)
//   - sha256Hex (lines 45-48): crypto.subtle.digest('SHA-256', buffer) over
//     the file's ENTIRE ArrayBuffer, hex-encoded lowercase, no prefix/slice.
//   - the no-files guard (lines 156-158): 'Choose at least one file first.'
//   - the duplicate-files branch (lines 201-217): Promise.all over files,
//     group by full SHA-256 hex in a Map, keep groups with length > 1,
//     wasted = sum(size * (copies - 1)), rows header
//     ['SHA-256 (short)', 'Copies', 'Each', 'Files'] with hash.slice(0, 12)
//     + '…', fallback rows [['Result', 'All files are unique by SHA-256.']].
//
// There is NO size pre-filter in this code: unlike many duplicate finders
// that group by size first and hash only same-size candidates, every file
// is read in full (await f.arrayBuffer()) and hashed, whatever its size.
// Equivalence: Node's global crypto.subtle.digest('SHA-256', ...) computes
// the same FIPS 180-4 SHA-256 over the same bytes as the browser WebCrypto
// API, and the ported JS keeps identical semantics (Map insertion order,
// Promise.all completion order, toFixed rounding in formatBytes). The probe
// keeps the processor's Promise.all shape, so group/name order below is the
// completion order Node produced — and it is NOT always selection order:
// in the two-groups case the Y group finished first and its X-file names
// came back reversed (group-x-2 before group-x-1). The processor never
// sorts, so neither group order nor name order inside a Files cell is
// guaranteed; the spec therefore compares rows order-insensitively while
// keeping meta, hashes, counts, sizes and membership exact.
//
// Writes tests/fixtures/examples/duplicate-files/cases.json for the spec.
// The 1 MiB case is probe-only (printed, not written) to keep the fixture
// JSON small; its formatting rule is already covered by the B/KB boundary
// case that is replayed live.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const fixtureDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'duplicate-files');

// --- verbatim ports from files-extras.ts ---
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function processDuplicateFiles(files) {
  // lines 156-158 (guard shared with sibling file tools)
  if (!files.length) throw new Error('Choose at least one file first.');

  // lines 201-217 verbatim (File shim exposes name/size/arrayBuffer)
  const byHash = new Map();
  await Promise.all(files.map(async (f) => {
    const hash = await sha256Hex(await f.arrayBuffer());
    const group = byHash.get(hash) ?? [];
    group.push(f);
    byHash.set(hash, group);
  }));
  const groups = [...byHash.entries()].filter(([, g]) => g.length > 1);
  const wasted = groups.reduce((s, [, g]) => s + g[0].size * (g.length - 1), 0);
  const rows = [['SHA-256 (short)', 'Copies', 'Each', 'Files']];
  for (const [hash, group] of groups) rows.push([hash.slice(0, 12) + '…', String(group.length), formatBytes(group[0].size), group.map((f) => f.name).join(', ')]);
  return {
    meta: groups.length ? `${groups.length} duplicate group(s) — ${formatBytes(wasted)} reclaimable by deleting extra copies.` : 'No byte-identical duplicates found.',
    rows: rows.length > 1 ? rows : [['Result', 'All files are unique by SHA-256.']],
  };
}
// --- end verbatim ---

function shim(name, bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes);
  return {
    name,
    size: buf.byteLength,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
}

const PAYLOAD_X = 'Duplicate payload line one.\nLine two stays the same.\n';
// Same byte length as PAYLOAD_X, one byte different ('e' -> 'f' in "same").
const PAYLOAD_X_SAMESIZE = 'Duplicate payload line one.\nLine two stays the samf.\n';
const PAYLOAD_Y = 'A different second-group payload.\nSecond group line.\n';
const PAYLOAD_KB = 'k'.repeat(2048);

console.log('payload sizes:', {
  X: Buffer.byteLength(PAYLOAD_X),
  X_SAMESIZE: Buffer.byteLength(PAYLOAD_X_SAMESIZE),
  Y: Buffer.byteLength(PAYLOAD_Y),
  KB: Buffer.byteLength(PAYLOAD_KB),
});
console.log('X vs X_SAMESIZE same length:', Buffer.byteLength(PAYLOAD_X) === Buffer.byteLength(PAYLOAD_X_SAMESIZE));

const invoiceA = readFileSync(path.join(fixtureDir, 'invoice-a.txt'));
const invoiceB = readFileSync(path.join(fixtureDir, 'invoice-b.txt'));
const invoiceOther = readFileSync(path.join(fixtureDir, 'invoice-other.txt'));
console.log('fixture sizes:', invoiceA.length, invoiceB.length, invoiceOther.length);
console.log('fixture a==b bytes:', invoiceA.equals(invoiceB), '| a vs other same length:', invoiceA.length === invoiceOther.length, '| a equals other:', invoiceA.equals(invoiceOther));

const workedFiles = [
  { name: 'invoice-a.txt', text: invoiceA.toString('utf8') },
  { name: 'invoice-b.txt', text: invoiceB.toString('utf8') },
  { name: 'invoice-other.txt', text: invoiceOther.toString('utf8') },
];

const cases = [
  { name: 'worked example fixture set', files: workedFiles },
  {
    name: 'identical content different names',
    files: [
      { name: 'memo-original.txt', text: PAYLOAD_X },
      { name: 'memo-copy.txt', text: PAYLOAD_X },
    ],
  },
  {
    name: 'same size different content',
    files: [
      { name: 'memo-a.txt', text: PAYLOAD_X },
      { name: 'memo-b.txt', text: PAYLOAD_X_SAMESIZE },
    ],
  },
  {
    name: 'same name different content',
    files: [
      { name: 'memo.txt', text: PAYLOAD_X },
      { name: 'memo.txt', text: PAYLOAD_Y },
    ],
  },
  {
    name: 'two empty files',
    files: [
      { name: 'empty-a.txt', text: '' },
      { name: 'empty-b.txt', text: '' },
    ],
  },
  {
    name: 'three identical copies',
    files: [
      { name: 'triple-1.txt', text: PAYLOAD_X },
      { name: 'triple-2.txt', text: PAYLOAD_X },
      { name: 'triple-3.txt', text: PAYLOAD_X },
    ],
  },
  {
    name: 'single file',
    files: [{ name: 'only.txt', text: PAYLOAD_X }],
  },
  {
    name: 'two duplicate groups',
    files: [
      { name: 'group-x-1.txt', text: PAYLOAD_X },
      { name: 'group-y-1.txt', text: PAYLOAD_Y },
      { name: 'group-x-2.txt', text: PAYLOAD_X },
      { name: 'group-y-2.txt', text: PAYLOAD_Y },
    ],
  },
  {
    name: 'kilobyte-sized duplicate pair',
    files: [
      { name: 'big-a.bin', text: PAYLOAD_KB },
      { name: 'big-b.bin', text: PAYLOAD_KB },
    ],
  },
  { name: 'no files', files: [] },
];

const out = [];
for (const entry of cases) {
  const shims = entry.files.map((f) => shim(f.name, f.text));
  try {
    const result = await processDuplicateFiles(shims);
    out.push({ name: entry.name, files: entry.files, meta: result.meta, rows: result.rows });
    console.log('\n###', entry.name);
    console.log('meta:', result.meta);
    console.log('rows:', JSON.stringify(result.rows));
  } catch (err) {
    out.push({ name: entry.name, files: entry.files, error: err.message });
    console.log('\n###', entry.name);
    console.log('error:', err.message);
  }
}

// Probe-only: MB formatting boundary (1 MiB identical pair).
{
  const mb = new Uint8Array(1024 * 1024).fill(0x61);
  const result = await processDuplicateFiles([shim('mb-a.bin', mb), shim('mb-b.bin', mb)]);
  console.log('\n### probe-only megabyte-sized duplicate pair');
  console.log('meta:', result.meta);
  console.log('rows:', JSON.stringify(result.rows));
}

writeFileSync(path.join(fixtureDir, 'cases.json'), JSON.stringify({ cases: out }, null, 2) + '\n');
console.log('\nwrote cases.json with', out.length, 'cases');
