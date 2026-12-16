// Probe replicating src/tools/suite/calc-suite.ts lines 4-5 (fmt),
// 75-78 (num) and 741-749 (logarithm-calculator branch), plus registry
// defaults src/tools/suite/registry.ts 3535-3549:
//   value initial 1000, min 0.0001, step 1, label 'Value (x)'
//   base  initial 10,   min 0.01,   step 1, label 'Log base'
//   action 'Compute Logarithm', title 'Logarithm (ln, log10, log2, custom base)'
// Equivalence is by construction: arithmetic, fmt and string building are
// copied character-for-character from the processor; only slug dispatch is
// dropped. fmt(v, 6) = Intl.NumberFormat('en-US',
// { maximumFractionDigits: 6 }) — grouping commas, at most 6 decimals,
// trailing zeros dropped, no minimum fraction digits.
// Unlike the exponent branch, this one DOES refuse: the guard at line 744
// throws 'Enter x > 0 and base > 0 (base != 1).' for x <= 0, base <= 0 or
// base === 1, before any Math.log runs — so value 0 / negative and base 1
// produce that error message, never -Infinity/NaN rows. num() falls back
// (1000 / 10) only when Number(value) is not finite; an empty number field
// parses to 0 (Number('') === 0, and the workbench client sends null for an
// empty input, Number(null) === 0), so empty fields hit the guard instead.
// Hand-derived anchors asserted below: log10(1000) = 3, log2(8) = 3 via the
// custom row at base 2, log_0.5(8) = -3, log10(0.0001) = -4, log10(1e12) = 12.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);

function logarithmCalc(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const x = num('value', 1000);
  const base = num('base', 10);
  if (x <= 0 || base <= 0 || base === 1) throw new Error('Enter x > 0 and base > 0 (base != 1).');
  return {
    meta: `log_${base}(${x}) = ${fmt(Math.log(x) / Math.log(base), 6)}`,
    rows: [['Function', 'Result'], [`log_${base}(${x})`, fmt(Math.log(x) / Math.log(base), 6)], ['ln(x)', fmt(Math.log(x), 6)], ['log10(x)', fmt(Math.log10(x), 6)], ['log2(x)', fmt(Math.log2(x), 6)]],
  };
}

const ERROR = 'Enter x > 0 and base > 0 (base != 1).';

