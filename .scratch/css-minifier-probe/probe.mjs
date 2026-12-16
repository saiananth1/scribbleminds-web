// Probe for the css-minifier tool.
// minifyCss() copies the slug branch in src/tools/suite/dev-suite.ts
// (lines 705-712) verbatim. There is no minifier library: package.json has
// no CSS minify dependency and the branch is a hand-rolled chain of three
// regex replacements:
//   input
//     .replace(/\/\*[\s\S]*?\*\//g, '')
//     .replace(/\s+/g, ' ')
//     .replace(/\s*([{}:;,])\s*/g, '$1')
//     .trim();
//   return { meta: `Minified ${input.length} → ${min.length} chars.`,
//            text: min, format: 'code' };
// The registry entry (src/tools/suite/registry.ts lines 2927-2938) defines
// one field only: a textarea (textField('input', 7), rows 7) labelled
// 'CSS source' via fieldCopy. There is no keep-/*! toggle, no colour or
// zero-unit option and no other option.
//
// Every expected string below was derived by tracing that chain by hand and
// is then checked against the ported function; a mismatch fails the probe.
// Cases the live controls cannot produce would be marked live:false; all
// cases here are replayable through the textarea, including the empty ones
// (the branch never throws, so invalid CSS is minified best-effort and
// empty input yields empty code text with a "Minified 0 → 0 chars." meta).
// The meta counts are JS string lengths (input.length / min.length), not
// UTF-8 bytes; for the all-ASCII cases below the two numbers coincide,
// which the probe logs as byte counts to make that equivalence explicit.

import { writeFileSync } from 'node:fs';

function minifyCss(input) {
  const min = input
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,])\s*/g, '$1')
    .trim();
  return { meta: `Minified ${input.length} → ${min.length} chars.`, text: min, format: 'code' };
}

