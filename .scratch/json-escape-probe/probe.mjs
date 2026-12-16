// Probe for json-escape.
//
// Equivalence: escapeString() below replicates verbatim the json-escape
// branch in src/tools/suite/data-suite.ts (lines 477-484):
//   if (slug === 'json-escape' || slug === 'json-unescape') {
//     if (slug === 'json-unescape') { ... }
//     return { text: JSON.stringify(input) };
//   }
// There is no custom regex chain, no trimming, no meta and no download: the
// whole result is JSON.stringify(input) on the raw textarea value, so the
// output always includes the surrounding double quotes. The registry entry
// (src/tools/suite/registry.ts lines 3171-3182) defines one textarea field
// ('Raw string', action 'Escape String', rows 6) and no file-import field.
// Every expected string below was derived by hand from JSON.stringify rules
// first (escape " and \, short escapes \b \f \n \r \t, other U+0000-U+001F
// as \u00XX, everything else literal); this script throws if the replicated
// code disagrees.
//
// live:false cases are function-level truth that a browser textarea cannot
// reliably hold or replay: CRLF/CR line endings (a textarea value normalises
// CR and CRLF to LF), the C0 control characters U+0001/U+001F, backspace and
// form feed, DEL (invisible), and a lone surrogate U+D800 (not typeable; the
// textarea cannot hold it). The landing spec replays only live:true cases.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function escapeString(input) {
  return JSON.stringify(input);
}

const codepoints = (value) =>
  [...value].map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

const workedInput = 'She said "ready"\nPath: C:\\temp\\notes.txt';
const workedOutput = '"She said \\"ready\\"\\nPath: C:\\\\temp\\\\notes.txt"';

const htmlInput = '<a href="/guide" class="note">Read & learn</a>';
const htmlOutput = '"<a href=\\"/guide\\" class=\\"note\\">Read & learn</a>"';

const CASES = [
  {
    name: 'plain text is wrapped in double quotes and otherwise unchanged',
    live: true,
    input: 'Ready in five minutes.',
    expected: '"Ready in five minutes."',
  },
  {
    name: 'double quotes gain a backslash',
    live: true,
    input: 'She said "ready" twice',
    expected: '"She said \\"ready\\" twice"',
  },
  {
    name: 'each backslash is doubled',
    live: true,
    input: 'C:\\temp\\notes.txt',
    expected: '"C:\\\\temp\\\\notes.txt"',
  },
  {
    name: 'worked example combining quotes, a line feed and backslashes',
    live: true,
    input: workedInput,
    expected: workedOutput,
  },
  {
    name: 'a line feed becomes the two characters backslash-n',
    live: true,
    input: 'Line one\nLine two',
    expected: '"Line one\\nLine two"',
    inputCodePoints: codepoints('Line one\nLine two'),
  },
  {
    name: 'CRLF at function level becomes backslash-r backslash-n (textarea normalises to LF in the browser)',
    live: false,
    input: 'Line one\r\nLine two',
    expected: '"Line one\\r\\nLine two"',
    inputCodePoints: codepoints('Line one\r\nLine two'),
  },
  {
    name: 'a tab becomes backslash-t',
    live: true,
    input: 'Name\tValue',
    expected: '"Name\\tValue"',
    inputCodePoints: codepoints('Name\tValue'),
  },
  {
    name: 'HTML snippet: attribute quotes escaped, slash, ampersand and angle brackets literal',
    live: true,
    input: htmlInput,
    expected: htmlOutput,
  },
  {
    name: 'forward slash and single quote are not escaped',
    live: true,
    input: "a/b 'quoted' <tag>",
    expected: '"a/b \'quoted\' <tag>"',
  },
  {
    name: 'non-ASCII letters, the euro sign and emoji stay literal',
    live: true,
    input: 'Café € 😀',
    expected: '"Café € 😀"',
    inputCodePoints: codepoints('Café € 😀'),
  },
  {
    name: 'other C0 controls U+0001 and U+001F become \\u0001 and \\u001f at function level',
    live: false,
    input: `A${String.fromCharCode(0x01)}B${String.fromCharCode(0x1f)}C`,
    expected: '"A\\u0001B\\u001fC"',
    inputCodePoints: codepoints(`A${String.fromCharCode(0x01)}B${String.fromCharCode(0x1f)}C`),
  },
  {
    name: 'backspace and form feed become \\b and \\f at function level',
    live: false,
    input: `A${String.fromCharCode(0x08)}B${String.fromCharCode(0x0c)}C`,
    expected: '"A\\bB\\fC"',
    inputCodePoints: codepoints(`A${String.fromCharCode(0x08)}B${String.fromCharCode(0x0c)}C`),
  },
  {
    name: 'a lone carriage return becomes \\r at function level',
    live: false,
    input: 'A\rB',
    expected: '"A\\rB"',
    inputCodePoints: codepoints('A\rB'),
  },
  {
    name: 'DEL U+007F stays a literal DEL character at function level',
    live: false,
    input: `A${String.fromCharCode(0x7f)}B`,
    expected: '"A\u007fB"',
    inputCodePoints: codepoints(`A${String.fromCharCode(0x7f)}B`),
  },
  {
    name: 'a lone surrogate U+D800 becomes \\ud800 at function level',
    live: false,
    input: String.fromCharCode(0xd800),
    expected: '"\\ud800"',
    inputCodePoints: codepoints(String.fromCharCode(0xd800)),
  },
  {
    name: 'empty input becomes two double quotes',
    live: true,
    input: '',
    expected: '""',
  },
];

let failures = 0;
for (const entry of CASES) {
  const got = escapeString(entry.input);
  if (got !== entry.expected) {
    failures += 1;
    console.error(`FAIL ${entry.name}:\n  got      ${JSON.stringify(got)}\n  expected ${JSON.stringify(entry.expected)}`);
    continue;
  }
  if (!got.startsWith('"') || !got.endsWith('"')) {
    failures += 1;
    console.error(`FAIL ${entry.name}: output is not a quoted literal: ${JSON.stringify(got)}`);
    continue;
  }
  let roundTrip;
  try {
    roundTrip = JSON.parse(got) === entry.input;
  } catch {
    roundTrip = false;
  }
  if (!roundTrip) {
    failures += 1;
    console.error(`FAIL ${entry.name}: JSON.parse(output) did not return the input`);
    continue;
  }
  console.log(`ok ${entry.name} -> ${JSON.stringify(got)}`);
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-escape`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts json-escape branch (lines 477-484), replicated in .scratch/json-escape-probe/probe.mjs',
    workedInput,
    workedOutput,
    htmlInput,
    htmlOutput,
    cases: CASES,
  }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
