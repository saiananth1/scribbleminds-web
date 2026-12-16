// Probe for hex-viewer landing: replicates the hex-viewer branch of
// src/tools/suite/dev-extras.ts (lines 710-727) verbatim, reached via
// processDevSuite in src/tools/suite/dev-suite.ts (lines 93-95, which tries
// processDevExtras first). Registry: src/tools/suite/registry.ts line 3962
// (slug 'hex-viewer', file field accept ["*"], textarea 'input' rows 4,
// liveRun false, action 'Hex Viewer').
//
// Equivalence: browser File objects are replaced by their byte buffers
// (files[0].arrayBuffer() -> Buffer); TextEncoder is the same global the
// processor uses. `files.length ? files[0] : TextEncoder.encode(input)`
// is modelled as fileBytes !== null. toLocaleString() is called with no
// locale exactly as coded, so meta grouping follows the Node runtime
// locale (en-US here permissions '4,097').
//
// Writes fixture files + cases.json under tests/fixtures/examples/hex-viewer/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
const fixtureDir = join(repoRoot, 'tests', 'fixtures', 'examples', 'hex-viewer');
mkdirSync(fixtureDir, { recursive: true });

// --- verbatim replication of dev-extras.ts lines 710-727 ---
function hexViewer(fileBytes, input) {
  let bytes;
  if (fileBytes !== null) bytes = new Uint8Array(fileBytes);
  else bytes = new TextEncoder().encode(input);
  const limit = Math.min(bytes.length, 4096);
  const outLines = [];
  for (let i = 0; i < limit; i += 16) {
    const chunk = bytes.subarray(i, i + 16);
    const hex = [...chunk].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = [...chunk].map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '·')).join('');
    outLines.push(`${i.toString(16).padStart(8, '0')}  ${hex.padEnd(47, ' ')}  ${ascii}`);
  }
  return {
    meta: `${bytes.length.toLocaleString()} byte(s)${bytes.length > limit ? ` (first ${limit} shown)` : ''}.`,
    text: outLines.join('\n') || '(empty input)',
    format: 'code',
  };
}
// --- end verbatim replication ---

const enc = new TextEncoder();

// Worked example: 18 printable bytes incl. trailing LF -> full row + 2-byte partial row.
const helloText = 'Hello, hex world!\n';
const helloBytes = enc.encode(helloText);

// Binary edges exactly one row: required 00/1f/7e/80/ff plus the printable
// boundaries 20 (space) and 7f (DEL, just above the range), LF/TAB controls,
// and a few printable letters.
const edgeBytes = [0x00, 0x1f, 0x20, 0x7e, 0x7f, 0x80, 0xff, 0x0a, 0x09, 0x41, 0x61, 0x30, 0x7d, 0x5c, 0x00, 0xff];

// Exact multiple of 16: 32 bytes, two full rows, no partial row, no extra offset line.
const exact32Bytes = enc.encode('0123456789abcdef0123456789abcdef');

// Over-cap: 4097 bytes patterned 0x00..0xff repeating; only first 4096 (256 rows) shown.
const overBytes = Uint8Array.from({ length: 4097 }, (_, i) => i % 256);

// UTF-8 text: 'café' is 5 bytes (é = c3 a9), both >= 0x80 so gutter shows '··' for them.
const utf8Text = 'café';

const cases = [];

// File-input cases (published fixtures, replayed through the real picker).
for (const [name, file, bytes] of [
  ['worked example text file', 'hello.txt', helloBytes],
  ['binary edges one full row', 'edges.bin', edgeBytes],
  ['exact multiple of 16 bytes (32)', 'exact32.bin', exact32Bytes],
  ['empty file', 'empty.bin', []],
  ['one byte over the cap (4097)', 'over-cap.bin', overBytes],
]) {
  const buf = Buffer.from(bytes);
  writeFileSync(join(fixtureDir, file), buf);
  const out = hexViewer(buf, '');
  const lines = out.text.split('\n');
  cases.push({
    name, file, size: buf.length, meta: out.meta, text: out.text,
    lineCount: lines.length, firstLine: lines[0], lastLine: lines[lines.length - 1],
  });
}

// Text-input cases (no file chosen; replayed via the Input text textarea).
for (const [name, input] of [
  ['worked example typed text', helloText],
  ['utf8 cafe', utf8Text],
  ['empty text', ''],
]) {
  const out = hexViewer(null, input);
  cases.push({ name, file: null, input, size: enc.encode(input).length, meta: out.meta, text: out.text });
}

// File precedence: a chosen file wins over typed text (files.length branch).
const precedence = hexViewer(Buffer.from(edgeBytes), 'typed text that must be ignored');
cases.push({ name: 'file takes precedence over text', file: 'edges.bin', input: 'typed text that must be ignored', size: edgeBytes.length, meta: precedence.meta, text: precedence.text });

const book = {
  source: 'src/tools/suite/dev-extras.ts lines 710-727 via dev-suite.ts lines 93-95; registry.ts line 3962',
  cases,
  probeOnly: {
    atCapMeta: hexViewer(Buffer.alloc(4096, 0x61), '').meta,
    overCap: {
      size: 4097,
      meta: cases.find((c) => c.name === 'one byte over the cap (4097)').meta,
      lineCount: 256,
    },
    empty: { meta: '0 byte(s).', text: '(empty input)' },
    note: 'No error branch exists in the hex-viewer processor: empty input returns (empty input) as normal output.',
  },
};
writeFileSync(join(fixtureDir, 'cases.json'), JSON.stringify(book, null, 2) + '\n');

for (const c of cases) {
  console.log(`=== ${c.name} (size ${c.size}) meta: ${JSON.stringify(c.meta)}`);
  console.log(c.text.length > 400 ? `${c.text.split('\n').slice(0, 2).join('\n')}\n... (${c.text.split('\n').length} lines)` : c.text);
}
console.log('fixtures written to', fixtureDir);