// Fixture cases: input values are the strings typed into the two spinbuttons.
const cases = [
  {
    name: 'registry defaults 1000 base 10',
    input: { value: '1000', base: '10' },
    expected: {
      meta: 'log_10(1000) = 3',
      rows: [
        ['Function', 'Result'],
        ['log_10(1000)', '3'],
        ['ln(x)', '6.907755'],
        ['log10(x)', '3'],
        ['log2(x)', '9.965784'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'value 1 is zero in every base',
    input: { value: '1', base: '10' },
    expected: {
      meta: 'log_10(1) = 0',
      rows: [
        ['Function', 'Result'],
        ['log_10(1)', '0'],
        ['ln(x)', '0'],
        ['log10(x)', '0'],
        ['log2(x)', '0'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'value e approx 2.718281828 has ln of 1',
    input: { value: '2.718281828', base: '10' },
    expected: {
      meta: 'log_10(2.718281828) = 0.434294',
      rows: [
        ['Function', 'Result'],
        ['log_10(2.718281828)', '0.434294'],
        ['ln(x)', '1'],
        ['log10(x)', '0.434294'],
        ['log2(x)', '1.442695'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'value 8 base 2 custom row is exactly 3',
    input: { value: '8', base: '2' },
    expected: {
      meta: 'log_2(8) = 3',
      rows: [
        ['Function', 'Result'],
        ['log_2(8)', '3'],
        ['ln(x)', '2.079442'],
        ['log10(x)', '0.90309'],
        ['log2(x)', '3'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'value 8 base 0.5 custom row is exactly -3',
    input: { value: '8', base: '0.5' },
    expected: {
      meta: 'log_0.5(8) = -3',
      rows: [
        ['Function', 'Result'],
        ['log_0.5(8)', '-3'],
        ['ln(x)', '2.079442'],
        ['log10(x)', '0.90309'],
        ['log2(x)', '3'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'value 1 base 0.5',
    input: { value: '1', base: '0.5' },
    expected: {
      meta: 'log_0.5(1) = -0',
      rows: [
        ['Function', 'Result'],
        ['log_0.5(1)', '-0'],
        ['ln(x)', '0'],
        ['log10(x)', '0'],
        ['log2(x)', '0'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'tiny value 0.0001 base 10',
    input: { value: '0.0001', base: '10' },
    expected: {
      meta: 'log_10(0.0001) = -4',
      rows: [
        ['Function', 'Result'],
        ['log_10(0.0001)', '-4'],
        ['ln(x)', '-9.21034'],
        ['log10(x)', '-4'],
        ['log2(x)', '-13.287712'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'large value 1000000000000 base 10',
    input: { value: '1000000000000', base: '10' },
    expected: {
      meta: 'log_10(1000000000000) = 12',
      rows: [
        ['Function', 'Result'],
        ['log_10(1000000000000)', '12'],
        ['ln(x)', '27.631021'],
        ['log10(x)', '12'],
        ['log2(x)', '39.863137'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'value 100 base 3 non-integer custom row',
    input: { value: '100', base: '3' },
    expected: {
      meta: 'log_3(100) = 4.191807',
      rows: [
        ['Function', 'Result'],
        ['log_3(100)', '4.191807'],
        ['ln(x)', '4.60517'],
        ['log10(x)', '2'],
        ['log2(x)', '6.643856'],
      ],
    },
    error: null,
    live: true,
  },
  {
    name: 'base 1 is refused',
    input: { value: '1000', base: '1' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'value 0 is refused',
    input: { value: '0', base: '10' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'value -5 is refused',
    input: { value: '-5', base: '10' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'base 0 is refused',
    input: { value: '1000', base: '0' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'base -2 is refused',
    input: { value: '1000', base: '-2' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'both fields empty are refused (empty reads as 0)',
    input: { value: '', base: '' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'empty value with base 10 is refused',
    input: { value: '', base: '10' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'empty base with value 1000 is refused',
    input: { value: '1000', base: '' },
    expected: { meta: null, rows: null },
    error: ERROR,
    live: true,
  },
  {
    name: 'non-numeric processor values fall back to 1000 and 10',
    input: { value: 'abc', base: 'xyz' },
    expected: {
      meta: 'log_10(1000) = 3',
      rows: [
        ['Function', 'Result'],
        ['log_10(1000)', '3'],
        ['ln(x)', '6.907755'],
        ['log10(x)', '3'],
        ['log2(x)', '9.965784'],
      ],
    },
    error: null,
    live: false,
  },
];

let failures = 0;
for (const entry of cases) {
  try {
    const out = logarithmCalc(entry.input);
    if (entry.error) {
      console.error(`FAIL ${entry.name}: expected error "${entry.error}", got meta "${out.meta}"`);
      failures += 1;
      continue;
    }
    assert.deepEqual(out, entry.expected);
    console.log(`PASS ${entry.name}: meta=${out.meta}`);
  } catch (err) {
    if (entry.error && err instanceof Error && err.message === entry.error) {
      console.log(`PASS ${entry.name}: error=${err.message}`);
    } else {
      console.error(`FAIL ${entry.name}: ${err.message}`);
      failures += 1;
    }
  }
}

// Probe-only shapes the spinbuttons cannot supply: missing keys fall back
// to the 1000 / 10 starts, null (the workbench client's empty-field value)
// reads as 0 and hits the guard, and 'Infinity' is not finite so it falls
// back too. Printed for the record; the fixture cases above carry the
// asserted expectations.
const probeOnly = [
  ['missing keys (fallback defaults)', {}],
  ['null values (workbench empty fields)', { value: null, base: null }],
  ['Infinity strings fall back (not finite)', { value: 'Infinity', base: 'Infinity' }],
  ['value 10 base 10 (log10 anchor 1)', { value: '10', base: '10' }],
  ['value 0.5 base 10 (negative logs)', { value: '0.5', base: '10' }],
];
for (const [name, values] of probeOnly) {
  try {
    const out = logarithmCalc(values);
    console.log(`PROBE-ONLY ${name}: meta=${out.meta} rows=${JSON.stringify(out.rows)}`);
  } catch (err) {
    console.log(`PROBE-ONLY ${name}: error=${err.message}`);
  }
}

if (failures > 0) {
  console.error(`${failures} fixture case(s) failed`);
  process.exit(1);
}

const note =
  "Cases for the logarithm-calculator branch in src/tools/suite/calc-suite.ts (lines 741-749): x = num('value', 1000), base = num('base', 10), guard `x <= 0 || base <= 0 || base === 1` throws 'Enter x > 0 and base > 0 (base != 1).' before any Math.log runs, meta `log_${base}(${x}) = ${fmt(Math.log(x) / Math.log(base), 6)}` (change of base via natural logs), rows [['Function','Result'], [custom log_base(x), ...], ['ln(x)', ...], ['log10(x)', ...], ['log2(x)', ...]] with every value formatted fmt(v, 6) (Intl en-US, maximumFractionDigits 6, thousands grouped, trailing zeros dropped). The ln/log10/log2 row labels are literal and do not change with the chosen base; only the first row substitutes the entered base and value. num() (lines 75-78) falls back (1000 / 10) only when Number(value) is not finite; empty number fields arrive from the workbench client as null and Number(null) === 0 === Number(''), so empties hit the guard and are refused, never -Infinity/NaN rows. Registry defaults are value 1000 / base 10 (src/tools/suite/registry.ts lines 3535-3549). Expectations were verified by replicating that branch in .scratch/logarithm-calculator-probe/probe.mjs. Processor-only shapes (non-numeric fallback) are marked live:false because the numeric fields do not accept that typed input.";

const fixturePath = fileURLToPath(
  new URL('../../tests/fixtures/examples/logarithm-calculator/cases.json', import.meta.url),
);
mkdirSync(new URL('../../tests/fixtures/examples/logarithm-calculator/', import.meta.url), { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify({ note, cases }, null, 2)}\n`);
console.log(`\nWrote ${cases.length} cases to tests/fixtures/examples/logarithm-calculator/cases.json`);
