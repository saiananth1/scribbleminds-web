// Verbatim port of the json-unescape branch in
// src/tools/suite/data-suite.ts (lines 477-482):
//
//   const trimmed = input.trim();
//   const parsed = JSON.parse(trimmed.startsWith('"') ? trimmed : `"${trimmed}"`);
//   return { text: String(parsed) };
//
// Node JSON.parse semantics match the browser for these cases; SyntaxError
// message wording differs between engines, so error cases are live:false in
// the fixture and the spec recomputes the expected message in the browser.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

function unescape(input) {
  const trimmed = input.trim();
  const parsed = JSON.parse(trimmed.startsWith('"') ? trimmed : `"${trimmed}"`);
  return String(parsed);
}

const codePoints = (value) =>
  [...value].map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

// Each input below is a JavaScript string: \\n in source is the two
// characters backslash-n in the input, \n is a real line feed, and so on.
const workedInput = '"She said \\"ready\\"\\nPath: C:\\\\temp\\\\notes.txt"';
const workedOutput = unescape(workedInput);

const unicodeInput = '"\\u0041 smile: \\ud83d\\ude00"';
const unicodeOutput = unescape(unicodeInput);

const rawCases = [
  { name: 'quoted literal: \\n becomes a real line feed', live: true, input: '"line1\\nline2"' },
  { name: 'quoted literal: \\t becomes a real tab', live: true, input: '"a\\tb"' },
  { name: 'quoted literal: \\" becomes a double quote', live: true, input: '"say \\"hi\\""' },
  { name: 'quoted literal: \\\\ becomes one backslash', live: true, input: '"C:\\\\temp"' },
  { name: 'quoted literal: \\/ becomes a forward slash', live: true, input: '"a\\/b"' },
  { name: 'quoted literal: \\b and \\f become backspace and form feed (control-char output, function level only)', live: false, input: '"a\\bb\\fc"' },
  { name: 'quoted literal: \\r becomes a carriage return (control-char output, function level only)', live: false, input: '"a\\rb"' },
  { name: 'quoted literal: double-escaped \\\\n decodes one pass only, to a literal backslash and n', live: true, input: '"a\\\\nb"' },
  { name: 'quoted literal: \\u0041 becomes A', live: true, input: '"\\u0041BC"' },
  { name: 'quoted literal: \\u00e9 with lowercase hex becomes e-acute', live: true, input: '"caf\\u00e9"' },
  { name: 'quoted literal: surrogate pair \\ud83d\\ude00 becomes one emoji', live: true, input: '"\\ud83d\\ude00"' },
  { name: 'unquoted plain text passes through unchanged (wrapped in quotes internally)', live: true, input: 'Just plain text, no escapes.' },
  { name: 'unquoted text with a \\n sequence: \\n becomes a real line feed', live: true, input: 'line1\\nline2' },
  { name: 'single-quoted text: wrapping makes the single quotes literal characters', live: true, input: "'abc'" },
  { name: 'surrounding whitespace is trimmed before parsing', live: true, input: '  "padded"  ' },
  { name: 'empty quotes become empty text', live: true, input: '""' },
  { name: 'empty input becomes empty text (trimmed, then wrapped as "")', live: true, input: '' },
  { name: 'invalid escape \\x is a SyntaxError, not passthrough', live: false, input: '"bad \\x escape"' },
  { name: 'trailing backslash with no closing quote is unterminated', live: false, input: '"ends here\\' },
  { name: 'a real line feed inside a quoted literal is invalid JSON', live: false, input: '"line1\nline2"' },
];

const cases = rawCases.map((entry) => {
  try {
    const expected = unescape(entry.input);
    return {
      name: entry.name,
      live: entry.live,
      input: entry.input,
      expected,
      inputCodePoints: codePoints(entry.input),
      ...(entry.live ? {} : { note: 'live:false - asserted at function level only (control-character output or engine-specific error wording)' }),
    };
  } catch (err) {
    return {
      name: entry.name,
      live: false,
      input: entry.input,
      error: { name: err.name, message: err.message },
      inputCodePoints: codePoints(entry.input),
      note: 'live:false - SyntaxError message wording is engine-specific; the spec recomputes it in the browser',
    };
  }
});

const fixture = {
  source: 'src/tools/suite/data-suite.ts json-unescape branch (lines 477-482), replicated in .scratch/json-unescape-probe/probe.mjs',
  workedInput,
  workedOutput,
  unicodeInput,
  unicodeOutput,
  cases,
};

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/json-unescape/cases.json', import.meta.url));
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');

for (const entry of cases) {
  if ('expected' in entry) {
    console.log(`OK   ${entry.name}\n     input=${JSON.stringify(entry.input)} -> output=${JSON.stringify(entry.expected)}`);
  } else {
    console.log(`ERR  ${entry.name}\n     input=${JSON.stringify(entry.input)} -> ${entry.error.name}: ${entry.error.message}`);
  }
}
console.log(`worked: ${JSON.stringify(workedInput)} -> ${JSON.stringify(workedOutput)}`);
console.log(`unicode: ${JSON.stringify(unicodeInput)} -> ${JSON.stringify(unicodeOutput)}`);
console.log(`wrote ${outPath}`);
