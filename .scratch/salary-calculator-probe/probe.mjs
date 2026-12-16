// Probe replicating src/tools/suite/calc-suite.ts lines 6-7 (money),
// 75-78 (num) and 337-351 (salary-calculator branch), plus registry
// defaults src/tools/suite/registry.ts 1255-1266:
//   annual initial 80000 min 0 label 'Annual salary'
//   hours initial 40 min 1 label 'Hours per week'
//   action 'Convert Salary', title 'Hourly ↔ Annual Salary Converter'
// Equivalence is by construction: arithmetic and Intl formatter copied
// from processor; only slug dispatch dropped. No hourly-rate input field
// and no weeks-per-year field exist — 52 is hard-coded in the branch.

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function salaryBreakdown(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const annual = Math.max(0, num('annual', 80000));
  const hours = Math.max(1, num('hours', 40));
  return {
    meta: `${money(annual / (hours * 52), '')}/hr`,
    rows: [
      ['Period', 'Gross Pay'],
      ['Hourly', money(annual / (hours * 52), '')],
      ['Weekly', money(annual / 52, '')],
      ['Bi-weekly', money(annual / 26, '')],
      ['Monthly', money(annual / 12, '')],
      ['Annual', money(annual, '')],
    ],
  };
}

const cases = [
  ['registry defaults 80000 / 40', { annual: '80000', hours: '40' }],
  ['missing keys (fallback defaults)', {}],
  ['exact 104000 / 40', { annual: '104000', hours: '40' }],
  ['exact 52000 / 40', { annual: '52000', hours: '40' }],
  ['non-even 60000 / 40', { annual: '60000', hours: '40' }],
  ['fractional hours 70000 / 37.5', { annual: '70000', hours: '37.5' }],
  ['fractional hours 80000 / 30.5', { annual: '80000', hours: '30.5' }],
  ['25 hours 31200 / 25', { annual: '31200', hours: '25' }],
  ['zero hours floored to 1: 80000 / 0', { annual: '80000', hours: '0' }],
  ['negative hours floored to 1: 80000 / -5', { annual: '80000', hours: '-5' }],
  ['empty hours reads 0 then floors to 1', { annual: '80000', hours: '' }],
  ['zero annual 0 / 40', { annual: '0', hours: '40' }],
  ['empty annual reads 0: "" / 40', { annual: '', hours: '40' }],
  ['negative annual floored 0: -5000 / 40', { annual: '-5000', hours: '40' }],
  ['all empty 0 / floored 1', { annual: '', hours: '' }],
  ['non-numeric annual falls back 80000', { annual: 'abc', hours: '40' }],
  ['non-numeric hours falls back 40', { annual: '80000', hours: 'abc' }],
  ['tiny hourly displays 0.00? 1 / 40', { annual: '1', hours: '40' }],
  ['small 100 / 40', { annual: '100', hours: '40' }],
  ['large grouping 900000 / 40', { annual: '900000', hours: '40' }],
  ['hours 1 explicit 52000 / 1', { annual: '52000', hours: '1' }],
  ['hours 45: 90000 / 45', { annual: '90000', hours: '45' }],
  ['fractional annual 60000.50 / 40', { annual: '60000.50', hours: '40' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = salaryBreakdown(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
