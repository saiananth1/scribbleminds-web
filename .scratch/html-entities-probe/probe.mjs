// Probe for the html-entities tool (src/tools/suite/dev-suite.ts, lines
// 150-164; registry entry src/tools/suite/registry.ts lines 805-822).
//
// ENCODE is pure string replacement, replicated verbatim below, so the Node
// replica is byte-identical to the browser:
//   input.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
//        .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
// Ampersand is replaced FIRST, then the others, in that order. No other
// character (including non-ASCII) is touched, and there is no error path.
//
// DECODE in the browser is exactly:
//   const textarea = document.createElement('textarea');
//   textarea.innerHTML = input;
//   return { text: textarea.value };
// i.e. the browser's own HTML parser consumes character references in
// textarea (RCDATA) content and textarea.value reads the resulting text.
// There is no entity table in our code. Node has no DOM textarea, so below
// is a port of the HTML standard's character-reference consumption for the
// cases in the fixture: named references (longest match, including the
// legacy names that also work without a semicolon), decimal and hex numeric
// references (semicolon optional), and the standard numeric repairs
// (0, surrogates and values above U+10FFFF become U+FFFD; C1 values
// 0x80-0x9F are remapped through the Windows-1252 table). In RCDATA, tags
// other than the textarea end tag are literal text, so the port copies them.
//
// Known divergences between this port and a real textarea (NONE of these
// inputs are in the fixture, and none are claimed in the landing guide):
//   - a literal "</textarea>" in the decode input interacts with the
//     textarea end-tag rules of the fragment parser; the port does not
//     model end tags at all;
//   - a leading line feed and CR/CRLF line endings are normalised by the
//     browser's input stream before tokenisation; the port does not
//     normalise, so the fixture avoids CR and leading-LF decode inputs;
//   - the port's named table covers only the names used in the fixture
//     plus a common set; a browser resolves its full standard table.
//
// Writes tests/fixtures/examples/html-entities/cases.json with the replica
// outputs; tests/html-entities-landing.spec.ts replays those cases through
// the real controls.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// --- Encode: verbatim from dev-suite.ts ------------------------------------
function encodeEntities(input) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- Decode port: HTML character-reference consumption (RCDATA) ------------
// Named references recognised by the port (name without the surrounding
// & and ; form; the browser's own table is far larger).
const NAMED = {
  amp: '\u0026', AMP: '\u0026',
  lt: '\u003C', LT: '\u003C',
  gt: '\u003E', GT: '\u003E',
  quot: '\u0022', QUOT: '\u0022',
  apos: '\u0027',
  nbsp: '\u00A0',
  copy: '\u00A9', COPY: '\u00A9',
  reg: '\u00AE', trade: '\u2122',
  hellip: '\u2026', mdash: '\u2014', ndash: '\u2013',
  eacute: '\u00E9', Eacute: '\u00C9',
  euro: '\u20AC', pound: '\u00A3', yen: '\u00A5', cent: '\u00A2',
  sect: '\u00A7', para: '\u00B6', laquo: '\u00AB', raquo: '\u00BB',
  middot: '\u00B7', deg: '\u00B0', plusmn: '\u00B1', times: '\u00D7', divide: '\u00F7',
  not: '\u00AC', notin: '\u2209',
  infin: '\u221E', ne: '\u2260', le: '\u2264', ge: '\u2265',
  rarr: '\u2192', larr: '\u2190', uarr: '\u2191', darr: '\u2193', harr: '\u2194',
  hearts: '\u2665', spades: '\u2660', clubs: '\u2663', diams: '\u2666',
  fjlig: 'fj',
  Tab: '\t', NewLine: '\n',
};
// Legacy names that browsers also resolve WITHOUT the trailing semicolon.
const LEGACY_NO_SEMICOLON = new Set([
  'amp', 'AMP', 'lt', 'LT', 'gt', 'GT', 'quot', 'QUOT',
  'copy', 'COPY', 'nbsp', 'reg', 'not', 'deg',
]);
// Candidate match strings (with-semicolon forms win by length), longest first.
const NAMED_CANDIDATES = [
  ...Object.keys(NAMED).map((name) => [name + ';', NAMED[name]]),
  ...Object.keys(NAMED)
    .filter((name) => LEGACY_NO_SEMICOLON.has(name))
    .map((name) => [name, NAMED[name]]),
].sort((a, b) => b[0].length - a[0].length);

// Numeric-reference repair table for C1 values 0x80-0x9F (Windows-1252
// remapping mandated by the HTML standard); values absent here stay as-is.
const C1_REMAP = {
  0x80: 0x20AC, 0x82: 0x201A, 0x83: 0x0192, 0x84: 0x201E, 0x85: 0x2026,
  0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02C6, 0x89: 0x2030, 0x8A: 0x0160,
  0x8B: 0x2039, 0x8C: 0x0152, 0x8E: 0x017D, 0x91: 0x2018, 0x92: 0x2019,
  0x93: 0x201C, 0x94: 0x201D, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
  0x98: 0x02DC, 0x99: 0x2122, 0x9A: 0x0161, 0x9B: 0x203A, 0x9C: 0x0153,
  0x9E: 0x017E, 0x9F: 0x0178,
};

