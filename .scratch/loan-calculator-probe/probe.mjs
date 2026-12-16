// Probe replicating src/tools/suite/calc-suite.ts loan-calculator branch
// (lines 318-335), money() at lines 6-7 and num() at lines 75-78, plus
// registry defaults src/tools/suite/registry.ts lines 1224-1238:
//   principal initial 50000 min 1 label 'Loan amount'
//   rate initial 6 min 0 label 'Annual interest rate (%)'
//   years initial 10 min 1 step 1 label 'Term (years)'
//   action 'Calculate Loan'
// Equivalence is by construction: the arithmetic and Intl formatter below
// are copied from the processor; only the slug dispatch is dropped. The
// mortgage-calculator branch shares this code with different num()
// fallbacks (300000 / 30 years); the rate fallback 5 is shared.
//
// Independent cross-check: for cases whose month count n = years * 12 is a
// whole number, simulate the loan month by month (interest on the opening
// balance at the monthly rate, remainder of the unrounded payment reduces
// the balance) and require the final balance to be ~0 and the summed
// interest to match the formula's totalPaid - p, each within 0.01 (one
// cent; the unrounded payment makes the true gap floating-point dust,
// far below a cent). Cases with a fractional month count (e.g. 2.54
// years -> 30.48) are excluded from the loop check: the coded formula
// accepts a fractional exponent and never rounds n.
//
// Writes tests/fixtures/examples/loan-calculator/cases.json.

import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function loan(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const p = Math.max(1, num('principal', 50000));
  const annualRate = Math.max(0, num('rate', 5)) / 100;
  const years = Math.max(1, num('years', 10));
  const mRate = annualRate / 12;
  const n = years * 12;
  const monthlyPay = mRate === 0 ? p / n : (p * mRate * (1 + mRate) ** n) / ((1 + mRate) ** n - 1);
  const totalPaid = monthlyPay * n;
  return {
    meta: `Monthly payment: ${money(monthlyPay, '')}`,
    rows: [
      ['Metric', 'Value'],
      ['Monthly Payment', money(monthlyPay, '')],
      ['Total Repayment', money(totalPaid, '')],
      ['Total Interest', money(totalPaid - p, '')],
    ],
    raw: { p, annualRate, years, mRate, n, monthlyPay, totalPaid },
  };
}

function amortize({ p, mRate, n, monthlyPay }) {
  let balance = p;
  let totalInterest = 0;
  for (let month = 1; month <= n; month += 1) {
    const interest = balance * mRate;
    totalInterest += interest;
    balance -= monthlyPay - interest;
  }
  return { finalBalance: balance, totalInterest };
}

// name, input values as the UI would send them (missing keys only where
// noted), live = replayable through the landing stage in the spec.
const CASES = [
  ['defaults unchanged: 50000 at 6% for 10 years', { principal: '50000', rate: '6', years: '10' }, true],
  ['zero rate branch: 12000 at 0% for 1 year', { principal: '12000', rate: '0', years: '1' }, true],
  ['zero rate over the default term: 50000 at 0% for 10 years', { principal: '50000', rate: '0', years: '10' }, true],
  ['hand-checkable small loan: 1000 at 12% for 1 year', { principal: '1000', rate: '12', years: '1' }, true],
  ['fractional rate: 25000 at 4.75% for 5 years', { principal: '25000', rate: '4.75', years: '5' }, true],
  ['one year term: 20000 at 8% for 1 year', { principal: '20000', rate: '8', years: '1' }, true],
  ['fractional years whole months: 50000 at 12% for 1.5 years', { principal: '50000', rate: '12', years: '1.5' }, false],
  ['fractional years fractional months: 80000 at 9% for 2.54 years', { principal: '80000', rate: '9', years: '2.54' }, false],
  ['missing keys use the coded fallbacks 50000 / 5 / 10', {}, false],
  ['all fields empty strings read as 0 then floored', { principal: '', rate: '', years: '' }, true],
  ['principal zero floored to 1: 0 at 6% for 10 years', { principal: '0', rate: '6', years: '10' }, true],
  ['principal negative floored to 1: -5000 at 6% for 10 years', { principal: '-5000', rate: '6', years: '10' }, true],
  ['rate negative clamped to the zero branch: 12000 at -3% for 1 year', { principal: '12000', rate: '-3', years: '1' }, true],
  ['years zero floored to 1: 1000 at 12% for 0 years', { principal: '1000', rate: '12', years: '0' }, true],
  ['years negative floored to 1: 1000 at 12% for -2 years', { principal: '1000', rate: '12', years: '-2' }, true],
];

const TOLERANCE = 0.01;
const fixtureCases = [];

for (const [name, input, live] of CASES) {
  const out = loan(input);
  const { p, mRate, n, monthlyPay, totalPaid } = out.raw;
  let checkNote = 'amortization loop skipped (fractional month count)';
  if (Number.isInteger(n)) {
    const sim = amortize(out.raw);
    const formulaInterest = totalPaid - p;
    const balanceGap = Math.abs(sim.finalBalance);
    const interestGap = Math.abs(sim.totalInterest - formulaInterest);
    if (!(balanceGap < TOLERANCE)) throw new Error(`${name}: final balance ${sim.finalBalance} not within ${TOLERANCE} of 0`);
    if (!(interestGap < TOLERANCE)) throw new Error(`${name}: loop interest ${sim.totalInterest} vs formula ${formulaInterest} gap ${interestGap}`);
    checkNote = `loop final balance ${sim.finalBalance.toExponential(3)}, loop interest ${sim.totalInterest.toFixed(6)} vs formula interest ${formulaInterest.toFixed(6)} (gaps < ${TOLERANCE})`;
  }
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

// Pinned hand-checks, independent of the port above:
// 1000 at 12% for 1 year: r = 0.01, n = 12, (1.01)^12 = 1.1268250301319697,
// payment = 1000 * 0.01 * 1.1268250301319697 / 0.1268250301319697.
const hand = loan({ principal: '1000', rate: '12', years: '1' });
const handPayment = (1000 * 0.01 * 1.01 ** 12) / (1.01 ** 12 - 1);
if (Math.abs(hand.raw.monthlyPay - handPayment) > 1e-12) throw new Error('hand-check payment mismatch');
if (hand.meta !== 'Monthly payment: 88.85') throw new Error(`hand-check meta mismatch: ${hand.meta}`);
console.log(`HAND-CHECK 1000/12%/1y payment=${handPayment.toFixed(6)} meta=${JSON.stringify(hand.meta)}`);

const zero = loan({ principal: '12000', rate: '0', years: '1' });
if (zero.raw.monthlyPay !== 1000) throw new Error('zero-rate branch is not exactly P/n');
if (zero.rows[3][1] !== '0.00') throw new Error(`zero-rate interest row mismatch: ${zero.rows[3][1]}`);
console.log(`ZERO-RATE 12000/0%/1y payment=${zero.raw.monthlyPay} exactly P/n`);

const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'loan-calculator', 'cases.json');
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify({ cases: fixtureCases }, null, 2)}\n`);
console.log(`WROTE ${outPath} (${fixtureCases.length} cases)`);
