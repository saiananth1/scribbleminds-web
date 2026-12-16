// Probe for the html-minifier tool.
// minifyHtml() copies the slug branch in src/tools/suite/dev-suite.ts
// (lines 705-712, html-minifier ternary at line 709) verbatim. There is
// no minifier library: package.json has no HTML minify dependency and
// the branch is a hand-rolled chain of three regex replacements:
//   input
//     .replace(/<!--[\s\S]*?-->/g, '')
//     .replace(/>\s+</g, '><')
//     .replace(/\s{2,}/g, ' ')
//     .trim();
//   return { meta: `Minified ${input.length} → ${min.length} chars.`,
//            text: min, format: 'code' };
// The registry entry (src/tools/suite/registry.ts lines 2939-2950) defines
// one field only: a textarea (textField('input', 7), rows 7) labelled
// 'HTML markup' via fieldCopy. There is no keep-comments checkbox, no
// attribute-quote or optional-tag option and no other option.
//
// Every expected string below was derived by tracing that chain by hand and
// is then checked against the ported function; a mismatch fails the probe.
// Cases the live controls cannot produce would be marked live:false; all
// cases here are replayable through the textarea, including the empty ones
// (the branch never throws, so invalid HTML is minified best-effort and
// empty input yields empty code text with a "Minified 0 → 0 chars." meta).
// The meta counts are JS string lengths (input.length / min.length), not
// UTF-8 bytes; for the all-ASCII cases below the two numbers coincide,
// which the probe logs as byte counts to make that equivalence explicit.

import { writeFileSync } from 'node:fs';

function minifyHtml(input) {
  const min = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { meta: `Minified ${input.length} → ${min.length} chars.`, text: min, format: 'code' };
}