function numericChar(num) {
  if (num === 0 || num > 0x10FFFF || (num >= 0xd800 && num <= 0xdfff)) return '\uFFFD';
  return String.fromCodePoint(C1_REMAP[num] ?? num);
}

function decodeEntities(input) {
  let out = '';
  let i = 0;
  while (i < input.length) {
    if (input[i] !== '&') { out += input[i]; i += 1; continue; }
    // Numeric reference: &#... or &#x... / &#X...
    if (input[i + 1] === '#') {
      let j = i + 2;
      const hex = input[j] === 'x' || input[j] === 'X';
      if (hex) j += 1;
      const digitStart = j;
      const isDigit = hex ? /[0-9a-fA-F]/ : /[0-9]/;
      while (j < input.length && isDigit.test(input[j])) j += 1;
      if (j === digitStart) { // no digits: flush "&#" (+"x") as literal text
        out += input.slice(i, j);
        i = j;
        continue;
      }
      const num = parseInt(input.slice(digitStart, j), hex ? 16 : 10);
      if (input[j] === ';') j += 1; // semicolon optional for numeric references
      out += numericChar(num);
      i = j;
      continue;
    }
    // Named reference: longest table match at this position.
    const rest = input.slice(i + 1);
    const hit = NAMED_CANDIDATES.find(([candidate]) => rest.startsWith(candidate));
    if (!hit) { out += '&'; i += 1; continue; }
    out += hit[1];
    i += 1 + hit[0].length;
  }
  return out;
}

// --- Cases ------------------------------------------------------------------
const encodeCases = [
  ['empty', ''],
  ['plain text unchanged', 'Hello world'],
  ['all five special characters', '&<>"\''],
  ['workbench sample div', '<div class="card">Scribbleminds & "Local Tools"</div>'],
  ['note paragraph with apostrophe and quotes', '<p class="note">Tom & Jerry\'s "Best" Picks > Others</p>'],
  ['apostrophe with non-ASCII unchanged', 'Tom & Jerry\'s café € \u{1F600}'],
  ['already-encoded input double-encodes', '&lt;tag&gt; &amp;'],
  ['bare ampersand between words', 'Fish & chips'],
  ['comparison symbols', '5 > 3 & 2 < 4'],
  ['slash backtick equals untouched', 'a/b `c` = 5%'],
  ['tab and line break untouched', 'a\nb\tc'],
  ['non-ASCII only unchanged', 'café € — \u4E2D\u6587 \u{1F600}'],
];

const decodeCases = [
  ['empty', ''],
  ['plain text unchanged', 'Hello world'],
  ['the five encoded characters', '&amp;&lt;&gt;&quot;&#39;'],
  ['workbench sample encoded', '&lt;div class=&quot;card&quot;&gt;Scribbleminds &amp; &quot;Local Tools&quot;&lt;/div&gt;'],
  ['section with encoded quotes decoded to tags as text', '&lt;section id=&quot;hero&quot;&gt;Fish &amp; Chips &#39;Deluxe&#39;&lt;/section&gt;'],
  ['named references beyond the five', '&copy; &eacute; &mdash; &euro; &pound;'],
  ['apos named reference', '&apos;quoted&apos;'],
  ['named ligature expands to two characters', 'a&fjlig;b'],
  ['decimal numeric references', '&#169; &#233; &#8364; &#65;'],
  ['hex numeric references', '&#xA9; &#xe9; &#X41;'],
  ['emoji decimal and hex', '&#128512; &#x1F600;'],
  ['decimal with leading zeros', '&#0065;'],
  ['numeric without semicolon', '&#169 2026'],
  ['legacy named without semicolon', '&copy 2026'],
  ['legacy prefix longest match notit', '&notit;'],
  ['real notin name beats legacy not', '&notin;'],
  ['unknown entities left as typed', '&bogus; &xyzzy;'],
  ['bare ampersand left as typed', 'Fish & chips, R&D'],
  ['double-encoded decodes one level only', '&amp;lt;'],
  ['names are case sensitive, COPY works', '&COPY; &Copy;'],
  ['uppercase legacy named references', '&AMP; &LT;'],
  ['nbsp becomes U+00A0', 'a&nbsp;b'],
  ['tags in decode input stay literal text', '<b>bold</b> &amp; <i>x</i>'],
  ['numeric with no digits left as typed', '&#; &#x;'],
  ['zero surrogate and out-of-range become replacement', '&#0; &#xD800; &#x110000;'],
  ['C1 numeric values remap through windows-1252', '&#128;&#150;'],
];

