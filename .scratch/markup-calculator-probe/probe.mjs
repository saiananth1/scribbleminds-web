// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (fmt/money),
// 75-78 (num) and 417-426 (profit-margin / markup-calculator shared branch),
// plus registry defaults src/tools/suite/registry.ts:1365-1376:
//   cost  initial 60  min 0    label 'Cost'
//   price initial 100 min 0.01 label 'Sale price'
//   action 'Calculate Markup', title 'Markup Calculator'
// Equivalence is by construction: arithmetic, guards/clamps and the Intl
// formatters below are copied from the processor; only slug dispatch is
// dropped. fmt() uses maximumFractionDigits only (no minimum), so trailing
// zeros are trimmed: 40% not 40.00%. money(n, '') has no currency prefix
// and always shows two decimals. markup guards cost>0 else 0, so a zero
// cost yields Markup 0% (never Infinity/NaN). price is floored by
// Math.max(0.01, ...) so margin never divides by zero. An empty field
// arrives as Number('') === 0 (finite) BEFORE the floors, not as the
// processor fallback; only a non-finite parse (e.g. 'abc' -> NaN) uses
// the fallback (cost 60, price 100).

import { mkdir, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';

const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function markupCalculator(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const price = Math.max(0.01, num('price', 100));
  const cost = Math.max(0, num('cost', 60));
  const profit = price - cost;
  const margin = (profit / price) * 100;
  const markup = cost > 0 ? (profit / cost) * 100 : 0;
  return {
    meta: `Margin ${fmt(margin, 2)}% · Markup ${fmt(markup, 2)}%`,
    rows: [['Metric', 'Value'], ['Sale Price', money(price, '')], ['Cost', money(cost, '')], ['Gross Profit', money(profit, '')], ['Gross Margin', `${fmt(margin, 2)}%`], ['Markup', `${fmt(markup, 2)}%`]],
  };
}

// Hand-derived expectations (derived before running):
// defaults 60/100: profit 40; margin 40/100*100=40 -> "40";
//   markup 40/60*100=66.666... -> "66.67".
// cost=price 50/50: profit 0; margin 0; markup 0 -> "0" / "0".
// price<cost 80/60: profit -20; margin -20/60*100=-33.333... -> "-33.33";
//   markup -20/80*100=-25 -> "-25".
// zero cost 0/100: profit 100; margin 100; markup guarded to 0 (not Infinity).
// price 0 with cost 60: price floors to 0.01; profit -59.99;
//   margin -59.99/0.01*100=-599900 -> "-599,900";
//   markup -59.99/60*100=-99.9833... -> "-99.98".
// fractional cents 33.33/50: profit 16.67; margin 16.67/50*100=33.34;
//   markup 16.67/33.33*100=50.015... -> "50.02".
const handDerived = [
  ['defaults unchanged cost 60 price 100', 'Margin 40% · Markup 66.67%'],
  ['cost equals price 50 50', 'Margin 0% · Markup 0%'],
  ['price below cost 80 60', 'Margin -33.33% · Markup -25%'],
  ['zero cost 0 100', 'Margin 100% · Markup 0%'],
  ['zero price 60 0 floors to 0.01', 'Margin -599,900% · Markup -99.98%'],
  ['fractional cents 33.33 50', 'Margin 33.34% · Markup 50.02%'],
];

const cases = [
  ['defaults unchanged cost 60 price 100', { cost: '60', price: '100' }, true],
  ['missing keys (processor fallbacks cost 60 price 100)', {}, false],
  ['cost equals price 50 50', { cost: '50', price: '50' }, true],
  ['price below cost 80 60', { cost: '80', price: '60' }, true],
  ['zero cost 0 100', { cost: '0', price: '100' }, true],
  ['zero price 60 0 floors to 0.01', { cost: '60', price: '0' }, true],
  ['empty cost only 100 price', { cost: '', price: '100' }, true],
  ['fractional cents 33.33 50', { cost: '33.33', price: '50' }, true],
  ['empty price only 60 cost', { cost: '60', price: '' }, true],
  ['doubling cost 25 price 50 keystone', { cost: '25', price: '50' }, true],
  ['large values 12000 20000', { cost: '12000', price: '20000' }, true],
  ['large markup 10 1000', { cost: '10', price: '1000' }, true],
  ['small price 60 0.01', { cost: '60', price: '0.01' }, true],
  ['negative cost -10 100 clamps to 0', { cost: '-10', price: '100' }, true],
  ['zero cost and zero price 0 0', { cost: '0', price: '0' }, true],
  ['negative price 60 -5 floors to 0.01', { cost: '60', price: '-5' }, true],
  ['all fields empty read as zero then floors', { cost: '', price: '' }, true],
  ['non-numeric cost falls back to 60', { cost: 'abc', price: '100' }, false],
  ['non-numeric price falls back to 100', { cost: '60', price: 'abc' }, false],
];

const byName = new Map();
for (const [name, input, live] of cases) {
  const out = markupCalculator(input);
  byName.set(name, { name, input, expected: out, error: null, live });
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(input)} live=${live}`);
  console.log(`meta=${out.meta}`);
  for (const r of out.rows) console.log(r.join(' | '));
}

for (const [name, meta] of handDerived) {
  assert.equal(byName.get(name).expected.meta, meta, `hand-derived meta mismatch: ${name}`);
}
assert.deepEqual(byName.get('defaults unchanged cost 60 price 100').expected.rows, [
  ['Metric', 'Value'],
  ['Sale Price', '100.00'],
  ['Cost', '60.00'],
  ['Gross Profit', '40.00'],
  ['Gross Margin', '40%'],
  ['Markup', '66.67%'],
]);
assert.deepEqual(byName.get('cost equals price 50 50').expected.rows, [
  ['Metric', 'Value'],
  ['Sale Price', '50.00'],
  ['Cost', '50.00'],
  ['Gross Profit', '0.00'],
  ['Gross Margin', '0%'],
  ['Markup', '0%'],
]);
assert.deepEqual(byName.get('zero cost 0 100').expected.rows, [
  ['Metric', 'Value'],
  ['Sale Price', '100.00'],
  ['Cost', '0.00'],
  ['Gross Profit', '100.00'],
  ['Gross Margin', '100%'],
  ['Markup', '0%'],
]);
assert.deepEqual(byName.get('fractional cents 33.33 50').expected.rows, [
  ['Metric', 'Value'],
  ['Sale Price', '50.00'],
  ['Cost', '33.33'],
  ['Gross Profit', '16.67'],
  ['Gross Margin', '33.34%'],
  ['Markup', '50.02%'],
]);

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/markup-calculator/cases.json', import.meta.url));
await mkdir(new URL('../../tests/fixtures/examples/markup-calculator/', import.meta.url), { recursive: true });
await writeFile(outPath, `${JSON.stringify({ cases: [...byName.values()] }, null, 2)}\n`, 'utf8');
console.log(`\nwrote ${outPath} (${byName.size} cases)`);
console.log('all hand-derived assertions passed');
