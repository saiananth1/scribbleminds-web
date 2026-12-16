// Plain-JS replication of src/tools/suite/calc-suite.ts compound-interest
// branch (lines 291-316) plus money()/num() helpers (lines 4-7, 75-78).
// Constants/fallbacks copied from that code and registry.ts (defaults
// 10000 / 7 / 10 / 500 / '12').
const money = (n, currency = '') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function compoundInterest(values) {
  const p = Math.max(0, num(values, 'principal', 10000));
  const r = Math.max(0, num(values, 'rate', 7)) / 100;
  const years = Math.max(1, Math.min(100, num(values, 'years', 10)));
  const monthly = Math.max(0, num(values, 'monthly', 500));
  const n = Math.max(1, num(values, 'frequency', 12));
  const totalMonths = years * 12;
  let balance = p;
  let iterations = 0;
  for (let m = 1; m <= totalMonths; m += 1) {
    iterations += 1;
    balance += monthly;
    if (m % (12 / Math.min(12, n)) === 0) {
      balance *= 1 + r / Math.min(12, n);
    }
  }
  const contributed = p + monthly * totalMonths;
  const interest = balance - contributed;
  return {
    inputs: { p, ratePct: r * 100, years, monthly, n, totalMonths, iterations },
    meta: `Future value: ${money(balance, '')}`,
    rows: [
      ['Summary', 'Amount'],
      ['Future Balance', money(balance, '')],
      ['Total Contributions', money(contributed, '')],
      ['Total Interest Earned', money(interest, '')],
    ],
    raw: { balance, contributed, interest },
  };
}

const cases = [
  ['defaults (10000/7/10/500/12)', { principal: '10000', rate: '7', years: '10', monthly: '500', frequency: '12' }],
  ['defaults quarterly (frequency 4)', { principal: '10000', rate: '7', years: '10', monthly: '500', frequency: '4' }],
  ['defaults annually (frequency 1)', { principal: '10000', rate: '7', years: '10', monthly: '500', frequency: '1' }],
  ['known scratch case 5000/6/5/200/12', { principal: '5000', rate: '6', years: '5', monthly: '200', frequency: '12' }],
  ['clean monthly 10000/6/5/200/12', { principal: '10000', rate: '6', years: '5', monthly: '200', frequency: '12' }],
  ['clean quarterly 10000/6/5/200/4', { principal: '10000', rate: '6', years: '5', monthly: '200', frequency: '4' }],
  ['clean annually 10000/6/5/200/1', { principal: '10000', rate: '6', years: '5', monthly: '200', frequency: '1' }],
  ['no monthly 10000/5/10/0/12', { principal: '10000', rate: '5', years: '10', monthly: '0', frequency: '12' }],
  ['no monthly annually 10000/5/10/0/1', { principal: '10000', rate: '5', years: '10', monthly: '0', frequency: '1' }],
  ['zero rate 10000/0/10/500/12', { principal: '10000', rate: '0', years: '10', monthly: '500', frequency: '12' }],
  ['zero rate no monthly 10000/0/5/0/12', { principal: '10000', rate: '0', years: '5', monthly: '0', frequency: '12' }],
  ['zero years 10000/7/0/500/12 (clamp?)', { principal: '10000', rate: '7', years: '0', monthly: '500', frequency: '12' }],
  ['years 1 10000/7/1/500/12', { principal: '10000', rate: '7', years: '1', monthly: '500', frequency: '12' }],
  ['fractional years 2.5 10000/7/2.5/500/12', { principal: '10000', rate: '7', years: '2.5', monthly: '500', frequency: '12' }],
  ['fractional years 2.9 10000/7/2.9/500/12', { principal: '10000', rate: '7', years: '2.9', monthly: '500', frequency: '12' }],
  ['years 101 clamp 10000/7/101/500/12', { principal: '10000', rate: '7', years: '101', monthly: '500', frequency: '12' }],
  ['empty all', { principal: '', rate: '', years: '', monthly: '', frequency: '12' }],
  ['negative principal/rate/monthly', { principal: '-5000', rate: '-3', years: '5', monthly: '-100', frequency: '12' }],
  ['zero principal 0/6/5/200/12', { principal: '0', rate: '6', years: '5', monthly: '200', frequency: '12' }],
  ['deposit-only monthly 0/7/10/500/12', { principal: '0', rate: '7', years: '10', monthly: '500', frequency: '12' }],
  ['deposit-only quarterly 0/7/10/500/4', { principal: '0', rate: '7', years: '10', monthly: '500', frequency: '4' }],
  ['deposit-only annually 0/7/10/500/1', { principal: '0', rate: '7', years: '10', monthly: '500', frequency: '1' }],
  ['no-monthly quarterly 10000/5/10/0/4', { principal: '10000', rate: '5', years: '10', monthly: '0', frequency: '4' }],
  ['one year defaults monthly 10000/7/1/500/12', { principal: '10000', rate: '7', years: '1', monthly: '500', frequency: '12' }],
  ['one year defaults annually 10000/7/1/500/1', { principal: '10000', rate: '7', years: '1', monthly: '500', frequency: '1' }],
  ['one year deposit-only annually 0/7/1/500/1', { principal: '0', rate: '7', years: '1', monthly: '500', frequency: '1' }],
  ['one year deposit-only monthly 0/7/1/500/12', { principal: '0', rate: '7', years: '1', monthly: '500', frequency: '12' }],
];

for (const [label, values] of cases) {
  const out = compoundInterest(values);
  console.log(`\n=== ${label}`);
  console.log(`inputs(after clamps): ${JSON.stringify(out.inputs)}`);
  console.log(`meta: ${out.meta}`);
  for (const row of out.rows) console.log(`row: ${row.join(' | ')}`);
  console.log(`raw balance=${out.raw.balance} contributed=${out.raw.contributed} interest=${out.raw.interest}`);
}
