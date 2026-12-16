// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (money),
// 75-78 (num) and 484-493 (freelance-rate-calculator branch), plus
// registry defaults src/tools/suite/registry.ts 1465-1480:
//   annual initial 90000 min 0 label 'Target annual income'
//   expenses initial 6000 min 0 label 'Annual overhead / expenses'
//   billableHours initial 1200 min 1 label 'Billable hours per year'
//   action 'Calculate Rate'
// Equivalence is by construction: the arithmetic and Intl formatter below
// are copied from the processor; only the slug dispatch is dropped.

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function freelanceRate(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const annual = Math.max(0, num('annual', 90000));
  const expenses = Math.max(0, num('expenses', 6000));
  const billableHours = Math.max(1, num('billableHours', 1200));
  const rate = (annual + expenses) / billableHours;
  return {
    meta: `Suggested rate: ${money(rate, '')}/hr`,
    rows: [
      ['Metric', 'Amount'],
      ['Target Income + Expenses', money(annual + expenses, '')],
      ['Minimum Hourly Rate', money(rate, '')],
      ['Day Rate (8h)', money(rate * 8, '')],
    ],
  };
}

const cases = [
  ['registry defaults 90000 / 6000 / 1200', { annual: '90000', expenses: '6000', billableHours: '1200' }],
  ['missing keys (fallback defaults)', {}],
  ['exact 66000 / 9000 / 1000', { annual: '66000', expenses: '9000', billableHours: '1000' }],
  ['non-even 85000 / 7500 / 1100 (day from unrounded rate)', { annual: '85000', expenses: '7500', billableHours: '1100' }],
  ['fractional 50000.50 / 0 / 1000', { annual: '50000.50', expenses: '0', billableHours: '1000' }],
  ['fractional billable 60000 / 6000 / 999.5', { annual: '60000', expenses: '6000', billableHours: '999.5' }],
  ['zero billable floored to 1: 90000 / 6000 / 0', { annual: '90000', expenses: '6000', billableHours: '0' }],
  ['negative billable floored to 1: 90000 / 6000 / -5', { annual: '90000', expenses: '6000', billableHours: '-5' }],
  ['empty billable reads 0 then floors to 1', { annual: '90000', expenses: '6000', billableHours: '' }],
  ['zero income+expenses 0 / 0 / 1200', { annual: '0', expenses: '0', billableHours: '1200' }],
  ['empty annual reads 0: "" / 6000 / 1200', { annual: '', expenses: '6000', billableHours: '1200' }],
  ['empty expenses reads 0: 90000 / "" / 1200', { annual: '90000', expenses: '', billableHours: '1200' }],
  ['all empty 0 / 0 / floored 1', { annual: '', expenses: '', billableHours: '' }],
  ['negative annual floored 0: -5000 / 6000 / 1200', { annual: '-5000', expenses: '6000', billableHours: '1200' }],
  ['negative expenses floored 0: 90000 / -1000 / 1200', { annual: '90000', expenses: '-1000', billableHours: '1200' }],
  ['both negative floored 0 / 0', { annual: '-1000', expenses: '-1000', billableHours: '1200' }],
  ['non-numeric annual falls back 90000', { annual: 'abc', expenses: '6000', billableHours: '1200' }],
  ['non-numeric expenses falls back 6000', { annual: '90000', expenses: 'abc', billableHours: '1200' }],
  ['non-numeric billable falls back 1200', { annual: '90000', expenses: '6000', billableHours: 'abc' }],
  ['small rate displays 0.00? 1 / 0 / 3', { annual: '1', expenses: '0', billableHours: '3' }],
  ['tiny rate 0.01 / 0 / 3 after display', { annual: '0.01', expenses: '0', billableHours: '3' }],
  ['large grouping 900000 / 60000 / 1200', { annual: '900000', expenses: '60000', billableHours: '1200' }],
  ['billable 1 explicit 48000 / 0 / 1', { annual: '48000', expenses: '0', billableHours: '1' }],
  ['defaults sum at 600 billable hours 90000 / 6000 / 600', { annual: '90000', expenses: '6000', billableHours: '600' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = freelanceRate(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
