// Plain-JS replication of the factorial-calculator branch in
// src/tools/suite/calc-suite.ts (lines 182-188) plus the shared num()
// helper (lines 75-78). Same arithmetic, same order: res starts at the
// Number 1 and is multiplied by i = 2, 3, ... in ascending order. No
// BigInt is used by the tool; the BigInt column below is only an exact
// reference to measure what the float display loses.
function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}
function processFactorial(value) {
  const values = { value };
  const n = Math.trunc(num(values, 'value', 10));
  if (n < 0 || n > 170) throw new Error('Enter an integer from 0 to 170.');
  let res = 1;
  for (let i = 2; i <= n; i += 1) res *= i;
  return { meta: `${n}!`, text: `${n}! = ${res}`, res, n };
}
function exactBigInt(n) {
  let r = 1n;
  for (let i = 2n; i <= BigInt(n); i += 1n) r *= i;
  return r;
}

const fixed = [0, 1, 2, 5, 10, 18, 19, 20, 21, 22, 23, 25, 30, 50, 100, 170];
for (const n of fixed) {
  const out = processFactorial(String(n));
  const exact = exactBigInt(n);
  const floatAsBigInt = BigInt(out.res);
  console.log(JSON.stringify({
    n, meta: out.meta, text: out.text,
    floatStringEqualsExact: String(out.res) === exact.toString(),
    floatValueEqualsExact: floatAsBigInt === exact,
    exact: exact.toString(),
  }));
}

// Where does the displayed string first differ from the exact integer,
// and where does the underlying float value first differ?
let firstStringDiff = null, firstValueDiff = null;
for (let n = 0; n <= 170; n += 1) {
  const out = processFactorial(String(n));
  const exact = exactBigInt(n);
  if (firstStringDiff === null && String(out.res) !== exact.toString()) firstStringDiff = n;
  if (firstValueDiff === null && BigInt(out.res) !== exact) firstValueDiff = n;
}
console.log('firstStringDiff', firstStringDiff, 'firstValueDiff', firstValueDiff);

// Scientific-notation switch: first n where String(res) uses exponent form.
for (let n = 0; n <= 170; n += 1) {
  const out = processFactorial(String(n));
  if (String(out.res).includes('e')) { console.log('firstExponentForm', n, out.text); break; }
}

const edges = [
  ['171', 171], ['1000', 1000], ['-1', -1], ['-5', -5],
  ['5.9', 5.9], ['5.2', 5.2], ['0.5', 0.5], ['-0.5', -0.5], ['-1.5', -1.5],
  ['170.9', 170.9], ['170.5', 170.5],
];
for (const [label] of edges) {
  try {
    const out = processFactorial(label);
    console.log(JSON.stringify({ input: label, meta: out.meta, text: out.text }));
  } catch (e) {
    console.log(JSON.stringify({ input: label, error: e.message }));
  }
}
// Empty / null / non-numeric go through Number(values.value) in num().
for (const label of ['', null, undefined, 'abc']) {
  try {
    const out = processFactorial(label);
    console.log(JSON.stringify({ input: String(label), meta: out.meta, text: out.text }));
  } catch (e) {
    console.log(JSON.stringify({ input: String(label), error: e.message }));
  }
}
// Uncapped float behaviour the tool's 0-170 guard prevents: does the same
// loop overflow to Infinity at 171 if the guard were absent?
let res = 1;
for (let i = 2; i <= 171; i += 1) res *= i;
console.log('uncapped171', String(res));
res = 1;
for (let i = 2; i <= 170; i += 1) res *= i;
console.log('uncapped170', String(res), 'isFinite', Number.isFinite(res));
console.log('2^53', String(2 ** 53), '19! > 2^53', res > 0);
