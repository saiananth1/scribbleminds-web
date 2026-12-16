// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (money),
// 75-78 (num) and 471-482 (ctr/cpm/cpc branch shared by ctr/cpm/cpc slugs),
// plus registry defaults for THIS slug src/tools/suite/registry.ts 1417-1432:
//   impressions initial 100000 min 1 label 'Impressions' (primary/first field)
//   clicks      initial 2400   min 0 label 'Clicks'
//   spend       initial 500    min 0 label 'Total ad spend'
//   action 'Calculate Ad Metrics', title 'CTR, CPM & CPC Calculator'
// Equivalence is by construction: arithmetic and Intl formatter copied
// character-for-character from the processor; only slug dispatch dropped.
// money(n,'') = bare 2dp, no currency. Meta CTR 2dp, row CTR 3dp.
// Floors: impressions>=1, clicks>=0, spend>=0 via Math.max; empty parses
// Number("")=0 before floor. CPC guard: clicks>0 ? spend/clicks : 0. No throw.

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function ctrCalc(values) {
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
  ['registry defaults impressions 100000 / clicks 2400 / spend 500 (this slug)', { impressions: '100000', clicks: '2400', spend: '500' }],
  ['missing keys (processor fallbacks same 100000/2400/500)', {}],
  ['example2 50000 / 600 / 300', { impressions: '50000', clicks: '600', spend: '300' }],
  ['example3 rounding 900 / 7 / 70 (ctr 0.777...)', { impressions: '900', clicks: '7', spend: '70' }],
  ['spend-only change 100000 / 2400 / 1000 (CTR unchanged, CPM/CPC double-ish)', { impressions: '100000', clicks: '2400', spend: '1000' }],
  ['impressions double 200000 / 2400 / 500 (CTR halves, CPC unchanged)', { impressions: '200000', clicks: '2400', spend: '500' }],
  ['clicks double 100000 / 4800 / 500 (CTR doubles, CPM unchanged)', { impressions: '100000', clicks: '4800', spend: '500' }],
  ['scale same rate 10000 / 240 / 50 (same CTR/CPM/CPC as defaults)', { impressions: '10000', clicks: '240', spend: '50' }],
  ['zero clicks 100000 / 0 / 500 (CTR 0, CPC guard 0)', { impressions: '100000', clicks: '0', spend: '500' }],
  ['zero spend 100000 / 2400 / 0 (CTR unchanged)', { impressions: '100000', clicks: '2400', spend: '0' }],
  ['zero impressions 0 / 2400 / 500 (floor 1)', { impressions: '0', clicks: '2400', spend: '500' }],
  ['empty impressions "" / 2400 / 500 (floor 1)', { impressions: '', clicks: '2400', spend: '500' }],
  ['all empty', { impressions: '', clicks: '', spend: '' }],
  ['empty clicks 100000 / "" / 500', { impressions: '100000', clicks: '', spend: '500' }],
  ['negative spend 100000 / 2400 / -50 (floor 0, CTR unchanged)', { impressions: '100000', clicks: '2400', spend: '-50' }],
  ['negative clicks 100000 / -10 / 500 (floor 0)', { impressions: '100000', clicks: '-10', spend: '500' }],
  ['negative impressions -5 / 2400 / 500 (floor 1)', { impressions: '-5', clicks: '2400', spend: '500' }],
  ['tiny CTR 100000 / 1 / 500 (0.001% row, 0.00 meta)', { impressions: '100000', clicks: '1', spend: '500' }],
  ['fractional impressions 100000.5 / 2400 / 500', { impressions: '100000.5', clicks: '2400', spend: '500' }],
  ['fractional clicks 100000 / 2400.5 / 500', { impressions: '100000', clicks: '2400.5', spend: '500' }],
  ['large 1000000 / 10000 / 100000', { impressions: '1000000', clicks: '10000', spend: '100000' }],
  ['non-numeric clicks falls back 2400', { impressions: '100000', clicks: 'abc', spend: '500' }],
  ['ctr over 100: clicks>impressions 100 / 250 / 500', { impressions: '100', clicks: '250', spend: '500' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = ctrCalc(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
