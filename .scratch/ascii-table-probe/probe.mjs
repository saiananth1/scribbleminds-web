// Probe replicating the ascii-table branch of src/tools/suite/dev-extras.ts
// (lines 434-443) verbatim, to verify the landing guide's worked rows and
// search claims against the values the UI actually renders.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

function asciiRows(input) {
  const rows = [['Char', 'Dec', 'Hex', 'Oct', 'Binary', 'Name']];
  const q = input.trim().toLowerCase();
  for (let i = 0; i < 128; i += 1) {
    const ch = String.fromCharCode(i);
    const name = i === 32 ? 'SPACE' : i < 32 || i === 127 ? 'CONTROL' : /\p{L}/u.test(ch) ? 'letter' : /\p{N}/u.test(ch) ? 'digit' : 'punctuation/symbol';
    if (q && !`${ch} ${i} ${name}`.toLowerCase().includes(q)) continue;
    rows.push([i < 32 || i === 127 ? '␣' : ch, String(i), `0x${i.toString(16).toUpperCase().padStart(2, '0')}`, `0${i.toString(8)}`, i.toString(2).padStart(8, '0'), name]);
  }
  return { meta: `${rows.length - 1} ASCII character(s).`, rows };
}

const full = asciiRows('');
const byDec = new Map(full.rows.slice(1).map((r) => [Number(r[1]), r]));

const spots = [0, 9, 10, 13, 27, 32, 33, 48, 57, 65, 90, 91, 97, 122, 126, 127];
console.log('SPOT ROWS (exact UI cell strings):');
for (const i of spots) console.log(i, JSON.stringify(byDec.get(i)));

const counts = {};
for (const r of full.rows.slice(1)) counts[r[5]] = (counts[r[5]] ?? 0) + 1;
console.log('\nNAME COUNTS (unfiltered):', JSON.stringify(counts), 'total', full.rows.length - 1);

const queries = ['', '65', '97', 'A', 'a', 'SPACE', 'space', 'CONTROL', 'letter', 'digit', 'punctuation/symbol', '10', '127', '32', '0x41', '41', '0101', '01000001', 'LF', 'DEL', 'NUL', 'TAB', 'é', '128', '@', '!', '0'];
console.log('\nQUERY COUNTS:');
for (const q of queries) {
  const r = asciiRows(q);
  console.log(JSON.stringify(q), '->', r.meta, JSON.stringify(r.rows.slice(1).map((x) => x[1])));
}

// Assertions for the facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(full.rows.length === 129, 'header + 128 rows');
assert(JSON.stringify(byDec.get(65)) === JSON.stringify(['A', '65', '0x41', '0101', '01000001', 'letter']), '65=A');
assert(JSON.stringify(byDec.get(32)) === JSON.stringify([' ', '32', '0x20', '040', '00100000', 'SPACE']), '32=SPACE with blank Char');
assert(JSON.stringify(byDec.get(127)) === JSON.stringify(['␣', '127', '0x7F', '0177', '01111111', 'CONTROL']), '127 row is CONTROL/␣, not DEL');
assert(JSON.stringify(byDec.get(10)) === JSON.stringify(['␣', '10', '0x0A', '012', '00001010', 'CONTROL']), '10 row is CONTROL/␣, not LF');
assert(byDec.get(97)[0] === 'a' && byDec.get(97)[2] === '0x61' && byDec.get(97)[3] === '0141', '97=a');
assert(counts.CONTROL === 33 && counts.SPACE === 1 && counts.letter === 52 && counts.digit === 10 && counts['punctuation/symbol'] === 32, 'category counts');
assert(asciiRows('65').rows.length === 2, 'decimal 65 finds one row');
assert(asciiRows('0x41').rows.length === 1, 'hex 0x41 finds nothing (header only)');
assert(asciiRows('LF').rows.length === 1, 'LF name finds nothing');
assert(asciiRows('DEL').rows.length === 1, 'DEL name finds nothing');
assert(asciiRows('CONTROL').rows.length - 1 === 33, 'CONTROL finds 33');
assert(asciiRows('SPACE').rows.length - 1 === 1, 'SPACE finds 1');
console.log('\nAll spot assertions passed.');

// Fixture: byte-for-byte the unfiltered processor rows (header + 128).
const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'ascii-table');
mkdirSync(fixtureDir, { recursive: true });
writeFileSync(join(fixtureDir, 'full-table.json'), `${JSON.stringify(full.rows, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/ascii-table/full-table.json');
