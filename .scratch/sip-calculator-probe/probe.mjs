// Probe replicating src/tools/suite/calc-suite.ts sip-calculator branch
// (lines 643-655), money() at lines 6-7 and num() at lines 75-78, plus
// registry src/tools/suite/registry.ts lines 3420-3435:
//   monthly initial 500 min 0 step 50   label 'Monthly contribution ($)'
//   rate    initial 12  min 0 step 0.5  label 'Expected return (%)'
//   years   initial 10  min 1 max 60 step 1 label 'Duration (years)'
//   action 'Calculate SIP', title 'Monthly SIP Investment Calculator'
// Equivalence is by construction: the arithmetic and Intl formatter below
// are copied from the processor; only the slug dispatch is dropped.
//
// Timing (verified in code, not assumed from textbook SIP pages): the
// formula carries the trailing (1 + r) factor, i.e. an annuity-DUE -- each
// monthly deposit is treated as made at the START of its month and earns
// that month's growth. n = years * 12 is never rounded, so fractional
// years give a fractional exponent in Math.pow.
//
// Independent cross-check: for cases whose month count n is a whole
// number, accumulate month by month (deposit at the start of the month,
// then apply the monthly growth) and require the final balance to match
// the formula future value within 0.01. Cases with a fractional month
// count are excluded from the loop check.
//
// Writes tests/fixtures/examples/sip-calculator/cases.json.

import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function sip(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const monthly = Math.max(0, num('monthly', 500));
  const rate = Math.max(0, num('rate', 12));
  const years = Math.max(1, num('years', 10));
  const r = rate / 100 / 12;
  const n = years * 12;
  const fv = r === 0 ? monthly * n : monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
  const invested = monthly * n;
  return {
    meta: `Future Value: ${money(fv)}`,
    rows: [
      ['Metric', 'Amount'],
      ['Invested', money(invested)],
      ['Estimated Returns', money(fv - invested)],
      ['Total Value', money(fv)],
    ],
    raw: { monthly, rate, years, r, n, fv, invested },
  };
}

// Annuity-due accumulation: deposit at the start of each month, then grow.
function accumulate({ monthly, r, n }) {
  let balance = 0;
  for (let month = 1; month <= n; month += 1) {
    balance += monthly;
    balance *= 1 + r;
  }
  return balance;
}

// name, input values as the UI would send them (missing keys only where
// noted), live = replayable through the landing stage in the spec.
// Fractional-years inputs are probe-only: the processor accepts them
// (n is unrounded) but the Duration field is stepped by whole years.
const CASES = [
  ['defaults unchanged: 500 at 12% for 10 years', { monthly: '500', rate: '12', years: '10' }, true],
  ['zero rate branch: 500 at 0% for 10 years', { monthly: '500', rate: '0', years: '10' }, true],
  ['hand-checkable small sip: 100 at 12% for 1 year', { monthly: '100', rate: '12', years: '1' }, true],
  ['fractional years whole months: 500 at 12% for 1.5 years', { monthly: '500', rate: '12', years: '1.5' }, false],
  ['fractional years fractional months: 500 at 8% for 2.54 years', { monthly: '500', rate: '8', years: '2.54' }, false],
  ['missing keys use the coded fallbacks 500 / 12 / 10', {}, false],
  ['all fields empty strings read as 0 then floored', { monthly: '', rate: '', years: '' }, true],
  ['blank rate reads as 0%: 500 at blank% for 10 years', { monthly: '500', rate: '', years: '10' }, true],
  ['monthly zero: 0 at 12% for 10 years', { monthly: '0', rate: '12', years: '10' }, true],
  ['monthly negative floored to 0: -200 at 12% for 10 years', { monthly: '-200', rate: '12', years: '10' }, true],
  ['rate negative clamped to the zero branch: 500 at -3% for 10 years', { monthly: '500', rate: '-3', years: '10' }, true],
  ['years zero floored to 1: 100 at 12% for 0 years', { monthly: '100', rate: '12', years: '0' }, true],
  ['years negative floored to 1: 100 at 12% for -2 years', { monthly: '100', rate: '12', years: '-2' }, true],
  ['years beyond the field maximum: 100 at 5% for 61 years', { monthly: '100', rate: '5', years: '61' }, false],
];

const TOLERANCE = 0.01;
const fixtureCases = [];

