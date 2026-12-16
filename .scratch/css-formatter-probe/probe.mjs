// Probe for the css-formatter tool.
// formatCss() copies the slug branch in src/tools/suite/dev-extras.ts
// (lines 758-769) verbatim. There is no formatter library: package.json has
// no CSS beautifier dependency and the branch is a hand-rolled chain of
// regex replacements followed by a per-line whitespace collapse:
//   input
//     .replace(/\{\s*/g, ' {\n  ')
//     .replace(/;\s*/g, ';\n  ')
//     .replace(/:\s+/g, ': ')
//     .replace(/\s*\}\s*/g, '\n}\n')
//     .replace(/\n{3,}/g, '\n\n')
//     .split('\n').map((l) => l.replace(/\s+/g, ' ').trim())
//       .filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n')
//     .replace(/;\n}/g, ';\n}')
//     .trim();
//   return { text: out, format: 'code', meta: 'Formatted CSS (one declaration per line).' };
// The registry entry (src/tools/suite/registry.ts line 3949) defines one
// field only: a textarea with id 'input' (rows 7), labelled 'Input text'.
// There is no indent-size select, no minify toggle and no other option.
//
// Every expected string below was derived by tracing that chain by hand and
// is then checked against the ported function; a mismatch fails the probe.
// Cases the live controls cannot produce would be marked live:false; all
// cases here are replayable through the textarea, including the empty ones
// (the branch never throws, so invalid CSS is reformatted best-effort and
// empty input yields empty code text with the same meta line).

import { writeFileSync } from 'node:fs';

function formatCss(input) {
  const out = input
    .replace(/\{\s*/g, ' {\n  ')
    .replace(/;\s*/g, ';\n  ')
    .replace(/:\s+/g, ': ')
    .replace(/\s*\}\s*/g, '\n}\n')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n')
    .replace(/;\n}/g, ';\n}')
    .trim();
  return { text: out, format: 'code', meta: 'Formatted CSS (one declaration per line).' };
}

const META = 'Formatted CSS (one declaration per line).';

