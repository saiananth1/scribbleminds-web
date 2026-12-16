// Plain-JS replication of src/tools/suite/calc-suite.ts conversion-rate branch.
// Source (exact):
//   const fmt = (n, decimals=2) => new Intl.NumberFormat('en-US',{maximumFractionDigits:decimals}).format(n);
//   const num = (k, fallback=0) => { const v = Number(values[k]); return Number.isFinite(v) ? v : fallback; };
//   if (slug === 'conversion-rate') {
//     const visitors = Math.max(1, num('visitors', 5000));
//     const conversions = Math.max(0, num('conversions', 165));
//     const cvr = (conversions / visitors) * 100;
//     return { meta: `Conversion Rate: ${cvr.toFixed(2)}%`, rows: [['Visitors', fmt(visitors,0)], ['Conversions', fmt(conversions,0)], ['Conversion Rate', `${cvr.toFixed(2)}%`]] };
//   }
// Registry (src/tools/suite/registry.ts conversion-rate entry):
//   visitors initial 5000 min 1 step 100 label 'Total visitors / sessions'
//   conversions initial 165 min 0 step 5 label 'Completed conversions'
//   action 'Calculate CVR', title 'Funnel Conversion Rate Calculator'
// NOTE: despite the title, there are NO funnel stages, no dynamic rows,
// no editable stage names, and no per-step vs overall outputs in code.
// Exactly two numeric fields and one division.
const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);

function calc(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const visitors = Math.max(1, num('visitors', 5000));
  const conversions = Math.max(0, num('conversions', 165));
  const cvr = (conversions / visitors) * 100;
  return {
    meta: `Conversion Rate: ${cvr.toFixed(2)}%`,
    rows: [
      ['Visitors', fmt(visitors, 0)],
      ['Conversions', fmt(conversions, 0)],
      ['Conversion Rate', `${cvr.toFixed(2)}%`],
    ],
    _raw: { visitors, conversions, cvr },
  };
}

const cases = [
  ['defaults', { visitors: '5000', conversions: '165' }],
  ['ledger-clean 12800/704', { visitors: '12800', conversions: '704' }],
  ['non-even 12345/678', { visitors: '12345', conversions: '678' }],
  ['non-even 900/7', { visitors: '900', conversions: '7' }],
  ['tiny 100000/1', { visitors: '100000', conversions: '1' }],
  ['funnel-pair-A 10000/2500', { visitors: '10000', conversions: '2500' }],
  ['funnel-pair-B 2500/500', { visitors: '2500', conversions: '500' }],
  ['funnel-first-to-last 10000/500', { visitors: '10000', conversions: '500' }],
  ['equal 1000/1000', { visitors: '1000', conversions: '1000' }],
  ['increasing 100/250 (>100%)', { visitors: '100', conversions: '250' }],
  ['increasing 500/750 (>100%)', { visitors: '500', conversions: '750' }],
  ['zero conversions 5000/0', { visitors: '5000', conversions: '0' }],
  ['zero visitors floor1 0/165', { visitors: '0', conversions: '165' }],
  ['zero visitors floor1 0/0', { visitors: '0', conversions: '0' }],
  ['empty both', { visitors: '', conversions: '' }],
  ['empty visitors only', { visitors: '', conversions: '165' }],
  ['empty conversions only', { visitors: '5000', conversions: '' }],
  ['negative visitors -5000/165', { visitors: '-5000', conversions: '165' }],
  ['negative conversions 5000/-10', { visitors: '5000', conversions: '-10' }],
  ['negative both -5000/-10', { visitors: '-5000', conversions: '-10' }],
  ['fractional visitors 5000.5/165', { visitors: '5000.5', conversions: '165' }],
  ['fractional conversions 5000/165.5', { visitors: '5000', conversions: '165.5' }],
  ['fractional conversions 5000/165.9', { visitors: '5000', conversions: '165.9' }],
  ['missing keys (fallback path)', {}],
  ['non-numeric (fallback path)', { visitors: 'abc', conversions: 'xyz' }],
  ['undefined values (fallback path)', { visitors: undefined, conversions: undefined }],
  ['large 1000000/12345', { visitors: '1000000', conversions: '12345' }],
];

for (const [name, values] of cases) {
  const r = calc(values);
  console.log(JSON.stringify({ name, values, meta: r.meta, rows: r.rows, raw: r._raw }));
}

// Equivalence checks against .scratch/results/conversion-rate.json live runs
const checks = [
  [{ visitors: '5000', conversions: '165' }, 'Conversion Rate: 3.30%'],
  [{ visitors: '12800', conversions: '704' }, 'Conversion Rate: 5.50%'],
  [{ visitors: '12345', conversions: '678' }, 'Conversion Rate: 5.49%'],
];
for (const [v, expected] of checks) {
  const got = calc(v).meta;
  console.log(`CHECK ${got === expected ? 'PASS' : 'FAIL'} expected=${expected} got=${got}`);
}