for (const [name, input, live] of CASES) {
  const out = sip(input);
  const { r, n, fv, invested } = out.raw;
  let checkNote = 'accumulation loop skipped (fractional month count)';
  if (Number.isInteger(n)) {
    const loopBalance = accumulate(out.raw);
    const gap = Math.abs(loopBalance - fv);
    if (!(gap < TOLERANCE)) throw new Error(`${name}: loop balance ${loopBalance} vs formula FV ${fv} gap ${gap}`);
    checkNote = `loop balance ${loopBalance.toFixed(6)} vs formula FV ${fv.toFixed(6)} (gap ${gap.toExponential(3)} < ${TOLERANCE})`;
  }
  if (r === 0 && fv !== invested) throw new Error(`${name}: zero-rate FV ${fv} is not exactly invested ${invested}`);
  console.log(`CASE ${name} input=${JSON.stringify(input)}`);
  console.log(`  meta=${JSON.stringify(out.meta)} (${checkNote})`);
  for (const row of out.rows) console.log(`  row=${JSON.stringify(row)}`);
  fixtureCases.push({
    name,
    input,
    expected: { meta: out.meta, rows: out.rows },
    error: null,
    live,
  });
}

// Pinned hand-check, independent of the port above:
// 100/mo at 12% for 1 year: r = 0.01, n = 12, (1.01)^12 = 1.1268250301319697.
// Expected value computed by the month-by-month loop in this probe, then
// the formula output must format to the same strings.
const handLoop = accumulate({ monthly: 100, r: 0.01, n: 12 });
const hand = sip({ monthly: '100', rate: '12', years: '1' });
if (Math.abs(handLoop - hand.raw.fv) > 1e-9) throw new Error(`hand-check loop/formula mismatch: ${handLoop} vs ${hand.raw.fv}`);
if (money(handLoop) !== 'USD 1,280.93') throw new Error(`hand-check loop formats to ${money(handLoop)}, expected USD 1,280.93`);
if (hand.meta !== 'Future Value: USD 1,280.93') throw new Error(`hand-check meta mismatch: ${hand.meta}`);
if (hand.rows[1][1] !== 'USD 1,200.00' || hand.rows[2][1] !== 'USD 80.93') throw new Error(`hand-check rows mismatch: ${JSON.stringify(hand.rows)}`);
console.log(`HAND-CHECK 100/12%/1y loop=${handLoop.toFixed(6)} meta=${JSON.stringify(hand.meta)} invested=${hand.rows[1][1]} returns=${hand.rows[2][1]}`);

// Zero-rate branch: FV must equal invested exactly, returns exactly zero.
const zero = sip({ monthly: '500', rate: '0', years: '10' });
if (zero.raw.fv !== 60000 || zero.raw.invested !== 60000) throw new Error(`zero-rate raw mismatch: fv=${zero.raw.fv} invested=${zero.raw.invested}`);
if (zero.rows[2][1] !== 'USD 0.00' || zero.rows[3][1] !== 'USD 60,000.00') throw new Error(`zero-rate rows mismatch: ${JSON.stringify(zero.rows)}`);
console.log(`ZERO-RATE 500/0%/10y fv=${zero.raw.fv} exactly invested, returns row=${zero.rows[2][1]}`);

// Defaults pinned: 500 at 12% for 10 years.
const dflt = sip({ monthly: '500', rate: '12', years: '10' });
if (dflt.meta !== 'Future Value: USD 116,169.54') throw new Error(`defaults meta mismatch: ${dflt.meta}`);
if (dflt.rows[1][1] !== 'USD 60,000.00' || dflt.rows[2][1] !== 'USD 56,169.54' || dflt.rows[3][1] !== 'USD 116,169.54') {
  throw new Error(`defaults rows mismatch: ${JSON.stringify(dflt.rows)}`);
}
console.log(`DEFAULTS 500/12%/10y meta=${JSON.stringify(dflt.meta)} rows=${JSON.stringify(dflt.rows.slice(1))}`);

// Blank trap pinned: empty strings parse to 0 (Number('') === 0), so the
// num() fallbacks do NOT apply; years then floors to 1 and rate 0 takes
// the zero branch with a zero monthly amount.
const blank = sip({ monthly: '', rate: '', years: '' });
if (blank.raw.monthly !== 0 || blank.raw.rate !== 0 || blank.raw.years !== 1) throw new Error(`blank floors mismatch: ${JSON.stringify(blank.raw)}`);
if (blank.meta !== 'Future Value: USD 0.00') throw new Error(`blank meta mismatch: ${blank.meta}`);
console.log(`BLANKS monthly=${blank.raw.monthly} rate=${blank.raw.rate} years=${blank.raw.years} meta=${JSON.stringify(blank.meta)}`);

const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'sip-calculator', 'cases.json');
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify({ cases: fixtureCases }, null, 2)}\n`);
console.log(`WROTE ${outPath} (${fixtureCases.length} cases)`);
