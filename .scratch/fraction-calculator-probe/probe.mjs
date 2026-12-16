// Plain-JS replication of the fraction-calculator branch in
// src/tools/suite/calc-suite.ts (lines 758-767) plus the shared gcd()
// helper (lines 15-22) and num() reader (lines 75-78), copied verbatim.
// Registry (src/tools/suite/registry.ts lines 3565-3579): fields
// numerator initial 36 step 1, denominator initial 48 step 1, no min/max;
// action "Simplify Fraction"; title "Fraction Simplifier & Decimal Converter".
// Equivalence: this probe runs the same arithmetic (Math.trunc, Euclidean
// gcd on Math.abs values, (n/d).toFixed(4/6), ((n/d)*100).toFixed(4)) in
// Node, so its meta/rows strings are byte-identical to the processor output
// for the same numeric values. Raw UI values: an empty number field arrives
// as null (Number(null) === 0, finite, so no fallback); a non-finite parsed
// value takes the 36 / 48 fallback.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

function processFraction(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const n = Math.trunc(num('numerator', 36));
  const d = Math.trunc(num('denominator', 48));
  if (d === 0) throw new Error('Denominator cannot be zero.');
  const g = gcd(n, d);
  return {
    gcd: g,
    meta: `${n}/${d} = ${n / g}/${d / g} (${(n / d).toFixed(4)})`,
    rows: [
      ['Simplified Fraction', `${n / g}/${d / g}`],
      ['Decimal', (n / d).toFixed(6)],
      ['Percentage', `${((n / d) * 100).toFixed(4)}%`],
    ],
  };
}

// Typed UI strings -> raw values as the workbench delivers them.
const raw = (s) => (s === '' ? null : Number(s));

// name, typed numerator, typed denominator, live-replayable in the browser?
const specs = [
  ['defaults unchanged 36 over 48', '36', '48', true],
  ['reducible 125 over 200', '125', '200', true],
  ['already in lowest terms 7 over 11', '7', '11', true],
  ['improper fraction stays improper 7 over 2', '7', '2', true],
  ['improper reducible 54 over 12', '54', '12', true],
  ['repeating decimal 1 over 3', '1', '3', true],
  ['longer repeating decimal 1 over 7', '1', '7', true],
  ['terminating decimal 5 over 16', '5', '16', true],
  ['negative numerator -6 over 8', '-6', '8', true],
  ['negative denominator 6 over -8 keeps its sign', '6', '-8', true],
  ['both negative -6 over -8', '-6', '-8', true],
  ['zero numerator 0 over 5', '0', '5', true],
  ['zero numerator negative denominator 0 over -5', '0', '-5', true],
  ['decimal inputs truncated 36.9 over 48.9', '36.9', '48.9', true],
  ['negative decimal inputs truncated toward zero -6.9 over 8.9', '-6.9', '8.9', true],
  ['huge values with a large common factor', '999999999', '333333333', true],
  ['rounding up at six places 2 over 3', '2', '3', true],
  ['tiny fraction displays as zero to six places 1 over 3000000', '1', '3000000', true],
  ['zero denominator refused 5 over 0', '5', '0', true],
  ['fractional denominator truncated to zero 5 over 0.5', '5', '0.5', true],
  ['empty denominator refused', '5', '', true],
  ['empty numerator reads as zero', '', '48', true],
  ['both fields empty refused', '', '', true],
  // Processor-only: values past Number.MAX_SAFE_INTEGER lose integer
  // precision as doubles, and a typed Infinity cannot be entered into the
  // number fields, so these are asserted from the fixture, not replayed.
  ['beyond safe integer precision', '9007199254740993', '2', false],
  ['non-finite values take the 36 over 48 fallback', 'Infinity', 'Infinity', false],
];

const cases = specs.map(([name, numerator, denominator, live]) => {
  const values = { numerator: raw(numerator), denominator: raw(denominator) };
  try {
    const { gcd: g, meta, rows } = processFraction(values);
    console.log(`${name}: gcd=${g} meta=${JSON.stringify(meta)} rows=${JSON.stringify(rows)}`);
    return { name, input: { numerator, denominator }, expected: { meta, rows }, error: null, live };
  } catch (err) {
    console.log(`${name}: error=${JSON.stringify(err.message)}`);
    return { name, input: { numerator, denominator }, expected: null, error: err.message, live };
  }
});

const out = fileURLToPath(new URL('../../tests/fixtures/examples/fraction-calculator/cases.json', import.meta.url));
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