function show(label, value) {
  console.log(label, JSON.stringify(value));
}

console.log('ENCODE CASES:');
for (const [name, input] of encodeCases) show(`  ${name} ${JSON.stringify(input)} ->`, encodeEntities(input));

console.log('\nDECODE CASES (port):');
for (const [name, input] of decodeCases) show(`  ${name} ${JSON.stringify(input)} ->`, decodeEntities(input));

console.log('\nROUND TRIPS:');
for (const sample of [
  '<div class="card">Scribbleminds & "Local Tools"</div>',
  'Tom & Jerry\'s café € \u{1F600}',
  '&lt;tag&gt; &amp;',
  '5 > 3 & 2 < 4',
]) {
  show(`  decode(encode(${JSON.stringify(sample)}))`, decodeEntities(encodeEntities(sample)));
}
show('  encode(decode("&amp;lt;")) (one decode pass)', encodeEntities(decodeEntities('&amp;lt;')));

// Assertions for the facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(encodeEntities('') === '' && decodeEntities('') === '', 'empty input -> empty output in both directions, no error');
assert(encodeEntities('&<>"\'') === '&amp;&lt;&gt;&quot;&#39;', 'the five characters encode exactly as coded');
assert(encodeEntities('&lt;') === '&amp;lt;', 'ampersand replaced first: already-encoded input double-encodes');
assert(encodeEntities('café € \u{1F600}') === 'café € \u{1F600}', 'non-ASCII is never escaped');
assert(encodeEntities('a/b `c` = 5%\na\tb') === 'a/b `c` = 5%\na\tb', 'slash/backtick/equals/whitespace untouched');
assert(encodeEntities('<div class="card">Scribbleminds & "Local Tools"</div>')
  === '&lt;div class=&quot;card&quot;&gt;Scribbleminds &amp; &quot;Local Tools&quot;&lt;/div&gt;', 'workbench sample encode');
assert(decodeEntities('&amp;&lt;&gt;&quot;&#39;') === '&<>"\'', 'decode reverses the five encoded characters');
assert(decodeEntities('&apos;') === '\'', 'decoder accepts &apos; even though the encoder emits &#39;');
assert(decodeEntities('&copy;') === '\u00A9' && decodeEntities('&#169;') === '\u00A9' && decodeEntities('&#xA9;') === '\u00A9', 'named, decimal and hex spellings decode to the same character');
assert(decodeEntities('&#X41;') === 'A' && decodeEntities('&#x1F600;') === '\u{1F600}', 'uppercase X and astral hex references decode');
assert(decodeEntities('&#169 2026') === '\u00A9 2026', 'numeric reference without semicolon still decodes');
assert(decodeEntities('&copy 2026') === '\u00A9 2026', 'legacy named reference without semicolon still decodes');
assert(decodeEntities('&notit;') === '\u00ACit;', 'legacy prefix wins inside &notit;');
assert(decodeEntities('&notin;') === '\u2209', 'full notin name wins where it exists');
assert(decodeEntities('&bogus; &xyzzy;') === '&bogus; &xyzzy;', 'unknown named references stay literal');
assert(decodeEntities('Fish & chips, R&D') === 'Fish & chips, R&D', 'bare ampersand stays literal');
assert(decodeEntities('&amp;lt;') === '&lt;', 'decode is a single pass');
assert(decodeEntities('&COPY;') === '\u00A9' && decodeEntities('&Copy;') === '&Copy;', 'names are case sensitive');
assert(decodeEntities('<b>bold</b> &amp; <i>x</i>') === '<b>bold</b> & <i>x</i>', 'tags stay literal in the decoded text');
assert(decodeEntities('&#0; &#xD800; &#x110000;') === '\uFFFD \uFFFD \uFFFD', 'invalid numeric values become U+FFFD');
assert(decodeEntities('&#128;&#150;') === '\u20AC\u2013', 'C1 values remap (128 -> euro, 150 -> en dash)');
assert(decodeEntities('&#; &#x;') === '&#; &#x;', 'numeric references with no digits stay literal');
assert(decodeEntities('a&nbsp;b') === 'a\u00A0b', 'nbsp decodes to U+00A0');
assert(decodeEntities('a&fjlig;b') === 'afjb', 'a named reference can expand to two characters');
for (const sample of ['<div class="card">Scribbleminds & "Local Tools"</div>', 'Tom & Jerry\'s café € \u{1F600}', '&lt;tag&gt; &amp;', '5 > 3 & 2 < 4']) {
  assert(decodeEntities(encodeEntities(sample)) === sample, `round trip exact for ${JSON.stringify(sample)}`);
}
console.log('\nAll assertions passed.');

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'html-entities');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  encode: encodeCases.map(([name, input]) => ({ name, input, expected: encodeEntities(input) })),
  decode: decodeCases.map(([name, input]) => ({ name, input, expected: decodeEntities(input) })),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/html-entities/cases.json');
