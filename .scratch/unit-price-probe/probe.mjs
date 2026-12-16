// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (fmt/money),
// 75-78 (num) and 699-707 (unit-price branch), plus registry defaults
// src/tools/suite/registry.ts 3481-3495:
//   price    initial 12.99 min 0    step 0.5  label 'Total price ($)'
//   quantity initial 500   min 0.01 step 10   label 'Weight / count / volume'
//   action 'Compute Unit Price', title 'Grocery & Package Unit Price Calculator'
// Equivalence is by construction: arithmetic and Intl formatters below are
// copied character-for-character from the processor; only slug dispatch is
// dropped. There is NO package list, NO unit select, NO g/kg/ml/L conversion
// and NO winner/verdict in this branch: exactly one price / one quantity.
// price = Math.max(0, num('price', 12.99))
// qty   = Math.max(0.0001, num('quantity', 500))
// perUnit = price / qty
// meta = `Unit Price: ${fmt(perUnit, 5)} per unit`
// rows = Metric/Value, Price per 1 unit fmt(perUnit,5),
//        Price per 100 units money(perUnit*100)
// fmt uses maximumFractionDigits only (trailing zeros dropped); money
// always shows "USD " prefix and exactly 2 decimals. No throw path:
// empty field Number("")===0 then floors; negative price floors to 0,
// negative/zero quantity floors to 0.0001.

const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function unitPriceCalc(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const price = Math.max(0, num('price', 12.99));
  const qty = Math.max(0.0001, num('quantity', 500));
  const perUnit = price / qty;
  return {
    meta: `Unit Price: ${fmt(perUnit, 5)} per unit`,
    rows: [['Metric', 'Value'], ['Price per 1 unit', fmt(perUnit, 5)], ['Price per 100 units', money(perUnit * 100)]],
  };
}

const cases = [
  ['registry defaults 12.99 / 500', { price: '12.99', quantity: '500' }],
  ['missing keys (fallback defaults)', {}],
  ['4.99 / 250', { price: '4.99', quantity: '250' }],
  ['6.49 / 500', { price: '6.49', quantity: '500' }],
  ['5.20 / 400', { price: '5.20', quantity: '400' }],
  ['3.99 / 12 (count)', { price: '3.99', quantity: '12' }],
  ['9.00 / 1500 (entered in grams)', { price: '9.00', quantity: '1500' }],
  ['9.00 / 1.5 (entered in kilograms, same package)', { price: '9.00', quantity: '1.5' }],
  ['2.48 / 32 (ounces)', { price: '2.48', quantity: '32' }],
  ['1.99 / 28 (ounces)', { price: '1.99', quantity: '28' }],
  ['exact 1: 10 / 10 (trailing zeros dropped)', { price: '10', quantity: '10' }],
  ['exact 0.05: 5 / 100', { price: '5', quantity: '100' }],
  ['zero price 0 / 500', { price: '0', quantity: '500' }],
  ['zero quantity floored 12.99 / 0', { price: '12.99', quantity: '0' }],
  ['negative price floored -5 / 500', { price: '-5', quantity: '500' }],
  ['negative quantity floored 12.99 / -10', { price: '12.99', quantity: '-10' }],
  ['all empty (Number("")===0, then floors)', { price: '', quantity: '' }],
  ['empty price only', { price: '', quantity: '500' }],
  ['empty quantity only', { price: '12.99', quantity: '' }],
  ['tiny quantity below floor 10 / 0.00005', { price: '10', quantity: '0.00005' }],
  ['quantity exactly at floor 10 / 0.0001', { price: '10', quantity: '0.0001' }],
  ['non-numeric price falls back to 12.99', { price: 'abc', quantity: '500' }],
  ['non-numeric quantity falls back to 500', { price: '12.99', quantity: 'abc' }],
  ['large 1000 / 3', { price: '1000', quantity: '3' }],
  ['small price 0.99 / 100', { price: '0.99', quantity: '100' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = unitPriceCalc(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
