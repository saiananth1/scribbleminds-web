// Verbatim port of the line-counter branch in
// src/tools/suite/text-extras.ts (lines array built at line 12, branch at 58-61):
//   const input = String(values.input || '');
//   const lines = input ? input.split(/\r?\n/) : [];
//   const nonEmpty = lines.filter((l) => l.trim() !== '').length;
//   meta: `${lines.length} line(s)`
//   rows: [['Metric','Count'], ['Total lines', ...], ['Non-empty lines', ...],
//          ['Empty lines', ...], ['Longest line (chars)', String(lines.reduce((m,l)=>Math.max(m,l.length),0))]]
// Hand-written expectations below are asserted against this port; the fixture
// is then written from the port output so spec and probe cannot drift apart.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

function processLineCounter(input) {
  const lines = input ? input.split(/\r?\n/) : [];
  const nonEmpty = lines.filter((l) => l.trim() !== '').length;
  return {
    meta: `${lines.length} line(s)`,
    rows: [
      ['Metric', 'Count'],
      ['Total lines', String(lines.length)],
      ['Non-empty lines', String(nonEmpty)],
      ['Empty lines', String(lines.length - nonEmpty)],
      ['Longest line (chars)', String(lines.reduce((m, l) => Math.max(m, l.length), 0))],
    ],
  };
}

function rows(total, nonEmpty, empty, longest) {
  return [
    ['Metric', 'Count'],
    ['Total lines', String(total)],
    ['Non-empty lines', String(nonEmpty)],
    ['Empty lines', String(empty)],
    ['Longest line (chars)', String(longest)],
  ];
}

// live: true means the input is LF-only / browser-safe and is replayed through
// the textarea in the spec. CRLF and lone-CR cases are function-level only:
// a browser textarea normalises line endings, so they are not replayed live.
const DEFS = [
  { name: 'single-line-no-newline', input: 'hello', live: true, total: 1, nonEmpty: 1, empty: 0, longest: 5 },
  { name: 'single-line-trailing-newline', input: 'hello\n', live: true, total: 2, nonEmpty: 1, empty: 1, longest: 5 },
  { name: 'two-trailing-newlines', input: 'hello\n\n', live: true, total: 3, nonEmpty: 1, empty: 2, longest: 5 },
  { name: 'blank-line-mid-text', input: 'alpha\n\nbeta', live: true, total: 3, nonEmpty: 2, empty: 1, longest: 5 },
  { name: 'whitespace-only-lines', input: 'alpha\n   \n\t\nbeta', live: true, total: 4, nonEmpty: 2, empty: 2, longest: 5 },
  { name: 'whitespace-only-single-line', input: '   ', live: true, total: 1, nonEmpty: 0, empty: 1, longest: 3 },
  {
    name: 'crlf-trailing',
    input: 'alpha\r\nbeta\r\n',
    live: false,
    total: 3, nonEmpty: 2, empty: 1, longest: 5,
    note: 'Function-level only: split(/\\r?\\n/) consumes the \\r, so longest is 5 not 6, and the final empty segment counts. A browser textarea normalises CRLF to LF before the processor sees it.',
  },
  {
    name: 'crlf-no-trailing',
    input: 'alpha\r\nbeta',
    live: false,
    total: 2, nonEmpty: 2, empty: 0, longest: 5,
    note: 'Function-level only: CRLF is one break and no \\r is left on the lines.',
  },
  {
    name: 'lone-cr-not-a-break',
    input: 'alpha\rbeta',
    live: false,
    total: 1, nonEmpty: 1, empty: 0, longest: 10,
    note: 'Function-level only: a lone \\r does not split (pattern is \\r?\\n), so this is one line of UTF-16 length 10.',
  },
  { name: 'longest-line-tie', input: 'abcd\nwxyz\nab', live: true, total: 3, nonEmpty: 3, empty: 0, longest: 4 },
  { name: 'astral-emoji-line', input: '🎉🎉\nab', live: true, total: 2, nonEmpty: 2, empty: 0, longest: 4 },
  { name: 'tabbed-line', input: '\tindented\nplain', live: true, total: 2, nonEmpty: 2, empty: 0, longest: 9 },
  { name: 'empty', input: '', live: true, total: 0, nonEmpty: 0, empty: 0, longest: 0 },
  { name: 'only-newlines', input: '\n\n\n', live: true, total: 4, nonEmpty: 0, empty: 4, longest: 0 },
  { name: 'long-short-mix', input: 'a\nabcdefghij\nxy', live: true, total: 3, nonEmpty: 3, empty: 0, longest: 10 },
  {
    name: 'worked-example',
    input: 'Buy milk\nBuy eggs\n\nBuy bread and butter\n   \nBuy tea',
    live: true, total: 6, nonEmpty: 4, empty: 2, longest: 20,
  },
  {
    name: 'worked-example-trailing-newline',
    input: 'Buy milk\nBuy eggs\n\nBuy bread and butter\n   \nBuy tea\n',
    live: true, total: 7, nonEmpty: 4, empty: 3, longest: 20,
  },
  { name: 'combining-vs-precomposed', input: 'café\ncafé', live: true, total: 2, nonEmpty: 2, empty: 0, longest: 5 },
];

const fixture = [];
for (const def of DEFS) {
  const out = processLineCounter(def.input);
  assert.equal(out.meta, `${def.total} line(s)`, `${def.name} meta`);
  assert.deepEqual(out.rows, rows(def.total, def.nonEmpty, def.empty, def.longest), `${def.name} rows`);
  const entry = { name: def.name, input: def.input, live: def.live, meta: out.meta, rows: out.rows };
  if (def.note) entry.note = def.note;
  fixture.push(entry);
  console.log(`${def.name}: meta=${JSON.stringify(out.meta)} rows=${JSON.stringify(out.rows.slice(1))} live=${def.live}`);
}

// Extra length-unit exposure (not extra fixture rows): UTF-16 .length drives
// the Longest row, so an astral character counts 2 and e+combining-acute
// counts 2 while precomposed é counts 1.
assert.equal('🎉'.length, 2);
assert.equal('🎉🎉'.length, 4);
assert.equal([...'🎉🎉'].length, 2);
assert.equal('café'.length, 4);
assert.equal('café'.length, 5);
console.log('length units: "🎉".length=2 (code points=1), "🎉🎉".length=4 (code points=2), precomposed café=4, decomposed cafe+U+0301=5');
// Tie exposure: only the maximum length is returned, so first-vs-last tie
// cannot be observed from the output at all.
assert.equal(processLineCounter('abcd\nwxyz').rows.at(-1)[1], '4');
assert.equal(processLineCounter('wxyz\nabcd').rows.at(-1)[1], '4');
console.log('tie: both orders give Longest line (chars)=4; the row carries no text or line number');

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/line-counter/cases.json', import.meta.url));
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
console.log(`wrote ${fixture.length} cases to ${outPath}`);
