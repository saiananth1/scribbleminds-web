// Verbatim port of the number-base-converter branch in
// src/tools/suite/dev-suite.ts (lines ~276-292). Context: input arrives as
// String(values.input || ''); fromBase arrives as String(values.fromBase).
function convertBase(input, fromBase) {
  const raw = input.trim().toLowerCase();
  const base = Number(fromBase || 10);
  const cleaned = raw.replace(/^0x/, '').replace(/^0b/, '').replace(/^0o/, '');
  const num = parseInt(cleaned, base);
  if (!Number.isFinite(num) || Number.isNaN(num)) throw new Error(`Invalid base-${base} integer.`);
  return {
    meta: `Decimal ${num.toLocaleString()}`,
    rows: [
      ['Base', 'Representation'],
      ['Binary (base 2)', num.toString(2)],
      ['Octal (base 8)', num.toString(8)],
      ['Decimal (base 10)', num.toString(10)],
      ['Hexadecimal (base 16)', num.toString(16).toUpperCase()],
    ],
  };
}

import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'number-base-converter', 'cases.json');

// Hand-computed expectations (independent of the port above):
// 42 dec    -> bin 101010 (32+8+2), oct 52 (5*8+2), hex 2A, meta "Decimal 42"
// FF hex    -> 255; bin 11111111; oct 377 (192+56+7); hex FF; meta "Decimal 255"
// 0xFF hex  -> prefix stripped -> same as FF
// 1010 bin  -> 8+2=10; bin 1010; oct 12; hex A; meta "Decimal 10"
// 77 oct    -> 7*8+7=63; bin 111111; hex 3F; meta "Decimal 63"
// 0 dec     -> all "0"; meta "Decimal 0"
// -42 dec   -> toString keeps minus: -101010 / -52 / -42 / -2A; meta "Decimal -42"
// 2^53-1    -> 9007199254740991; hex 1FFFFFFFFFFFFF (1 + thirteen Fs = 53 bits);
//              bin 53 ones; oct "3" + seventeen 7s (top 2 bits = 3); grouped meta
// "  42  "  -> trimmed -> 42
// +42 dec   -> parseInt sign -> 42; +ff hex -> 255
// ff lower  -> lowercased/no-op -> 255; 0b1010 base2 -> prefix stripped -> 10;
//              0o77 base8 -> prefix stripped -> 63
// 42.9 dec  -> parseInt truncates fraction -> 42 (no error)
// 102 base2 -> parseInt stops at invalid digit -> parses leading "10" -> 2
//              (documents prefix-parse: error only when NO leading digit parses)
// refusals: "2" base2, "G" base16, "" base10, "   " base10, "0x" base16
//              (prefix stripped to "" -> NaN) all throw verbatim errors.

const BIN53 = '1'.repeat(53);
const OCT_MAX53 = '3' + '7'.repeat(17);

const validCases = [
  { name: 'decimal 42', input: '42', fromBase: '10' },
  { name: 'uppercase hex FF', input: 'FF', fromBase: '16' },
  { name: 'prefixed hex 0xFF', input: '0xFF', fromBase: '16' },
  { name: 'lowercase hex ff', input: 'ff', fromBase: '16' },
  { name: 'binary 1010', input: '1010', fromBase: '2' },
  { name: 'octal 77', input: '77', fromBase: '8' },
  { name: 'zero', input: '0', fromBase: '10' },
  { name: 'negative decimal -42', input: '-42', fromBase: '10' },
  { name: 'max safe integer 2^53-1', input: '9007199254740991', fromBase: '10' },
  { name: 'surrounding whitespace', input: '  42  ', fromBase: '10' },
  { name: 'explicit plus sign decimal', input: '+42', fromBase: '10' },
  { name: 'explicit plus sign hex', input: '+ff', fromBase: '16' },
  { name: 'prefixed binary 0b1010', input: '0b1010', fromBase: '2' },
  { name: 'prefixed octal 0o77', input: '0o77', fromBase: '8' },
  { name: 'fraction truncated 42.9', input: '42.9', fromBase: '10' },
  { name: 'leading digits only 102 base 2', input: '102', fromBase: '2' },
];

