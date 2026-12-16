// Probe replicating src/tools/suite/calc-suite.ts lines 4-7 (money),
// 75-78 (num) and 429-445 (break-even-calculator branch), plus
// registry defaults src/tools/suite/registry.ts 1377-1392:
//   fixedCosts initial 10000 min 0 label 'Total fixed costs'
//   price initial 50 min 0.01 label 'Unit selling price'
//   variableCost initial 20 min 0 label 'Variable cost per unit'
//   action 'Calculate Break-Even'
// Equivalence is by construction: the arithmetic and Intl formatters below
// are copied character-for-character from the processor; only the slug
// dispatch is dropped. units.toLocaleString() has no locale argument in
// both the processor and here, so grouping follows the runtime default
// locale (en-US in the test/probe environments observed).

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function breakEven(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const fixed = Math.max(0, num('fixedCosts', 10000));
  const price = num('price', 50);
  const variable = Math.max(0, num('variableCost', 20));
  const contrib = price - variable;
  if (contrib <= 0) throw new Error('Unit selling price must exceed variable unit cost.');
  const units = Math.ceil(fixed / contrib);
  return {
    meta: `Break-even: ${units.toLocaleString()} units`,
    rows: [
      ['Metric', 'Value'],
      ['Contribution Margin / Unit', money(contrib, '')],
      ['Break-even Units', units.toLocaleString()],
      ['Break-even Revenue', money(units * price, '')],
    ],
  };
}

const cases = [
  ['registry defaults 10000 / 50 / 20', { fixedCosts: '10000', price: '50', variableCost: '20' }],
  ['missing keys (fallback defaults)', {}],
  ['exact division 6000 / 40 / 10', { fixedCosts: '6000', price: '40', variableCost: '10' }],
  ['12500 / 85 / 38', { fixedCosts: '12500', price: '85', variableCost: '38' }],
  ['fractional price 5000 / 24.99 / 9.99', { fixedCosts: '5000', price: '24.99', variableCost: '9.99' }],
  ['small margin 1000 / 21 / 20 (contrib 1)', { fixedCosts: '1000', price: '21', variableCost: '20' }],
  ['zero fixed costs 0 / 50 / 20', { fixedCosts: '0', price: '50', variableCost: '20' }],
  ['empty fixed only (Number("")===0)', { fixedCosts: '', price: '50', variableCost: '20' }],
  ['negative fixed clamped to 0', { fixedCosts: '-5000', price: '50', variableCost: '20' }],
  ['negative variable clamped to 0', { fixedCosts: '10000', price: '50', variableCost: '-5' }],
  ['zero variable 10000 / 50 / 0', { fixedCosts: '10000', price: '50', variableCost: '0' }],
  ['zero contribution 10000 / 20 / 20', { fixedCosts: '10000', price: '20', variableCost: '20' }],
  ['negative contribution 10000 / 15 / 20', { fixedCosts: '10000', price: '15', variableCost: '20' }],
  ['negative price -10 / var 20', { fixedCosts: '10000', price: '-10', variableCost: '20' }],
  ['negative price -10 / var clamped 0', { fixedCosts: '10000', price: '-10', variableCost: '-5' }],
  ['all empty (price 0, var 0, contrib 0)', { fixedCosts: '', price: '', variableCost: '' }],
  ['empty price only (price 0)', { fixedCosts: '10000', price: '', variableCost: '20' }],
  ['empty variable only (var 0)', { fixedCosts: '10000', price: '50', variableCost: '' }],
  ['non-numeric fixed falls back to 10000', { fixedCosts: 'abc', price: '50', variableCost: '20' }],
  ['non-numeric price falls back to 50', { fixedCosts: '10000', price: 'abc', variableCost: '20' }],
  ['non-numeric variable falls back to 20', { fixedCosts: '10000', price: '50', variableCost: 'abc' }],
  ['ceil just over integer 10001 / 50 / 20', { fixedCosts: '10001', price: '50', variableCost: '20' }],
  ['large units grouping 1000000 / 50 / 20', { fixedCosts: '1000000', price: '50', variableCost: '20' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = breakEven(values);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
