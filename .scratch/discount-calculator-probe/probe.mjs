// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (money),
// 75-78 (num) and 407-415 (discount-calculator branch), plus registry
// defaults src/tools/suite/registry.ts 1341-1352:
//   price initial 100 min 0 label 'Original price'
//   rate initial 20 min 0 max 100 label 'Discount (%)'
//   action 'Calculate Discount'
// Equivalence is by construction: the arithmetic and Intl formatter below
// are copied character-for-character from the processor; only the slug
// dispatch is dropped. No tax field exists in the branch.

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function discount(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const price = Math.max(0, num('price', 100));
  const rate = Math.max(0, Math.min(100, num('rate', 20)));
  const savings = price * (rate / 100);
  return {
    meta: `Final price: ${money(price - savings, '')}`,
    rows: [['Field', 'Amount'], ['Original Price', money(price, '')], [`Discount (${rate}%)`, `-${money(savings, '')}`], ['Final Price', money(price - savings, '')]],
  };
}

const cases = [
  ['registry defaults 100 / 20', { price: '100', rate: '20' }],
  ['missing keys (fallback defaults)', {}],
  ['fractional cents 59.99 / 15', { price: '59.99', rate: '15' }],
  ['19.99 / 33', { price: '19.99', rate: '33' }],
  ['80 / 12.5 fractional rate', { price: '80', rate: '12.5' }],
  ['250 / 40', { price: '250', rate: '40' }],
  ['100% exactly: 100 / 100', { price: '100', rate: '100' }],
  ['over 100% clamped: 100 / 150', { price: '100', rate: '150' }],
  ['over 100% clamped: 59.99 / 120', { price: '59.99', rate: '120' }],
  ['zero rate: 100 / 0', { price: '100', rate: '0' }],
  ['zero price: 0 / 20', { price: '0', rate: '20' }],
  ['both zero: 0 / 0', { price: '0', rate: '0' }],
  ['negative price floored: -50 / 20', { price: '-50', rate: '20' }],
  ['negative rate floored: 100 / -10', { price: '100', rate: '-10' }],
  ['empty price only (Number("")===0)', { price: '', rate: '20' }],
  ['empty rate only', { price: '100', rate: '' }],
  ['both empty', { price: '', rate: '' }],
  ['non-numeric price falls back to 100', { price: 'abc', rate: '20' }],
  ['non-numeric rate falls back to 20', { price: '100', rate: 'abc' }],
  ['large price thousands: 1234.56 / 25', { price: '1234.56', rate: '25' }],
  ['tiny price: 0.01 / 50', { price: '0.01', rate: '50' }],
  ['half-cent savings: 10.05 / 50 (5.025)', { price: '10.05', rate: '50' }],
  ['123.45 / 33.333 fractional rate label', { price: '123.45', rate: '33.333' }],
];

for (const [name, values] of cases) {
  const out = discount(values);
  console.log(`CASE ${name} input=${JSON.stringify(values)}`);
  console.log(`  meta=${JSON.stringify(out.meta)}`);
  for (const row of out.rows) console.log(`  row=${JSON.stringify(row)}`);
}
