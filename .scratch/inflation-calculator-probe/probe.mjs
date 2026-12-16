// Plain-JS replication of the inflation-calculator branch in
// src/tools/suite/calc-suite.ts (lines 657-671) plus the shared money()
// formatter (lines 6-7) and num() reader (lines 75-78), copied verbatim.
// Registry (src/tools/suite/registry.ts lines 3436-3451): action
// "Calculate Purchasing Power"; fields amount initial 1000 min 0 step 50,
// rate initial 3.5 step 0.1 with NO min, years initial 10 min 0 max 100
// step 1; labels "Today amount ($)", "Annual inflation (%)", "Years".
// Equivalence: this probe runs the same arithmetic in Node -- annual
// discrete compounding via Math.pow(1 + rate / 100, years), and Intl
// en-US formatting with a literal "USD " prefix and two decimals -- so
// its meta/rows strings are byte-identical to the processor output.
// Raw UI values: an empty number field arrives as null from the
// workbench (Number(null) === 0, finite, so the fallback is NOT used).
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function processInflation(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const amount = Math.max(0, num('amount', 1000));
  const rate = num('rate', 3.5);
  const years = Math.max(0, num('years', 10));
  const futureEquivalent = amount * Math.pow(1 + rate / 100, years);
  const purchasingPower = amount / Math.pow(1 + rate / 100, years);
  return {
    meta: `${money(amount)} → ${money(purchasingPower)} today's power in ${years}y`,
    rows: [
      ['Metric', 'Value'],
      ['Cost after inflation', money(futureEquivalent)],
      ['Real purchasing power of fixed amount', money(purchasingPower)],
    ],
  };
}

// Independent hand-derivation: multiply the yearly factor in one at a
// time instead of Math.pow, then format the same way. All cases below
// use whole years, so the loop must land on the identical cents.
function independent(yearAmount, ratePercent, wholeYears) {
  let factor = 1;
  for (let i = 0; i < wholeYears; i += 1) factor *= 1 + ratePercent / 100;
  return {
    factor,
    future: money(yearAmount * factor),
    purchasing: money(yearAmount / factor),
  };
}

// Typed UI strings -> raw values as the workbench delivers them.
const raw = (s) => (s === '' ? null : Number(s));

// name, typed amount, typed rate, typed years, hand-derived factor comment
const specs = [
  // 1.035^10 = 1.410598760...; 1000 x factor = 1410.60 (rounded),
  // 1000 / factor = 708.92 (rounded).
  ['defaults unchanged 1000 at 3.5% for 10 years', '1000', '3.5', '10'],
  // Any rate: (1 + r)^0 = 1, so both directions return the amount.
  ['zero years identity 1000 at 3.5% for 0 years', '1000', '3.5', '0'],
  // (1 + 0)^10 = 1, so both directions return the amount.
  ['zero rate identity 1000 at 0% for 10 years', '1000', '0', '10'],
  // 1.1^30 = 17.449402268...; 1000 x factor and 1000 / factor follow.
  ['ten percent for thirty years 1000 at 10% for 30 years', '1000', '10', '30'],
  // 0 x factor = 0 and 0 / factor = 0 at any positive factor.
  ['zero amount 0 at 3.5% for 10 years', '0', '3.5', '10'],
  // Processor does not floor rate, so -1 is accepted (deflation):
  // 0.99^10 = 0.904382075...; future < amount < purchasing power.
  ['negative rate deflation 1000 at -1% for 10 years', '1000', '-1', '10'],
  // 1.035^100 = 31.191407983...; the registry field max is 100 years.
  ['hundred years 1000 at 3.5% for 100 years', '1000', '3.5', '100'],
  // 1.035^5 = 1.187686306...; halfway point of the default run.
  ['five years 1000 at 3.5% for 5 years', '1000', '3.5', '5'],
  // Empty fields arrive as null and read as 0 (the 1000 / 3.5 / 10
  // fallbacks are not used), then amount and years floor at 0.
  ['all fields empty read as zero', '', '', ''],
];

// Hand-derived expected strings, from the factors in the spec comments:
// future = 1000 x factor and purchasing = 1000 / factor (0 for a zero
// amount), each formatted with money() and rounded by Intl to cents.
const EXPECTED = {
  'defaults unchanged 1000 at 3.5% for 10 years': {
    meta: "USD 1,000.00 → USD 708.92 today's power in 10y",
    future: 'USD 1,410.60',
    purchasing: 'USD 708.92',
  },
  'zero years identity 1000 at 3.5% for 0 years': {
    meta: "USD 1,000.00 → USD 1,000.00 today's power in 0y",
    future: 'USD 1,000.00',
    purchasing: 'USD 1,000.00',
  },
  'zero rate identity 1000 at 0% for 10 years': {
    meta: "USD 1,000.00 → USD 1,000.00 today's power in 10y",
    future: 'USD 1,000.00',
    purchasing: 'USD 1,000.00',
  },
  'ten percent for thirty years 1000 at 10% for 30 years': {
    meta: "USD 1,000.00 → USD 57.31 today's power in 30y",
    future: 'USD 17,449.40',
    purchasing: 'USD 57.31',
  },
  'zero amount 0 at 3.5% for 10 years': {
    meta: "USD 0.00 → USD 0.00 today's power in 10y",
    future: 'USD 0.00',
    purchasing: 'USD 0.00',
  },
  'negative rate deflation 1000 at -1% for 10 years': {
    meta: "USD 1,000.00 → USD 1,105.73 today's power in 10y",
    future: 'USD 904.38',
    purchasing: 'USD 1,105.73',
  },
  'hundred years 1000 at 3.5% for 100 years': {
    meta: "USD 1,000.00 → USD 32.06 today's power in 100y",
    future: 'USD 31,191.41',
    purchasing: 'USD 32.06',
  },
  'five years 1000 at 3.5% for 5 years': {
    meta: "USD 1,000.00 → USD 841.97 today's power in 5y",
    future: 'USD 1,187.69',
    purchasing: 'USD 841.97',
  },
  'all fields empty read as zero': {
    meta: "USD 0.00 → USD 0.00 today's power in 0y",
    future: 'USD 0.00',
    purchasing: 'USD 0.00',
  },
};

const cases = specs.map(([name, amount, rate, years]) => {
  const values = { amount: raw(amount), rate: raw(rate), years: raw(years) };
  const { meta, rows } = processInflation(values);
  const ind = independent(Number(amount), Number(rate), Number(years));
  assert.equal(rows[1][1], ind.future, `${name}: future mismatch vs loop factor ${ind.factor}`);
  assert.equal(rows[2][1], ind.purchasing, `${name}: purchasing mismatch vs loop factor ${ind.factor}`);
  const expected = EXPECTED[name];
  assert.equal(meta, expected.meta, `${name}: meta mismatch vs hand-derived literal`);
  assert.equal(rows[1][1], expected.future, `${name}: future mismatch vs hand-derived literal`);
  assert.equal(rows[2][1], expected.purchasing, `${name}: purchasing mismatch vs hand-derived literal`);
  console.log(`${name}: factor=${ind.factor} meta=${JSON.stringify(meta)} rows=${JSON.stringify(rows)}`);
  return {
    name,
    input: { amount, rate, years },
    expected: { meta, rows },
    error: null,
    live: true,
  };
});

const out = fileURLToPath(new URL('../../tests/fixtures/examples/inflation-calculator/cases.json', import.meta.url));
mkdirSync(new URL('../../tests/fixtures/examples/inflation-calculator/', import.meta.url), { recursive: true });
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
