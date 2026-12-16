// Probe replicating src/tools/suite/calc-suite.ts lines 4-5 (fmt),
// 75-78 (num) and 734-739 (exponent-calculator branch), plus registry
// defaults src/tools/suite/registry.ts 3520-3534:
//   base     initial 2,  step 1, label 'Base'
//   exponent initial 10, step 1, label 'Exponent'
//   action 'Compute Power', title 'Exponent & Power Calculator'
// Equivalence is by construction: arithmetic, fmt and string building are
// copied character-for-character from the processor; only slug dispatch is
// dropped. fmt(res, 6) = Intl.NumberFormat('en-US',
// { maximumFractionDigits: 6 }) — grouping commas, at most 6 decimals,
// trailing zeros dropped, no minimum fraction digits. The output text is
// String(res) unformatted. There is NO rows array, NO throw/refusal, NO
// mode select, NO root/log branch, NO clamping and NO special-casing:
// num() falls back (2 / 10) only when Number(value) is not finite.
// End-to-end empty-field path: workbench-client collectValues sends null
// for an empty number input, and Number(null) === 0 === Number(''), so an
// empty field is read as 0 either way (verified in workbench-client.ts).
const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);

function exponentCalc(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const base = num('base', 2);
  const exp = num('exponent', 10);
  const res = Math.pow(base, exp);
  return { meta: `${base}^${exp} = ${fmt(res, 6)}`, text: String(res) };
}

const cases = [
  ['registry defaults 2 / 10', { base: '2', exponent: '10' }],
  ['missing keys (fallback defaults)', {}],
  ['5 / 0 (zero exponent)', { base: '5', exponent: '0' }],
  ['0^0', { base: '0', exponent: '0' }],
  ['0^5', { base: '0', exponent: '5' }],
  ['0^-1 (zero to negative)', { base: '0', exponent: '-1' }],
  ['2^-3 (negative exponent)', { base: '2', exponent: '-3' }],
  ['2^-10 (decimal, meta rounds to 6dp)', { base: '2', exponent: '-10' }],
  ['10^-7 (tiny: meta 0, text scientific)', { base: '10', exponent: '-7' }],
  ['10^-10 (tinier)', { base: '10', exponent: '-10' }],
  ['9^0.5 (square root via fractional exponent)', { base: '9', exponent: '0.5' }],
  ['27^(1/3 as typed decimal 0.3333333333333333)', { base: '27', exponent: '0.3333333333333333' }],
  ['8^(2/3 as typed decimal 0.6666666666666666)', { base: '8', exponent: '0.6666666666666666' }],
  ['(-2)^3 (negative base, odd integer exponent)', { base: '-2', exponent: '3' }],
  ['(-2)^4 (negative base, even integer exponent)', { base: '-2', exponent: '4' }],
  ['(-2)^2', { base: '-2', exponent: '2' }],
  ['(-4)^0.5 (negative base, fractional exponent)', { base: '-4', exponent: '0.5' }],
  ['(-8)^(0.3333333333333333) (decimal approx of 1/3)', { base: '-8', exponent: '0.3333333333333333' }],
  ['10^400 (overflow)', { base: '10', exponent: '400' }],
  ['2^1024 (overflow just past 2^1023)', { base: '2', exponent: '1024' }],
  ['(-10)^401 (negative overflow)', { base: '-10', exponent: '401' }],
  ['10^308 (near max finite)', { base: '10', exponent: '308' }],
  ['1.5^20', { base: '1.5', exponent: '20' }],
  ['0.5^-2 (fractional base, negative exponent)', { base: '0.5', exponent: '-2' }],
  ['2^0.5 (irrational result)', { base: '2', exponent: '0.5' }],
  ['(-1)^0 (any base to 0)', { base: '-1', exponent: '0' }],
  ['all empty (Number("")===0, so 0^0)', { base: '', exponent: '' }],
  ['empty base only (0^10)', { base: '', exponent: '10' }],
  ['empty exponent only (2^0)', { base: '2', exponent: '' }],
  ['non-numeric falls back to 2/10', { base: 'abc', exponent: 'xyz' }],
  ['Infinity string falls back (not finite)', { base: 'Infinity', exponent: 'Infinity' }],
  ['large grouping 10^15', { base: '10', exponent: '15' }],
  ['100^100 (huge but finite, grouping)', { base: '100', exponent: '100' }],
];

for (const [name, values] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`values=${JSON.stringify(values)}`);
  try {
    const out = exponentCalc(values);
    console.log(`meta=${out.meta}`);
    console.log(`text=${out.text}`);
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
