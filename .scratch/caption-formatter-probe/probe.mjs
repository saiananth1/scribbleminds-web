// Probe replicating the caption-formatter branch of
// src/tools/suite/social-suite.ts (lines 216-220) exactly:
//
//   if (slug === 'caption-formatter' || slug === 'line-break-formatter') {
//     const lines = input.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim());
//     const formatted = lines.map((l) => (l === '' ? '⠀' : l)).join('\n');
//     return { meta: 'Preserved blank lines for Instagram/LinkedIn captions.', text: formatted };
//   }
//
// The literal between '' on line 218 is U+2800 BRAILLE PATTERN BLANK
// (decimal 10240), verified below against the source bytes — it is not
// U+200B ZERO WIDTH SPACE and not a regular space. The sibling slug
// 'line-break-formatter' shares this same branch, so both tools have
// identical processor behaviour; only their registry titles, field
// labels ('Draft caption' vs 'Draft post') and action labels
// ('Format Caption' vs 'Add Safe Breaks') differ.
//
// Writes tests/fixtures/examples/caption-formatter/cases.json with
// { name, input, meta, text, codepoints } for every fixture case.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SPACER = '\u2800'; // U+2800 BRAILLE PATTERN BLANK
const META = 'Preserved blank lines for Instagram/LinkedIn captions.';

function formatCaption(input) {
  const lines = input.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim());
  const formatted = lines.map((l) => (l === '' ? SPACER : l)).join('\n');
  return { meta: META, text: formatted };
}

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
// Confirm the source literal really is U+2800 between the quotes on line 218.
const sourceLines = readFileSync(path.join(repoRoot, 'src/tools/suite/social-suite.ts'), 'utf8').split('\n');
const branchLine = sourceLines.find((l) => l.includes("l === ''"));
if (!branchLine) throw new Error('caption-formatter branch line not found in social-suite.ts');
const branchCodepoints = [...branchLine].map((c) => c.codePointAt(0) ?? -1);
console.log(`source branch line: ${branchLine.trim()}`);
console.log(`source branch codepoints>127: ${JSON.stringify(branchCodepoints.filter((n) => n > 127))}`);
if (!branchCodepoints.includes(0x2800)) throw new Error('Expected U+2800 literal in social-suite.ts branch');
if (branchCodepoints.includes(0x200b)) throw new Error('Unexpected U+200B literal in social-suite.ts branch');

const cases = [
  // [name, input, expectedText]
  [
    'worked-caption',
    'Morning light on the harbour.\n\nWe launched before the crowds arrived.\n\n#GoldenHour #HarbourWalk',
    `Morning light on the harbour.\n${SPACER}\nWe launched before the crowds arrived.\n${SPACER}\n#GoldenHour #HarbourWalk`,
  ],
  ['single-paragraph-unchanged', 'Golden hour over the harbour.', 'Golden hour over the harbour.'],
  ['adjacent-lines-no-blank-line', 'First line\nSecond line', 'First line\nSecond line'],
  [
    'two-paragraphs-one-blank-line',
    'Opening line.\n\nSecond paragraph.',
    `Opening line.\n${SPACER}\nSecond paragraph.`,
  ],
  [
    'three-blank-lines-in-a-row',
    'Before the gap.\n\n\n\nAfter the gap.',
    `Before the gap.\n${SPACER}\n${SPACER}\n${SPACER}\nAfter the gap.`,
  ],
  ['spaces-only-blank-line', 'Line one.\n   \nLine two.', `Line one.\n${SPACER}\nLine two.`],
  ['tab-only-blank-line', 'Line one.\n\t\nLine two.', `Line one.\n${SPACER}\nLine two.`],
  [
    'spaces-at-line-ends-trimmed',
    '  Opening line.  \n\tSecond line\t',
    'Opening line.\nSecond line',
  ],
  ['leading-blank-lines', '\n\nFirst line.', `${SPACER}\n${SPACER}\nFirst line.`],
  ['trailing-newlines', 'Last line.\n\n', `Last line.\n${SPACER}\n${SPACER}`],
  [
    'crlf-input',
    'Opening line.\r\n\r\nSecond paragraph.\r\n',
    `Opening line.\n${SPACER}\nSecond paragraph.\n${SPACER}`,
  ],
  [
    'hashtags-and-emoji-line',
    'Sunset loop complete 😀\n\n#GoldenHour #CityLights',
    `Sunset loop complete 😀\n${SPACER}\n#GoldenHour #CityLights`,
  ],
  ['empty-input', '', SPACER],
  ['only-a-newline', '\n', `${SPACER}\n${SPACER}`],
  [
    'already-contains-spacer-line',
    `Line one.\n${SPACER}\nLine two.`,
    `Line one.\n${SPACER}\nLine two.`,
  ],
];

// Probe-only checks (not written to the fixture / not replayed live: a
// textarea value set in a browser normalises a lone CR to LF, and an
// NBSP-only line is a trim() detail beyond the required cases).
const probeOnly = [
  ['lone-cr-not-a-line-separator', 'a\rb', 'a\rb'],
  ['nbsp-only-blank-line', 'Line one.\n\u00a0\nLine two.', `Line one.\n${SPACER}\nLine two.`],
  ['internal-double-spaces-kept', 'Hello  world.  Again.', 'Hello  world.  Again.'],
];

let failures = 0;
const fixture = [];
for (const [name, input, expected] of cases) {
  const { meta, text } = formatCaption(input);
  const codepoints = [...text].map((c) => c.codePointAt(0) ?? -1);
  const ok = text === expected && meta === META;
  if (!ok) failures += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${name} meta=${JSON.stringify(meta)} text=${JSON.stringify(text)} codepoints=${JSON.stringify(codepoints)}`,
  );
  fixture.push({ name, input, meta, text, codepoints });
}

for (const [name, input, expected] of probeOnly) {
  const { text } = formatCaption(input);
  const ok = text === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} probe-only ${name} text=${JSON.stringify(text)}`);
}

const outPath = path.join(repoRoot, 'tests/fixtures/examples/caption-formatter/cases.json');
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(fixture, null, 2)}\n`);
console.log(`wrote ${fixture.length} fixture cases to tests/fixtures/examples/caption-formatter/cases.json`);

if (failures) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log(`all ${cases.length} fixture cases + ${probeOnly.length} probe-only checks OK`);
