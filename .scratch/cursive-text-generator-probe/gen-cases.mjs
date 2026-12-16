// Generates tests/fixtures/examples/cursive-text-generator/cases.json
// from the same verbatim replication used by probe.mjs.
// Reserved-hole outputs are written as \uXXXX surrogate escapes so the
// expected code points stay auditable even where no glyph is assigned.
import { writeFileSync } from 'node:fs';

function cursive(input) {
  return [...input].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d49c + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d4b6 + code - 97);
    return c;
  }).join('');
}

const RESERVED = new Set([0x1d49d, 0x1d4a0, 0x1d4a1, 0x1d4a3, 0x1d4a4, 0x1d4a7, 0x1d4a8, 0x1d4ad, 0x1d4ba, 0x1d4bc, 0x1d4c4]);

function esc(s) {
  return [...s].map((c) => {
    const cp = c.codePointAt(0);
    if (RESERVED.has(cp)) {
      const hi = c.charCodeAt(0).toString(16).padStart(4, '0');
      const lo = c.charCodeAt(1).toString(16).padStart(4, '0');
      return `\\u${hi}\\u${lo}`;
    }
    return c === '"' ? '\\"' : c === '\\' ? '\\\\' : c === '\n' ? '\\n' : c === '\t' ? '\\t' : c === '\r' ? '\\r' : c;
  }).join('');
}

function quoted(s) { return `"${esc(s)}"`; }

const cases = [
  ['worked example', 'Script Party 2026!\ncafé au lait: @party #party'],
  ['range boundaries AaZz', 'AaZz'],
  ['full digit range 0123456789', '0123456789'],
  ['reserved-hole capitals BEFHILMR', 'BEFHILMR'],
  ['reserved-hole letters in Hello ego', 'Hello ego'],
  ['unicode passthrough', 'Café Ωμέγα 😀 \u{1D49C} a\u0301'],
  ['spaces tab newline preserved', 'Line one\n\tRoom 2'],
  ['empty string', ''],
  ['whitespace only', '   \n\t'],
  ['punctuation only', '!?@#:-_'],
];

const body = cases.map(([name, input]) =>
  `    {\n      "name": ${quoted(name)},\n      "input": ${quoted(input)},\n      "expected": ${quoted(cursive(input))}\n    }`,
).join(',\n');

writeFileSync(
  'tests/fixtures/examples/cursive-text-generator/cases.json',
  `{\n  "cases": [\n${body}\n  ]\n}\n`,
);
console.log('wrote tests/fixtures/examples/cursive-text-generator/cases.json');
