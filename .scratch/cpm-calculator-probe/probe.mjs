// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (money),
// 75-78 (num) and 471-482 (ctr/cpm/cpc shared branch), plus registry
// defaults src/tools/suite/registry.ts 1433-1448:
//   impressions initial 100000 min 1 label 'Impressions'
//   spend       initial 500    min 0 label 'Ad spend'
//   clicks      initial 2000   min 0 label 'Clicks'
//   action 'Calculate CPM', title 'CPM Calculator'
// Equivalence is by construction: arithmetic, guards/clamps and the Intl
// money formatter below are copied from the processor; only slug dispatch
// is dropped. money(n,'') has no currency prefix and always shows 2 decimals.
// meta uses ctr.toFixed(2); the CTR row uses toFixed(3). No throw/refusal
// path: impressions floored at 1, spend/clicks at 0 via Math.max; an empty
// field parses (Number("")) to 0 before floors. CPC guards clicks>0 else 0.

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function calc(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const impressions = Math.max(1, num('impressions', 100000));
  const clicks = Math.max(0, num('clicks', 2400));
  const spend = Math.max(0, num('spend', 500));
  const ctr = (clicks / impressions) * 100;
  const cpm = (spend / impressions) * 1000;
  const cpc = clicks > 0 ? spend / clicks : 0;
  return {
    meta: `CTR ${ctr.toFixed(2)}% · CPM ${money(cpm, '')} · CPC ${money(cpc, '')}`,
    rows: [['Metric', 'Value'], ['CTR (Click-Through Rate)', `${ctr.toFixed(3)}%`], ['CPM (Cost per 1,000 Impr.)', money(cpm, '')], ['CPC (Cost per Click)', money(cpc, '')]],
  };
}

const cases = [
  ['registry defaults 100000 / 500 / 2000', { impressions: '100000', spend: '500', clicks: '2000' }],
  ['missing keys (processor fallbacks 100000 / 500 / 2400)', {}],
  ['100 spend / 50000 imp / 500 clicks', { impressions: '50000', spend: '100', clicks: '500' }],
  ['600 spend / 150000 imp / 4500 clicks', { impressions: '150000', spend: '600', clicks: '4500' }],
  ['333 spend / 100000 imp / 1234 clicks (rounding)', { impressions: '100000', spend: '333', clicks: '1234' }],
  ['1 spend / 3 imp / 1 click (rounding)', { impressions: '3', spend: '1', clicks: '1' }],
  ['zero impressions 0 / 500 / 2000', { impressions: '0', spend: '500', clicks: '2000' }],
  ['empty impressions / 500 / 2000', { impressions: '', spend: '500', clicks: '2000' }],
  ['negative impressions -10 / 500 / 2000', { impressions: '-10', spend: '500', clicks: '2000' }],
  ['fractional impressions 100000.5 / 500 / 2000', { impressions: '100000.5', spend: '500', clicks: '2000' }],
  ['fractional impressions 33333 / 500 / 666', { impressions: '33333', spend: '500', clicks: '666' }],
  ['zero spend 100000 / 0 / 2000', { impressions: '100000', spend: '0', clicks: '2000' }],
  ['negative spend 100000 / -50 / 2000', { impressions: '100000', spend: '-50', clicks: '2000' }],
  ['zero clicks 100000 / 500 / 0', { impressions: '100000', spend: '500', clicks: '0' }],
  ['empty clicks 100000 / 500 / ""', { impressions: '100000', spend: '500', clicks: '' }],
  ['negative clicks 100000 / 500 / -5', { impressions: '100000', spend: '500', clicks: '-5' }],
  ['all empty', { impressions: '', spend: '', clicks: '' }],
  ['impressions exactly 1 / 500 / 2000', { impressions: '1', spend: '500', clicks: '2000' }],
  ['non-numeric impressions falls back to 100000', { impressions: 'abc', spend: '500', clicks: '2000' }],
  ['non-numeric spend falls back to 500', { impressions: '100000', spend: 'abc', clicks: '2000' }],
  ['non-numeric clicks falls back to 2400', { impressions: '100000', spend: '500', clicks: 'abc' }],
  ['large 5000 / 1000000 / 10000', { impressions: '1000000', spend: '5000', clicks: '10000' }],
  ['same CPM scaled 50 / 10000 / 200', { impressions: '10000', spend: '50', clicks: '200' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = calc(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