// name, input, expected output, live (replayable through the real controls?)
const rows = [
  // Minified one-liner: each declaration lands on its own line, but a colon
  // with no following space stays compact (the colon rule only collapses
  // existing whitespace after a colon) and no semicolon is invented before }.
  ['minified one-liner',
    '.card{display:flex;padding:16px;margin:0 auto}',
    '.card {\ndisplay:flex;\npadding:16px;\nmargin:0 auto\n}',
    true],
  // The same shape with spaces already after the colons: the single space
  // after each colon is kept, the selector list stays on one line, and the
  // trailing semicolon before } is kept as typed.
  ['spaced one-liner with selector list',
    '.btn, .btn-primary {display: inline-flex; padding: 10px 18px;}',
    '.btn, .btn-primary {\ndisplay: inline-flex;\npadding: 10px 18px;\n}',
    true],
  // @media minified: the query colon keeps its compact form, inner rules are
  // not indented (the per-line trim removes the inserted two spaces), and the
  // two closing braces end up separated by one blank line.
  ['media query minified',
    '@media (min-width:600px){.card{padding:28px}}',
    '@media (min-width:600px) {\n.card {\npadding:28px\n}\n\n}',
    true],
  // @media with spaces: the space after the query colon is kept as one space.
  ['media query with spaces',
    '@media (min-width: 600px) {.card {padding: 28px;}}',
    '@media (min-width: 600px) {\n.card {\npadding: 28px;\n}\n\n}',
    true],
  // Native nesting: the nested &:hover rule gets its own lines at the same
  // left margin as the parent selector; no depth indentation survives.
  ['nested hover rule',
    '.card {color: red;&:hover {color: blue;}}',
    '.card {\ncolor: red;\n&:hover {\ncolor: blue;\n}\n\n}',
    true],
  // A plain comment without braces, semicolons or colons passes through; the
  // inline comment stays glued to the declaration that follows it on its line.
  ['plain comment kept',
    '/* header */ .a {color: red; /* inline note */ margin: 0;}',
    '/* header */ .a {\ncolor: red;\n/* inline note */ margin: 0;\n}',
    true],
  // A comment containing a semicolon is split at that semicolon like code.
  ['comment containing a semicolon',
    '/* gap: 8px; tweak */ .a {margin: 0;}',
    '/* gap: 8px;\ntweak */ .a {\nmargin: 0;\n}',
    true],
  // A comment containing braces is treated as rule structure.
  ['comment containing braces',
    '/* layout: {fixed} */ .a {top: 0;}',
    '/* layout: {\nfixed\n}\n*/ .a {\ntop: 0;\n}',
    true],
  // Pseudo-elements and pseudo-classes: ::before and :hover pass through
  // untouched; the minified colons stay compact.
  ['pseudo-elements minified',
    '.a::before{content:"*";position:absolute}.a:hover{color:red}',
    '.a::before {\ncontent:"*";\nposition:absolute\n}\n.a:hover {\ncolor:red\n}',
    true],
  // Already-formatted input: indentation is stripped by the per-line trim and
  // the blank line between rules is eaten by the closing-brace replacement.
  ['already formatted input',
    '.card {\n  display: flex;\n  padding: 16px;\n}\n\n.body {\n  margin: 0;\n}\n',
    '.card {\ndisplay: flex;\npadding: 16px;\n}\n.body {\nmargin: 0;\n}',
    true],
  // Custom properties and var(): names and values pass through unchanged.
  ['custom property and var',
    ':root{--brand:#2251ff;color:var(--brand)}',
    ':root {\n--brand:#2251ff;\ncolor:var(--brand)\n}',
    true],
  // Tabs and runs of spaces: whitespace after a colon collapses to one space
  // and runs of spaces inside a line collapse to one space.
  ['tabs and space runs collapsed',
    '.a {margin:\t\t0   auto;   padding: 1px;}',
    '.a {\nmargin: 0 auto;\npadding: 1px;\n}',
    true],
  // Invalid CSS is never refused: a missing closing brace stays missing and
  // no error is produced.
  ['invalid missing closing brace',
    '.broken {color: red; margin: 0',
    '.broken {\ncolor: red;\nmargin: 0',
    true],
  // Plain text with no CSS punctuation passes through trimmed, unchanged.
  ['invalid plain text',
    'this is not css at all',
    'this is not css at all',
    true],
  // An extra closing brace is kept, on its own line.
  ['invalid extra closing brace',
    '.a {color: red;}}',
    '.a {\ncolor: red;\n}\n\n}',
    true],
  // A quoted string containing a semicolon and a closing brace is corrupted:
  // the replacements are blind to strings, so the string is split across
  // lines and its brace becomes a rule-closing line.
  ['string containing semicolon and brace',
    '.note::after{content:";}"}',
    '.note::after {\ncontent:";\n}\n"\n}',
    true],
  // Empty and whitespace-only input format to empty code text; the branch
  // does not throw and still returns the same meta line.
  ['whitespace-only input',
    '  \n \n ',
    '',
    true],
  ['empty input',
    '',
    '',
    true],
];

const failures = [];
const cases = [];

for (const [name, input, expected, live] of rows) {
  let actual = null;
  let error = null;
  let meta = null;
  let format = null;
  try {
    const result = formatCss(input);
    actual = result.text;
    meta = result.meta;
    format = result.format;
  } catch (err) {
    error = err.message;
  }
  if (error !== null || actual !== expected) {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(error ?? actual)}`);
  }
  if (meta !== META) failures.push(`${name}: expected meta ${JSON.stringify(META)}, got ${JSON.stringify(meta)}`);
  if (format !== 'code') failures.push(`${name}: expected format 'code', got ${JSON.stringify(format)}`);
  cases.push({ name, input, expected, error: null, format: 'code', meta: META, live });
  console.log(`${name}\n  input:    ${JSON.stringify(input)}\n  output:   ${JSON.stringify(actual ?? `ERROR: ${error}`)}`);
}

// Structural invariants read from the branch: the inserted two-space indents
// are removed by the per-line trim (no output line of a minified rule starts
// with a space), the output is trimmed with no trailing newline, declarations
// are never given a semicolon they did not have, and invalid input never
// throws.
const sample = formatCss('.card{display:flex;padding:16px}');
if (sample.text.split('\n').some((line) => line.startsWith(' '))) {
  failures.push('no output line may keep the two-space indent the chain inserts');
}
if (sample.text !== '.card {\ndisplay:flex;\npadding:16px\n}') {
  failures.push(`unexpected sample ${JSON.stringify(sample.text)}`);
}
if (sample.text.endsWith('\n')) failures.push('output must not end with a newline');
if (formatCss('').text !== '' || formatCss('   ').text !== '') {
  failures.push('empty and whitespace-only input must format to empty text');
}
if (formatCss('.a {broken').text !== '.a {\nbroken') {
  failures.push(`unclosed input must pass through unclosed, got ${JSON.stringify(formatCss('.a {broken').text)}`);
}

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-extras.ts lines 758-769.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/css-formatter/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
