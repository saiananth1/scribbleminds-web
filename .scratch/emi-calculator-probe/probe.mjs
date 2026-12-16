// Plain-JS replication of src/tools/suite/calc-extras.ts emi-calculator branch
// (lines 220-232) and its fmt/money helpers (lines 4-5), plus the num() helper
// at lines 167-170 and registry defaults (registry.ts line 4012:
// principal 250000, annualRate 7.5, years 20; labels line 80-81).
// Equivalence claimed only where this replication matches the coded formulas
// verbatim; no lender behaviour is modelled.
//
// Textbook cross-check (case 2): P=100000, annual 10%, 1 year.
//   r = 10/1200 = 0.00833333..., n = 12
//   (1+r)^12 = 1.104713067... (approx)
//   EMI = 100000 * r * (1+r)^12 / ((1+r)^12 - 1) = 8791.5887... -> $8,791.59
//   Total payable = EMI * 12 = 105499.064... -> $105,499.06 (unrounded EMI * n)
//   Total interest = total - principal = 5499.064... -> $5,499.06
// The probe prints the unrounded intermediates so the arithmetic can be
// checked against an independent hand calculation of that formula.

const fmt = (n, decimals = 2) => new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const money = (n) => `$${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

// values are strings as filled in the inputs ('' for empty)
function compute(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const principal = Math.max(0, num('principal', 250000));
  const annualRate = Math.max(0, num('annualRate', 7.5)) / 100;
  const years = Math.max(0.01, num('years', 20));
  const months = Math.round(years * 12);
  const r = annualRate / 12;
  const emi = r > 0 ? (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1) : principal / months;
  const total = emi * months;
  return {
    principal, annualPct: annualRate * 100, years, months, r,
    emiRaw: emi, totalRaw: total,
    meta: `Monthly EMI ${money(emi)} over ${months} months.`,
    rows: [['Metric', 'Value'], ['Principal', money(principal)], ['Annual rate', `${(annualRate * 100).toFixed(2)}%`], ['Tenure', `${years} year(s) (${months} months)`], ['Monthly EMI', money(emi)], ['Total interest', money(total - principal)], ['Total payable', money(total)]],
  };
}

const cases = [
  ['defaults unchanged', { principal: '250000', annualRate: '7.5', years: '20' }],
  ['textbook 100000 @10% 1yr', { principal: '100000', annualRate: '10', years: '1' }],
  ['zero rate 12000 @0% 1yr', { principal: '12000', annualRate: '0', years: '1' }],
  ['observed-live crosscheck 350000 @6.5% 15yr', { principal: '350000', annualRate: '6.5', years: '15' }],
  ['fractional years 50000 @12% 1.5yr', { principal: '50000', annualRate: '12', years: '1.5' }],
  ['fractional years rounding 80000 @9% 2.54yr', { principal: '80000', annualRate: '9', years: '2.54' }],
  ['empty principal (reads 0)', { principal: '', annualRate: '7.5', years: '20' }],
  ['negative principal (floored 0)', { principal: '-5000', annualRate: '7.5', years: '20' }],
  ['empty rate (reads 0 -> zero branch)', { principal: '12000', annualRate: '', years: '1' }],
  ['negative rate (floored 0 -> zero branch)', { principal: '12000', annualRate: '-3', years: '1' }],
  ['empty years (floored 0.01 -> 0 months)', { principal: '10000', annualRate: '5', years: '' }],
  ['zero years (floored 0.01 -> 0 months)', { principal: '10000', annualRate: '5', years: '0' }],
  ['negative years (floored 0.01 -> 0 months)', { principal: '10000', annualRate: '5', years: '-2' }],
  ['zero principal zero rate', { principal: '0', annualRate: '0', years: '5' }],
  ['tiny years 0.05 -> 1 month', { principal: '1200', annualRate: '12', years: '0.05' }],
];

for (const [name, values] of cases) {
  const o = compute(values);
  console.log(`\n=== ${name} ===`);
  console.log(`input=${JSON.stringify(values)}`);
  console.log(`principal=${o.principal} annualPct=${o.annualPct} years=${o.years} months=${o.months} r=${o.r}`);
  console.log(`emiRaw=${o.emiRaw} totalRaw=${o.totalRaw} factor=${o.months ? (1 + o.r) ** o.months : '(1+r)^0=1'}`);
  console.log(`meta: ${o.meta}`);
  for (const row of o.rows) console.log(row.join(' | '));
}
console.log('\nfmt(1234.5)=', fmt(1234.5));