// name, input, expected output, live (replayable through the real controls?)
const rows = [
  // Formatted snippet with a leading comment: the comment is removed,
  // whitespace flanked by > and < is deleted outright, and the trim takes
  // the newline the removed comment left at the start.
  ['formatted snippet with comment',
    '<!-- Header -->\n<div class="hero">\n  <h1>Scribbleminds</h1>\n</div>',
    '<div class="hero"><h1>Scribbleminds</h1></div>',
    true],
  // A full formatted document: every run of whitespace sitting between a
  // > and the next < (doctype, head, list items) is removed completely.
  ['formatted document with list',
    '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <title>Example</title>\n</head>\n<body>\n  <ul>\n    <li>One</li>\n    <li>Two</li>\n  </ul>\n</body>\n</html>',
    '<!DOCTYPE html><html lang="en"><head><title>Example</title></head><body><ul><li>One</li><li>Two</li></ul></body></html>',
    true],
  // Runs of 2+ spaces collapse to one space, whether between attributes
  // or inside text; the newline-plus-indent between > and < goes entirely.
  ['attributes and text space runs',
    '<div  class="card"   id="main">\n  <p>Read  the   docs today.</p>\n</div>',
    '<div class="card" id="main"><p>Read the docs today.</p></div>',
    true],
  // Already minified input is unchanged.
  ['already minified input',
    '<div class="card"><p>Hi</p></div>',
    '<div class="card"><p>Hi</p></div>',
    true],
  // Only runs of 2+ whitespace collapse: a single newline or single tab
  // in text is left exactly as typed, while a double space becomes one.
  ['single newline and tab in text kept',
    '<p>line one\nline two\tcol  spaced</p>',
    '<p>line one\nline two\tcol spaced</p>',
    true],
  // A single space between text and an inline tag is neither flanked by
  // > ... < nor a 2+ run, so it survives unchanged.
  ['space between text and inline tags kept',
    '<p>Hello <b>world</b> again</p>',
    '<p>Hello <b>world</b> again</p>',
    true],
  // A conditional comment is removed like any other: the comment regex
  // runs to the first -->, which is the one ending <![endif]-->.
  ['conditional comment removed',
    '<!--[if IE]><link rel="stylesheet" href="ie.css"><![endif]-->\n<p>Hi</p>',
    '<p>Hi</p>',
    true],
  // A comment containing whole tags is removed whole, before the
  // whitespace steps see those tags.
  ['comment containing tags removed whole',
    '<!-- <div>old</div> -->\n<p>New</p>',
    '<p>New</p>',
    true],
  // Attribute quotes are never removed and optional closing tags are
  // never dropped: quoted values and </p> pass through as typed.
  ['attribute quotes kept and optional tags kept',
    '<p class="note" id="lead">One</p><p>Two</p>',
    '<p class="note" id="lead">One</p><p>Two</p>',
    true],
  // An unquoted attribute value likewise passes through untouched.
  ['unquoted attribute kept',
    '<p class=note>Hi</p>',
    '<p class=note>Hi</p>',
    true],
  // A comment glued between two words merges them into one word.
  ['comment between words merges them',
    '<p>one<!-- note -->two</p>',
    '<p>onetwo</p>',
    true],
  // Comment removal is blind to quotes: markers inside an attribute
  // value are removed, and the double space left behind then collapses.
  ['comment markers inside attribute value removed',
    '<p title="a <!-- hidden --> b">x</p>',
    '<p title="a b">x</p>',
    true],
  // The >\s+< step is blind to quotes too: a > and < inside an attribute
  // value with spaces between them are joined.
  ['angle brackets inside attribute value joined',
    '<p data-note="a >  < b">x</p>',
    '<p data-note="a >< b">x</p>',
    true],
  // Attribute values are not protected from the \s{2,} step: runs of
  // spaces inside value="..." and title="..." collapse to one space.
  ['attribute value space runs collapsed',
    '<input value="a  b" title="x   y">',
    '<input value="a b" title="x y">',
    true],
  // <pre> gets no protection: newline-plus-indent runs collapse to
  // single spaces, flattening the formatted content onto one line. The
  // final single newline before </pre> is kept.
  ['pre content flattened',
    '<pre>\n  keep   this\n    spacing\n</pre>',
    '<pre> keep this spacing\n</pre>',
    true],
  // <textarea> likewise: its content runs collapse to single spaces.
  ['textarea content flattened',
    '<textarea>\n  hello   world\n</textarea>',
    '<textarea> hello world\n</textarea>',
    true],
  // <script> gets no protection either: the newline-plus-indent after a
  // // line comment collapses to a space, so the next line of code is
  // swallowed by the comment. The single newline before </script> stays.
  ['script line comment swallows next line',
    '<script>\n  // say hi\n  go();\n</script>',
    '<script> // say hi go();\n</script>',
    true],
  // A double space inside a script string literal collapses to one.
  ['script string space run collapsed',
    '<script>const msg = "hi  there";</script>',
    '<script>const msg = "hi there";</script>',
    true],
  // <style> is not CSS-minified: single spaces around braces, colon and
  // semicolons remain; only the 2+ runs collapse, and the single newline
  // before </style> is kept.
  ['style content runs collapsed but css kept',
    '<style>\n  .card  {  color: red;  }\n</style>',
    '<style> .card { color: red; }\n</style>',
    true],
  // Whitespace flanked by > and < is deleted even between inline
  // elements, where a rendered space was visible: the words glue.
  ['space between inline elements removed',
    '<p><strong>Price:</strong> <span>$10</span></p>',
    '<p><strong>Price:</strong><span>$10</span></p>',
    true],
  // A newline between two inline elements is likewise deleted outright.
  ['newline between inline tags removed',
    '<b>bold</b>\n<i>italic</i>',
    '<b>bold</b><i>italic</i>',
    true],
  // Invalid HTML is never refused: missing closing tags stay missing.
  ['invalid missing closing tags',
    '<div class="card">\n  <p>Missing close',
    '<div class="card"><p>Missing close',
    true],
  // Plain text is minified like markup: space runs collapse to one.
  ['invalid plain text',
    'just   some    text',
    'just some text',
    true],
  // An unterminated comment never matches (the regex needs a -->), so it
  // passes through; the newline between </p> and <!-- is still removed.
  ['unterminated comment passes through',
    '<p>Hi</p>\n<!-- never ends',
    '<p>Hi</p><!-- never ends',
    true],
  // Empty and whitespace-only input minify to empty code text; the
  // branch does not throw and the meta line reports the character counts.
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
    const result = minifyHtml(input);
    actual = result.text;
    meta = result.meta;
    format = result.format;
  } catch (err) {
    error = err.message;
  }
  const expectedMeta = `Minified ${input.length} → ${expected === null ? NaN : expected.length} chars.`;
  if (error !== null || actual !== expected) {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(error ?? actual)}`);
  }
  if (meta !== expectedMeta) failures.push(`${name}: expected meta ${JSON.stringify(expectedMeta)}, got ${JSON.stringify(meta)}`);
  if (format !== 'code') failures.push(`${name}: expected format 'code', got ${JSON.stringify(format)}`);
  cases.push({ name, input, expected, error: null, format: 'code', meta: expectedMeta, live });
  console.log(`${name}\n  chars:    ${input.length} → ${actual === null ? '?' : actual.length}\n  bytes:    ${Buffer.byteLength(input, 'utf8')} → ${actual === null ? '?' : Buffer.byteLength(actual, 'utf8')}\n  input:    ${JSON.stringify(input)}\n  output:   ${JSON.stringify(actual ?? `ERROR: ${error}`)}\n  meta:     ${JSON.stringify(meta)}`);
}

// Structural invariants read from the branch: conditional comments go
// like any comment, attribute quotes and optional tags are kept, a
// single whitespace character in text is kept, >...< whitespace is
// always deleted, script/style/pre/textarea contents are unprotected,
// and invalid input never throws.
const sample = minifyHtml('<!-- note -->\n<div  class="card">\n  <p>Hi</p>\n</div>');
if (sample.text !== '<div class="card"><p>Hi</p></div>') {
  failures.push(`unexpected sample ${JSON.stringify(sample.text)}`);
}
if (sample.meta !== `Minified ${'<!-- note -->\n<div  class="card">\n  <p>Hi</p>\n</div>'.length} → ${sample.text.length} chars.`) {
  failures.push(`unexpected sample meta ${JSON.stringify(sample.meta)}`);
}
if (minifyHtml('').text !== '' || minifyHtml('').meta !== 'Minified 0 → 0 chars.') {
  failures.push('empty input must minify to empty text with a 0 → 0 meta');
}
if (minifyHtml('   ').text !== '') failures.push('whitespace-only input must minify to empty text');
if (minifyHtml('<div><p>Hi').text !== '<div><p>Hi') {
  failures.push(`unclosed input must pass through unclosed, got ${JSON.stringify(minifyHtml('<div><p>Hi').text)}`);
}
if (minifyHtml('<p>a\nb</p>').text !== '<p>a\nb</p>') {
  failures.push('a single newline in text must survive the \\s{2,} step');
}
if (minifyHtml('<p>a  b</p>').text !== '<p>a b</p>') {
  failures.push('a double space in text must collapse to one space');
}

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-suite.ts lines 705-712.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/html-minifier/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