const expected = {
  'decimal 42': {
    meta: 'Decimal 42',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '101010'], ['Octal (base 8)', '52'], ['Decimal (base 10)', '42'], ['Hexadecimal (base 16)', '2A']],
  },
  'uppercase hex FF': {
    meta: 'Decimal 255',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '11111111'], ['Octal (base 8)', '377'], ['Decimal (base 10)', '255'], ['Hexadecimal (base 16)', 'FF']],
  },
  'prefixed hex 0xFF': {
    meta: 'Decimal 255',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '11111111'], ['Octal (base 8)', '377'], ['Decimal (base 10)', '255'], ['Hexadecimal (base 16)', 'FF']],
  },
  'lowercase hex ff': {
    meta: 'Decimal 255',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '11111111'], ['Octal (base 8)', '377'], ['Decimal (base 10)', '255'], ['Hexadecimal (base 16)', 'FF']],
  },
  'binary 1010': {
    meta: 'Decimal 10',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '1010'], ['Octal (base 8)', '12'], ['Decimal (base 10)', '10'], ['Hexadecimal (base 16)', 'A']],
  },
  'octal 77': {
    meta: 'Decimal 63',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '111111'], ['Octal (base 8)', '77'], ['Decimal (base 10)', '63'], ['Hexadecimal (base 16)', '3F']],
  },
  zero: {
    meta: 'Decimal 0',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '0'], ['Octal (base 8)', '0'], ['Decimal (base 10)', '0'], ['Hexadecimal (base 16)', '0']],
  },
  'negative decimal -42': {
    meta: 'Decimal -42',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '-101010'], ['Octal (base 8)', '-52'], ['Decimal (base 10)', '-42'], ['Hexadecimal (base 16)', '-2A']],
  },
  'max safe integer 2^53-1': {
    meta: 'Decimal 9,007,199,254,740,991',
    rows: [['Base', 'Representation'], ['Binary (base 2)', BIN53], ['Octal (base 8)', OCT_MAX53], ['Decimal (base 10)', '9007199254740991'], ['Hexadecimal (base 16)', '1FFFFFFFFFFFFF']],
  },
  'surrounding whitespace': {
    meta: 'Decimal 42',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '101010'], ['Octal (base 8)', '52'], ['Decimal (base 10)', '42'], ['Hexadecimal (base 16)', '2A']],
  },
  'explicit plus sign decimal': {
    meta: 'Decimal 42',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '101010'], ['Octal (base 8)', '52'], ['Decimal (base 10)', '42'], ['Hexadecimal (base 16)', '2A']],
  },
  'explicit plus sign hex': {
    meta: 'Decimal 255',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '11111111'], ['Octal (base 8)', '377'], ['Decimal (base 10)', '255'], ['Hexadecimal (base 16)', 'FF']],
  },
  'prefixed binary 0b1010': {
    meta: 'Decimal 10',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '1010'], ['Octal (base 8)', '12'], ['Decimal (base 10)', '10'], ['Hexadecimal (base 16)', 'A']],
  },
  'prefixed octal 0o77': {
    meta: 'Decimal 63',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '111111'], ['Octal (base 8)', '77'], ['Decimal (base 10)', '63'], ['Hexadecimal (base 16)', '3F']],
  },
  'fraction truncated 42.9': {
    meta: 'Decimal 42',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '101010'], ['Octal (base 8)', '52'], ['Decimal (base 10)', '42'], ['Hexadecimal (base 16)', '2A']],
  },
  'leading digits only 102 base 2': {
    meta: 'Decimal 2',
    rows: [['Base', 'Representation'], ['Binary (base 2)', '10'], ['Octal (base 8)', '2'], ['Decimal (base 10)', '2'], ['Hexadecimal (base 16)', '2']],
  },
};

const cases = validCases.map(({ name, input, fromBase }) => {
  const got = convertBase(input, fromBase);
  assert.deepEqual(got.meta, expected[name].meta, `${name}: meta`);
  assert.deepEqual(got.rows, expected[name].rows, `${name}: rows`);
  return { name, input, fromBase, meta: got.meta, rows: got.rows };
});

const refusalInputs = [
  { name: 'invalid binary digit 2', input: '2', fromBase: '2', error: 'Invalid base-2 integer.' },
  { name: 'invalid hex digit G', input: 'G', fromBase: '16', error: 'Invalid base-16 integer.' },
  { name: 'empty input', input: '', fromBase: '10', error: 'Invalid base-10 integer.' },
  { name: 'whitespace only', input: '   ', fromBase: '10', error: 'Invalid base-10 integer.' },
  { name: 'bare 0x prefix', input: '0x', fromBase: '16', error: 'Invalid base-16 integer.' },
];

const refusals = refusalInputs.map(({ name, input, fromBase, error }) => {
  assert.throws(() => convertBase(input, fromBase), (err) => {
    assert.equal(String(err && err.message), error, `${name}: error verbatim`);
    return true;
  }, `${name}: throws`);
  return { name, input, fromBase, error };
});

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ cases, refusals }, null, 2) + '\n');
console.log(`ok: ${cases.length} cases, ${refusals.length} refusals -> ${outPath}`);
