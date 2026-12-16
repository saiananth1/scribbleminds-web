// Probe replicating src/tools/suite/calc-suite.ts shared loan/mortgage
// branch (lines 318-335), money() at lines 6-7 and num() at lines 75-78,
// with THIS slug's fallbacks, plus registry defaults
// src/tools/suite/registry.ts lines 1239-1254:
//   principal initial 300000 min 1 label 'Mortgage principal'
//   rate initial 4.5 min 0 label 'Annual interest rate (%)'
//   years initial 30 min 1 step 1 label 'Loan term (years)'
//   action 'Calculate Mortgage'
// Fallbacks differ per slug in the shared branch: mortgage principal
// 300000 / years 30 (loan-calculator: 50000 / 10); the rate fallback 5 is
// shared and differs from either registry initial (4.5 here, 6 for loan).
// Equivalence is by construction: arithmetic and Intl formatter copied
// from the processor; only slug dispatch is dropped.
//
// Independent cross-check: for cases whose month count n = years * 12 is a
// whole number, simulate the loan month by month (interest on the opening
// balance at the monthly rate, remainder of the unrounded payment reduces
// the balance) and require final balance ~0 and summed interest matching
// formula totalPaid - p, each within 0.01. Fractional-month cases (e.g.
// 2.54 years -> 30.48) are excluded: the coded formula accepts a
// fractional exponent and never rounds n.
//
// Writes tests/fixtures/examples/mortgage-calculator/cases.json.

import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function mortgage(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const p = Math.max(1, num('principal', 300000));
  const annualRate = Math.max(0, num('rate', 5)) / 100;
  const years = Math.max(1, num('years', 30));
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
  ['defaults unchanged: 300000 at 4.5% for 30 years', { principal: '300000', rate: '4.5', years: '30' }, true],
  ['same loan over 15 years: 300000 at 4.5% for 15 years', { principal: '300000', rate: '4.5', years: '15' }, true],
  ['zero rate branch: 12000 at 0% for 1 year', { principal: '12000', rate: '0', years: '1' }, true],
  ['zero rate over the default term: 300000 at 0% for 30 years', { principal: '300000', rate: '0', years: '30' }, true],
  ['fractional years fractional months: 120000 at 9% for 2.54 years', { principal: '120000', rate: '9', years: '2.54' }, false],
  ['missing keys use the coded fallbacks 300000 / 5 / 30', {}, false],
  ['all fields empty strings read as 0 then floored', { principal: '', rate: '', years: '' }, true],
  ['principal zero floored to 1: 0 at 4.5% for 30 years', { principal: '0', rate: '4.5', years: '30' }, true],
  ['principal negative floored to 1: -5000 at 4.5% for 30 years', { principal: '-5000', rate: '4.5', years: '30' }, true],
  ['rate negative clamped to the zero branch: 12000 at -3% for 1 year', { principal: '12000', rate: '-3', years: '1' }, true],
  ['years zero floored to 1: 12000 at 12% for 0 years', { principal: '12000', rate: '12', years: '0' }, true],
  ['years negative floored to 1: 12000 at 12% for -2 years', { principal: '12000', rate: '12', years: '-2' }, true],
];

const TOLERANCE = 0.01;
const fixtureCases = [];

for (const [name, input, live] of CASES) {
  const out = mortgage(input);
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
  console.log(`  meta=${JSON.stringify(out.meta)} rawMonthly=${monthlyPay} (${checkNote})`);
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
// defaults: r = 4.5 / 1200 = 0.00375, n = 360.
const def = mortgage({ principal: '300000', rate: '4.5', years: '30' });
const defPayment = (300000 * 0.00375 * 1.00375 ** 360) / (1.00375 ** 360 - 1);
if (Math.abs(def.raw.monthlyPay - defPayment) > 1e-9) throw new Error('defaults hand-check payment mismatch');
if (def.meta !== 'Monthly payment: 1,520.06') throw new Error(`defaults meta mismatch: ${def.meta}`);
if (def.rows[2][1] !== '547,220.13') throw new Error(`defaults total repayment mismatch: ${def.rows[2][1]}`);
if (def.rows[3][1] !== '247,220.13') throw new Error(`defaults total interest mismatch: ${def.rows[3][1]}`);
console.log(`HAND-CHECK defaults 300000/4.5%/30y payment=${defPayment.toFixed(6)} meta=${JSON.stringify(def.meta)} totalRepayment=${def.rows[2][1]} totalInterest=${def.rows[3][1]}`);

// 15y vs 30y same loan: r = 0.00375, n = 180.
const fifteen = mortgage({ principal: '300000', rate: '4.5', years: '15' });
const fifteenPayment = (300000 * 0.00375 * 1.00375 ** 180) / (1.00375 ** 180 - 1);
if (Math.abs(fifteen.raw.monthlyPay - fifteenPayment) > 1e-9) throw new Error('15y hand-check payment mismatch');
if (fifteen.meta !== 'Monthly payment: 2,294.98') throw new Error(`15y meta mismatch: ${fifteen.meta}`);
console.log(`HAND-CHECK 15y payment=${fifteenPayment.toFixed(6)} meta=${JSON.stringify(fifteen.meta)} totalInterest=${fifteen.rows[3][1]} interestSavedVs30y=${(def.raw.totalPaid - def.raw.p - (fifteen.raw.totalPaid - fifteen.raw.p)).toFixed(2)}`);

const zero = mortgage({ principal: '12000', rate: '0', years: '1' });
if (zero.raw.monthlyPay !== 1000) throw new Error('zero-rate branch is not exactly P/n');
if (zero.rows[3][1] !== '0.00') throw new Error(`zero-rate interest row mismatch: ${zero.rows[3][1]}`);
console.log(`ZERO-RATE 12000/0%/1y payment=${zero.raw.monthlyPay} exactly P/n`);

const empty = mortgage({ principal: '', rate: '', years: '' });
if (empty.meta !== 'Monthly payment: 0.08') throw new Error(`empty-fields meta mismatch: ${empty.meta}`);
if (empty.rows[2][1] !== '1.00' || empty.rows[3][1] !== '0.00') throw new Error('empty-fields totals mismatch');
console.log(`EMPTY-FIELDS meta=${JSON.stringify(empty.meta)} totalRepayment=${empty.rows[2][1]} totalInterest=${empty.rows[3][1]}`);

const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'mortgage-calculator', 'cases.json');
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify({ cases: fixtureCases }, null, 2)}\n`);
console.log(`WROTE ${outPath} (${fixtureCases.length} cases)`);
