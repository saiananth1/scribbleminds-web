// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (fmt/money),
// 75-78 (num) and 830-839 (electricity-cost-calculator branch), plus
// registry defaults src/tools/suite/registry.ts 3684-3689.
// Equivalence is by construction: the arithmetic and Intl formatters below
// are copied character-for-character from the processor; only the slug
// dispatch is dropped.

const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function electricity(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const watts = Math.max(0, num('watts', 1200));
  const hours = Math.max(0, num('hours', 5));
  const rate = Math.max(0, num('rate', 0.18));
  const kwhDay = (watts / 1000) * hours;
  return {
    meta: `Daily: ${fmt(kwhDay, 2)} kWh (${money(kwhDay * rate)}) · Monthly: ${money(kwhDay * 30 * rate)}`,
    rows: [['Period', 'kWh', 'Cost'], ['Daily', fmt(kwhDay, 2), money(kwhDay * rate)], ['Monthly (30d)', fmt(kwhDay * 30, 1), money(kwhDay * 30 * rate)], ['Yearly', fmt(kwhDay * 365, 1), money(kwhDay * 365 * rate)]],
  };
}

const cases = [
  ['suggested example 100W x 5h/day @ $0.30/kWh', { watts: '100', hours: '5', rate: '0.30' }],
  ['registry defaults 1200W x 5h/day @ $0.18/kWh', { watts: '1200', hours: '5', rate: '0.18' }],
  ['missing keys (fallback defaults)', {}],
  ['space heater 1500W x 6h/day @ $0.30/kWh', { watts: '1500', hours: '6', rate: '0.30' }],
  ['fractional watts 7.5W x 5h/day @ $0.30/kWh', { watts: '7.5', hours: '5', rate: '0.30' }],
  ['fractional watts 42.5W x 3.5h/day @ $0.25/kWh', { watts: '42.5', hours: '3.5', rate: '0.25' }],
  ['zero hours', { watts: '100', hours: '0', rate: '0.30' }],
  ['zero watts', { watts: '0', hours: '5', rate: '0.30' }],
  ['zero rate', { watts: '100', hours: '5', rate: '0' }],
  ['empty watts (Number("")===0, not fallback)', { watts: '', hours: '5', rate: '0.30' }],
  ['empty hours', { watts: '100', hours: '', rate: '0.30' }],
  ['all empty', { watts: '', hours: '', rate: '' }],
  ['negative watts clamped to 0', { watts: '-100', hours: '5', rate: '0.30' }],
  ['negative hours clamped to 0', { watts: '100', hours: '-2', rate: '0.30' }],
  ['negative rate clamped to 0', { watts: '100', hours: '5', rate: '-0.30' }],
  ['non-numeric watts falls back to 1200', { watts: 'abc', hours: '5', rate: '0.30' }],
  ['rounding: 1W x 1h @ $0.18 (daily kWh rounds at 2dp in fmt)', { watts: '1', hours: '1', rate: '0.18' }],
  ['hours above registry max 24 (processor has no upper clamp)', { watts: '100', hours: '36', rate: '0.30' }],
  ['24h continuous 100W @ $0.30', { watts: '100', hours: '24', rate: '0.30' }],
];

for (const [name, values] of cases) {
  const out = electricity(values);
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  console.log(`meta=${out.meta}`);
  for (const r of out.rows) console.log(r.join(' | '));
}
