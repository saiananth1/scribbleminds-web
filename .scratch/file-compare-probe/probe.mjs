// Probe for file-compare (src/tools/suite/files-suite.ts, slug === 'file-compare').
//
// Equivalence: formatBytes, sha256Hex, the first-difference loop, the
// identical condition, meta/rows construction and the two error strings are
// copied verbatim from files-suite.ts lines 5-11, 38-41 and 201-227.
// Browser File objects are replaced by { name, size, bytes } records; the
// hash uses Node's global Web Crypto crypto.subtle.digest('SHA-256', ...),
// the same API and algorithm the processor uses, so hex digests match.
// Node >= 19 exposes crypto.subtle globally.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 100 * 1024 * 1024;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Verbatim branch logic, with File -> { name, size, bytes: Uint8Array }.
async function compareFiles(files) {
  if (files.length < 2) throw new Error('Select two files to compare.');
  const [a, b] = files;
  if (a.size > MAX_BYTES || b.size > MAX_BYTES) throw new Error('Each file must be 100 MB or smaller.');
  const bufA = a.bytes.buffer.slice(a.bytes.byteOffset, a.bytes.byteOffset + a.bytes.byteLength);
  const bufB = b.bytes.buffer.slice(b.bytes.byteOffset, b.bytes.byteOffset + b.bytes.byteLength);
  const [hashA, hashB] = await Promise.all([sha256Hex(bufA), sha256Hex(bufB)]);
  const bytesA = new Uint8Array(bufA);
  const bytesB = new Uint8Array(bufB);
  let firstDiff = -1;
  const minLen = Math.min(bytesA.length, bytesB.length);
  for (let i = 0; i < minLen; i += 1) {
    if (bytesA[i] !== bytesB[i]) {
      firstDiff = i;
      break;
    }
  }
  const identical = hashA === hashB && a.size === b.size;
  return {
    meta: identical ? 'Files are byte-for-byte identical.' : 'Files differ.',
    rows: [
      ['Attribute', a.name, b.name],
      ['Size', `${a.size.toLocaleString()} B (${formatBytes(a.size)})`, `${b.size.toLocaleString()} B (${formatBytes(b.size)})`],
      ['SHA-256', hashA, hashB],
      ['Result', identical ? 'Identical' : firstDiff >= 0 ? `First byte diff at offset ${firstDiff}` : `Length differs at byte ${minLen}`, ''],
    ],
  };
}

const enc = new TextEncoder();
const rec = (name, data) => {
  const bytes = typeof data === 'string' ? enc.encode(data) : data;
  return { name, size: bytes.length, bytes };
};

const fixDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'file-compare');
async function fixture(name) {
  const bytes = new Uint8Array(await readFile(path.join(fixDir, name)));
  return { name, size: bytes.length, bytes };
}

async function show(label, files) {
  console.log(`\n=== ${label} ===`);
  try {
    const out = await compareFiles(files);
    console.log(`meta: ${JSON.stringify(out.meta)}`);
    for (const row of out.rows) console.log(`row: ${JSON.stringify(row)}`);
    return out;
  } catch (e) {
    console.log(`error: ${JSON.stringify(e.message)}`);
    return null;
  }
}

// Fixture cases (the same files the Playwright spec replays).
await show('differ-a vs differ-b (one byte changed: replicas 3 -> 4)', [await fixture('differ-a.txt'), await fixture('differ-b.txt')]);
await show('copy-one vs copy-two (identical bytes, different names)', [await fixture('copy-one.txt'), await fixture('copy-two.txt')]);
await show('trailing-a (ends LF) vs trailing-b (no final LF)', [await fixture('trailing-a.txt'), await fixture('trailing-b.txt')]);
await show('crlf-a (CRLF) vs crlf-b (LF)', [await fixture('crlf-a.txt'), await fixture('crlf-b.txt')]);
await show('empty-a vs empty-b (both 0 bytes)', [await fixture('empty-a.txt'), await fixture('empty-b.txt')]);
await show('empty-a vs nonempty (empty vs non-empty)', [await fixture('empty-a.txt'), await fixture('nonempty.txt')]);
await show('nonempty vs empty-a (reverse order)', [await fixture('nonempty.txt'), await fixture('empty-a.txt')]);

// Synthetic cases pinning the rules the landing text states.
await show('line added at end (prefix)', [rec('a.txt', 'alpha\nbeta\n'), rec('b.txt', 'alpha\nbeta\ngamma\n')]);
await show('line removed from middle', [rec('a.txt', 'a\nb\nc\n'), rec('b.txt', 'a\nc\n')]);
await show('one line changed (word change is one byte offset, no line diff)', [rec('a.txt', 'one\ntwo\nthree\n'), rec('b.txt', 'one\n2\nthree\n')]);
await show('trailing newline only, reversed', [rec('a.txt', 'alpha\nbeta'), rec('b.txt', 'alpha\nbeta\n')]);
await show('same content, same name', [rec('same.txt', 'x\n'), rec('same.txt', 'x\n')]);
await show('different content, same name', [rec('same.txt', 'x\n'), rec('same.txt', 'y\n')]);
await show('binary bytes differ at last byte', [rec('a.bin', new Uint8Array([0, 1, 2, 255])), rec('b.bin', new Uint8Array([0, 1, 2, 254]))]);
await show('binary identical (no decoding)', [rec('a.bin', new Uint8Array([0, 159, 146, 150])), rec('b.bin', new Uint8Array([0, 159, 146, 150]))]);
await show('utf8 multibyte: cafe-acute vs cafe', [rec('a.txt', 'café\n'), rec('b.txt', 'cafe\n')]);
await show('CRLF vs LF single line', [rec('a.txt', 'alpha\r\n'), rec('b.txt', 'alpha\n')]);
await show('case differs only', [rec('a.txt', 'Alpha\n'), rec('b.txt', 'alpha\n')]);
await show('extra trailing space', [rec('a.txt', 'alpha\n'), rec('b.txt', 'alpha \n')]);
await show('tab vs spaces', [rec('a.txt', '\talpha\n'), rec('b.txt', '    alpha\n')]);

// formatBytes boundaries, verbatim function.
console.log('\n=== formatBytes boundaries ===');
for (const n of [0, 1, 1023, 1024, 1536, 1048575, 1048576, 104857600]) {
  console.log(`${n} -> ${formatBytes(n)}`);
}

// Errors and first-two-only rule (destructuring [a, b]).
await show('zero files', []);
await show('one file', [rec('only.txt', 'alpha\n')]);
await show('three files (only first two compared)', [rec('a.txt', 'x\n'), rec('b.txt', 'x\n'), rec('c.txt', 'completely different\n')]);

console.log('\n=== size-limit predicate (no allocation) ===');
const over = MAX_BYTES + 1;
console.log(`MAX_BYTES=${MAX_BYTES}`);
console.log(`size ${MAX_BYTES} allowed: ${!(MAX_BYTES > MAX_BYTES)}`);
console.log(`size ${over} refused: ${over > MAX_BYTES} -> "Each file must be 100 MB or smaller."`);