// name, input, expected output, live (replayable through the real controls?)
const rows = [
  // Formatted rule with a leading comment: the comment is removed, every
  // whitespace run collapses to one space, then spaces around {}:;, go.
  // The hex colours are NOT shortened (#ffffff stays #ffffff) and the
  // trailing semicolon before } is kept.
  ['formatted rule with comment',
    '/* Primary surface */\n.card {\n  background: #ffffff;\n  border: 1px solid #d9e2ec;\n}',
    '.card{background:#ffffff;border:1px solid #d9e2ec;}',
    true],
  // Media query plus calc(): the space after @media and the word `and`
  // survive (only whitespace around {}:;, is stripped), the spaces around
  // the calc() minus survive as single spaces, and 0px is NOT rewritten.
  ['media query with calc',
    '@media (min-width: 600px) and (max-width: 900px) {\n  .card {\n    width: calc(100% - 2rem);\n    margin: 0px;\n  }\n}',
    '@media (min-width:600px) and (max-width:900px){.card{width:calc(100% - 2rem);margin:0px;}}',
    true],
  // Selector list, descendant and child combinators, comma values: spaces
  // after commas go (selector list, rgba(), font-family), but the single
  // space of the descendant combinator (.nav .item) and around > stays,
  // because > is not in the stripped set {}:;,.
  ['selector list and comma values',
    '.nav .item, .nav > a { color: rgba(255, 255, 255, 0.9); font-family: Arial, sans-serif; }',
    '.nav .item,.nav > a{color:rgba(255,255,255,0.9);font-family:Arial,sans-serif;}',
    true],
  // Combinators + and ~ keep their single spaces for the same reason.
  ['sibling combinators keep single spaces',
    'ul > li + li ~ span { margin: 0; }',
    'ul > li + li ~ span{margin:0;}',
    true],
  // Already minified input is unchanged (the trailing semicolon stays).
  ['already minified input',
    '.card{display:flex;padding:16px;}',
    '.card{display:flex;padding:16px;}',
    true],
  // Tabs, newlines and space runs collapse to one space before the
  // punctuation step removes the spaces that remain around {}:;,.
  ['tabs and space runs collapsed',
    '.a {\n\tmargin:\t0   auto;\n  padding: 1px;\n}',
    '.a{margin:0 auto;padding:1px;}',
    true],
  // An /*! important comment is removed too: the comment regex has no
  // exception for it, unlike many other minifiers.
  ['important comment removed',
    '/*! licence notice */\n.a { color: red; }',
    '.a{color:red;}',
    true],
  // A comment containing braces and a semicolon is removed whole, before
  // the whitespace steps can see those characters.
  ['comment containing braces removed whole',
    '/* layout: {fixed}; */ .a { top: 0; }',
    '.a{top:0;}',
    true],
  // A comment between two tokens with no space around it merges them:
  // removing /* */ from 1px/**/2px leaves the single token 1px2px.
  ['comment between tokens merges them',
    '.a { margin: 1px/**/2px; }',
    '.a{margin:1px2px;}',
    true],
  // calc() with +, - and a comma function: the spaces around + and - are
  // not around {}:;, so they survive as single spaces; the spaces after
  // the clamp() commas are removed.
  ['calc and clamp keep operator spaces',
    '.a { width: clamp(1rem, 2vw, 3rem); height: calc(100% - 2rem + 5px); }',
    '.a{width:clamp(1rem,2vw,3rem);height:calc(100% - 2rem + 5px);}',
    true],
  // No colour shortening, no zero-unit stripping, no leading-zero drop:
  // #ffffff, 0px and 0.50 all pass through exactly as typed.
  ['hex, zero unit and leading zero unchanged',
    '.a { color: #ffffff; margin: 0px; opacity: 0.50; }',
    '.a{color:#ffffff;margin:0px;opacity:0.50;}',
    true],
  // Custom properties and var(): the colon spaces go, the values are
  // otherwise passed through (0px and #ffffff again unchanged).
  ['custom property and var',
    ':root { --brand: #ffffff; --gap: 0px; } .a { color: var(--brand); margin: 0px 0.5rem; }',
    ':root{--brand:#ffffff;--gap:0px;}.a{color:var(--brand);margin:0px 0.5rem;}',
    true],
  // !important: the single space before ! is before a character outside
  // {}:;, so it stays.
  ['important flag keeps its space',
    '.a { color: red !important; }',
    '.a{color:red !important;}',
    true],
  // A space before a colon in a selector is stripped like everywhere else:
  // .card :hover (any hovered descendant) becomes .card:hover (the card
  // itself hovered), which selects something different.
  ['descendant pseudo-class space removed',
    '.card :hover { color: red; }',
    '.card:hover{color:red;}',
    true],
  // Quoted strings are not protected: a run of spaces inside the string
  // collapses to one, and the spaces around the ; inside it are removed.
  ['string spaces and semicolon minified',
    '.a::before { content: "two  spaces ; here"; }',
    '.a::before{content:"two spaces;here";}',
    true],
  // A string containing braces and a colon has the spaces around those
  // characters inside the quotes removed as well.
  ['string containing braces and colon',
    '.note::after { content: "a ; b { c } : d , e"; }',
    '.note::after{content:"a;b{c}:d,e";}',
    true],
  // Comment markers inside a quoted string are removed as if they were a
  // real comment, leaving empty quotes.
  ['comment markers inside string removed',
    '.a { content: "/* not a comment */"; }',
    '.a{content:"";}',
    true],
  // url() is not protected either: the space around the ; inside the
  // quoted URL is removed; the space before no-repeat stays.
  ['quoted url semicolon minified',
    '.a { background: url("a ; b.png") no-repeat; }',
    '.a{background:url("a;b.png") no-repeat;}',
    true],
  // Invalid CSS is never refused: a missing closing brace stays missing
  // and no error is produced.
  ['invalid missing closing brace',
    '.broken { color: red; margin: 0',
    '.broken{color:red;margin:0',
    true],
  // Plain text with punctuation is minified like code: the spaces around
  // : and ; are removed.
  ['invalid plain text',
    'this is : not ; css',
    'this is:not;css',
    true],
  // An unterminated comment never matches the comment regex (which needs
  // a closing */), so it passes through minified but still unterminated.
  ['unterminated comment passes through',
    '/* never ends .a { color: red; }',
    '/* never ends .a{color:red;}',
    true],
  // Empty and whitespace-only input minify to empty code text; the branch
  // does not throw and the meta line reports the character counts.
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
    const result = minifyCss(input);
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

// Structural invariants read from the branch: all three /*! and plain
// comments go, #ffffff and 0px are never rewritten, the trailing semicolon
// before } is kept, the only spaces left beside {}:;, are none at all
// (outside strings too, because strings are not parsed), calc() operator
// spaces survive, and invalid input never throws.
const sample = minifyCss('/* note */ .card { color: #ffffff; margin: 0px; }');
if (sample.text !== '.card{color:#ffffff;margin:0px;}') {
  failures.push(`unexpected sample ${JSON.stringify(sample.text)}`);
}
if (sample.meta !== `Minified ${'/* note */ .card { color: #ffffff; margin: 0px; }'.length} → ${sample.text.length} chars.`) {
  failures.push(`unexpected sample meta ${JSON.stringify(sample.meta)}`);
}
if (minifyCss('').text !== '' || minifyCss('').meta !== 'Minified 0 → 0 chars.') {
  failures.push('empty input must minify to empty text with a 0 → 0 meta');
}
if (minifyCss('   ').text !== '') failures.push('whitespace-only input must minify to empty text');
if (minifyCss('.a {broken').text !== '.a{broken') {
  failures.push(`unclosed input must pass through unclosed, got ${JSON.stringify(minifyCss('.a {broken').text)}`);
}
if (minifyCss('.a{width:calc(100% - 2rem)}').text !== '.a{width:calc(100% - 2rem)}') {
  failures.push('calc() operator spaces must survive as single spaces');
}

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-suite.ts lines 705-712.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/css-minifier/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
