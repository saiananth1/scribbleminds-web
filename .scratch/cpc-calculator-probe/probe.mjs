// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (money),
// 75-78 (num) and 471-482 (ctr/cpm/cpc branch shared by the three slugs),
// plus registry defaults src/tools/suite/registry.ts 1449-1464:
//   spend      initial 500   min 0 label 'Total spend'
//   clicks     initial 250   min 1 label 'Total clicks'
//   impressions initial 50000 min 1 label 'Impressions'
//   action 'Calculate CPC', title 'CPC Calculator'
// Equivalence is by construction: the arithmetic and Intl formatter below
// are copied character-for-character from the processor; only the slug
// dispatch is dropped. money(n, '') yields a bare two-decimal number with
// no currency prefix. There is no throw/refusal path in this branch:
// impressions are floored at 1, clicks and spend at 0 via Math.max, and
// an empty field parses (Number("")) to 0 before that floor is applied.
// CPC is clicks > 0 ? spend / clicks : 0, so zero clicks shows CPC 0.00
// rather than an error. Impressions affect CTR and CPM only, not CPC.

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function cpcCalc(values) {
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
  ['registry defaults spend 500 / clicks 250 / impressions 50000', { spend: '500', clicks: '250', impressions: '50000' }],
  ['missing keys (processor fallbacks 500 / 2400 / 100000)', {}],
  ['2450 / 980 / 70000', { spend: '2450', clicks: '980', impressions: '70000' }],
  ['900 / 4500 / 150000', { spend: '900', clicks: '4500', impressions: '150000' }],
  ['exact 200 / 100 / 10000', { spend: '200', clicks: '100', impressions: '10000' }],
  ['zero clicks 500 / 0 / 50000 (CPC branch returns 0)', { spend: '500', clicks: '0', impressions: '50000' }],
  ['zero spend 0 / 250 / 50000', { spend: '0', clicks: '250', impressions: '50000' }],
  ['zero spend and zero clicks 0 / 0 / 50000', { spend: '0', clicks: '0', impressions: '50000' }],
  ['fractional rounding 100 / 3 / 1000 (cpc 33.333...)', { spend: '100', clicks: '3', impressions: '1000' }],
  ['fractional rounding 10 / 3 / 90', { spend: '10', clicks: '3', impressions: '90' }],
  ['fractional rounding 100 / 7 / 700 (cpc 14.2857...)', { spend: '100', clicks: '7', impressions: '700' }],
  ['tiny cpc displays 0.00: 1 / 1000 / 100000', { spend: '1', clicks: '1000', impressions: '100000' }],
  ['half-cent-ish 1 / 6 / 600', { spend: '1', clicks: '6', impressions: '600' }],
  ['same spend/clicks, different impressions 500 / 250 / 10000 (CTR/CPM change, CPC same)', { spend: '500', clicks: '250', impressions: '10000' }],
  ['all empty (Number("")===0, then floors: impressions 1, clicks 0, spend 0)', { spend: '', clicks: '', impressions: '' }],
  ['empty clicks only 500 / "" / 50000', { spend: '500', clicks: '', impressions: '50000' }],
  ['empty impressions only 500 / 250 / "" (floored to 1)', { spend: '500', clicks: '250', impressions: '' }],
  ['zero impressions 500 / 250 / 0 (floored to 1)', { spend: '500', clicks: '250', impressions: '0' }],
  ['negative spend -500 / 250 / 50000 (floored to 0)', { spend: '-500', clicks: '250', impressions: '50000' }],
  ['negative clicks 500 / -10 / 50000 (floored to 0, CPC 0)', { spend: '500', clicks: '-10', impressions: '50000' }],
  ['negative impressions 500 / 250 / -5 (floored to 1)', { spend: '500', clicks: '250', impressions: '-5' }],
  ['fractional inputs 100.50 / 2.5 / 1000 (no integer rounding in processor)', { spend: '100.50', clicks: '2.5', impressions: '1000' }],
  ['large 100000 / 10000 / 1000000', { spend: '100000', clicks: '10000', impressions: '1000000' }],
  ['non-numeric spend falls back to 500: abc / 250 / 50000', { spend: 'abc', clicks: '250', impressions: '50000' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = cpcCalc(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
