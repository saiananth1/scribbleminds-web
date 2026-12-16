// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (fmt/money),
// 75-78 (num) and 621-630 (cagr-calculator branch), plus registry defaults
// src/tools/suite/registry.ts 3388-3403:
//   start initial 10000 min 0.01 label 'Initial value'
//   end   initial 18500 min 0.01 label 'Ending value'
//   years initial 5     min 0.1  label 'Years'
//   action 'Calculate CAGR', title 'CAGR Compound Annual Growth Calculator'
// Equivalence is by construction: the arithmetic and Intl formatters below
// are copied character-for-character from the processor; only the slug
// dispatch is dropped. fmt uses maximumFractionDigits only (no minimum),
// so trailing zeros are trimmed; money always shows 2 decimals with a
// "USD " prefix. There is no throw/refusal path in this branch: start and
// end are floored at 0.01 and years at 0.1 via Math.max, and an empty
// field parses (Number("")) to 0 before that floor is applied.

const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function cagrCalc(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const start = Math.max(0.01, num('start', 10000));
  const end = Math.max(0.01, num('end', 18500));
  const years = Math.max(0.1, num('years', 5));
  const cagr = (Math.pow(end / start, 1 / years) - 1) * 100;
  return {
    meta: `CAGR: ${fmt(cagr, 2)}% per year`,
    rows: [['Metric', 'Value'], ['Start Value', money(start)], ['End Value', money(end)], ['Years', fmt(years, 2)], ['CAGR', `${fmt(cagr, 3)}%`]],
  };
}

const cases = [
  ['registry defaults 10000 / 18500 / 5', { start: '10000', end: '18500', years: '5' }],
  ['missing keys (fallback defaults)', {}],
  ['doubling in 7y 10000 / 20000 / 7', { start: '10000', end: '20000', years: '7' }],
  ['10000 / 25000 / 8', { start: '10000', end: '25000', years: '8' }],
  ['decline 10000 / 5000 / 5', { start: '10000', end: '5000', years: '5' }],
  ['flat 10000 / 10000 / 5', { start: '10000', end: '10000', years: '5' }],
  ['fractional years 10000 / 15000 / 2.5', { start: '10000', end: '15000', years: '2.5' }],
  ['10000 / 19000 / 3', { start: '10000', end: '19000', years: '3' }],
  ['endpoint shift: 10000 / 19000 / 2 (same endpoints, shorter span)', { start: '10000', end: '19000', years: '2' }],
  ['100 / 200 / 7 (doubling, small values)', { start: '100', end: '200', years: '7' }],
  ['zero start floored 0 / 18500 / 5', { start: '0', end: '18500', years: '5' }],
  ['zero end floored 10000 / 0 / 5', { start: '10000', end: '0', years: '5' }],
  ['zero years floored 10000 / 18500 / 0', { start: '10000', end: '18500', years: '0' }],
  ['negative start floored -500 / 18500 / 5', { start: '-500', end: '18500', years: '5' }],
  ['negative end floored 10000 / -100 / 5', { start: '10000', end: '-100', years: '5' }],
  ['negative years floored 10000 / 18500 / -2', { start: '10000', end: '18500', years: '-2' }],
  ['all empty (Number("")===0, then floors)', { start: '', end: '', years: '' }],
  ['empty start only', { start: '', end: '18500', years: '5' }],
  ['empty years only', { start: '10000', end: '18500', years: '' }],
  ['tiny below floors 0.001 / 0.001 / 0.01', { start: '0.001', end: '0.001', years: '0.01' }],
  ['years exactly at floor 10000 / 11000 / 0.1', { start: '10000', end: '11000', years: '0.1' }],
  ['non-numeric start falls back to 10000', { start: 'abc', end: '18500', years: '5' }],
  ['non-numeric end falls back to 18500', { start: '10000', end: 'abc', years: '5' }],
  ['non-numeric years falls back to 5', { start: '10000', end: '18500', years: 'abc' }],
  ['large 100000 / 1000000 / 5', { start: '100000', end: '1000000', years: '5' }],
  ['10x in 10y 10000 / 100000 / 10', { start: '10000', end: '100000', years: '10' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = cagrCalc(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
