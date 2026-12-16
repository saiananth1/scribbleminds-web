// Plain-JS replication of the modulo-calculator branch in
// src/tools/suite/calc-suite.ts (lines 751-756) plus the shared num()
// reader (lines 75-78), copied verbatim:
//   const a = num('a', 173);
//   const b = num('b', 12);
//   if (b === 0) throw new Error('Divisor cannot be zero.');
//   return { meta: `${a} mod ${b} = ${a % b}`,
//     rows: [['Quotient (floor)', String(Math.trunc(a / b))],
//            ['Remainder (mod)', String(a % b)]] };
// Registry (src/tools/suite/registry.ts lines 3550-3564): fields
// a initial 173 step 1, b initial 12 step 1, no min/max; labels
// "Dividend (A)" / "Divisor (B)"; action "Compute Modulo"; title
// "Modulo & Quotient Remainder Calculator"; description "Compute integer
// quotient and modulo remainder `a mod b`.".
// Semantics, derived independently via the truncating definition
// q = Math.trunc(a / b) (toward zero, NOT Math.floor) and
// r = a - q * b  (which is exactly JS `a % b` for finite a, b):
//   173 / 12:    q trunc(14.416)=14,   r 173-168=5
//   -173 / 12:   q trunc(-14.416)=-14, r -173-(-168)=-5   (floor would be -15 / 7)
//   173 / -12:   q trunc(-14.416)=-14, r 173-168=5       (r sign follows dividend)
//   -173 / -12:  q trunc(14.416)=14,   r -173-(-168)=-5
//   7.5 / 2:     q trunc(3.75)=3,      r 7.5-6=1.5       (inputs are NOT truncated)
// The row is labelled "Quotient (floor)" but the code uses Math.trunc;
// they agree only when a / b is non-negative or the division is exact.
// Raw UI values: an empty number field arrives as null (Number(null)===0,
// finite, so no fallback -- an empty field reads as 0, not 173/12); a
// non-finite parsed value (e.g. typed "Infinity" at processor level)
// takes the 173 / 12 fallback. String(-0) === "0", so a -0 quotient or
// remainder displays as plain 0.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function processModulo(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const a = num('a', 173);
  const b = num('b', 12);
  if (b === 0) throw new Error('Divisor cannot be zero.');
  return { meta: `${a} mod ${b} = ${a % b}`, rows: [['Quotient (floor)', String(Math.trunc(a / b))], ['Remainder (mod)', String(a % b)]] };
}

// Independent expected values from the trunc definition (hand table):
// [name, typed a, typed b, hand q, hand r] -- q/r null when b === 0.
const hand = [
  ['defaults unchanged 173 mod 12', '173', '12', 14, 5],
  ['exact division 24 mod 12', '24', '12', 2, 0],
  ['dividend smaller than divisor 5 mod 12', '5', '12', 0, 5],
  ['negative dividend -173 mod 12', '-173', '12', -14, -5],
  ['negative divisor 173 mod -12', '173', '-12', -14, 5],
  ['both negative -173 mod -12', '-173', '-12', 14, -5],
  ['zero divisor refused 173 mod 0', '173', '0', null, null],
  ['zero dividend 0 mod 12', '0', '12', 0, 0],
  ['fractional inputs kept 7.5 mod 2', '7.5', '2', 3, 1.5],
  ['negative fractional dividend -7.5 mod 2', '-7.5', '2', -3, -1.5],
  ['fractional divisor 7.5 mod 2.5', '7.5', '2.5', 3, 0],
  ['negative dividend smaller than divisor -5 mod 12', '-5', '12', 0, -5],
  ['exact negative division -24 mod 12', '-24', '12', -2, 0],
  ['empty dividend reads as zero', '', '12', 0, 0],
  ['empty divisor refused', '173', '', null, null],
  ['both fields empty refused', '', '', null, null],
  // Processor-only: a typed Infinity cannot be entered into the number
  // fields in the browser, so this is asserted from the fixture only.
  ['non-finite values take the 173 over 12 fallback', 'Infinity', 'Infinity', 14, 5],
];

// Typed UI strings -> raw values as the workbench delivers them.
const raw = (s) => (s === '' ? null : Number(s));
// Processor-level parsed operands (after the num() fallback), for the
// independent trunc check.
const parsed = (s, fallback) => {
  const v = Number(raw(s));
  return Number.isFinite(v) ? v : fallback;
};

const cases = hand.map(([name, aStr, bStr, handQ, handR]) => {
  const values = { a: raw(aStr), b: raw(bStr) };
  const live = name !== 'non-finite values take the 173 over 12 fallback';
  try {
    const { meta, rows } = processModulo(values);
    // Independent derivation: q = trunc(a/b), r = a - q*b.
    const a = parsed(aStr, 173);
    const b = parsed(bStr, 12);
    const q = Math.trunc(a / b);
    const r = a - q * b;
    assert.equal(String(q), String(handQ), `${name}: hand quotient`);
    assert.equal(String(r), String(handR), `${name}: hand remainder a-q*b`);
    assert.equal(rows[0][1], String(q), `${name}: quotient row = trunc(a/b)`);
    assert.equal(rows[1][1], String(r), `${name}: remainder row = a-q*b = a%b`);
    assert.equal(meta, `${a} mod ${b} = ${r}`, `${name}: meta`);
    assert.equal(a, b * q + r, `${name}: identity a = b*q + r`);
    console.log(`${name}: meta=${JSON.stringify(meta)} rows=${JSON.stringify(rows)}`);
    return { name, input: { a: aStr, b: bStr }, expected: { meta, rows }, error: null, live };
  } catch (err) {
    if (err instanceof assert.AssertionError) throw err;
    assert.equal(handQ, null, `${name}: only b=0 (or empty divisor) may error`);
    assert.equal(err.message, 'Divisor cannot be zero.', `${name}: verbatim error`);
    console.log(`${name}: error=${JSON.stringify(err.message)}`);
    return { name, input: { a: aStr, b: bStr }, expected: null, error: err.message, live };
  }
});

const out = fileURLToPath(new URL('../../tests/fixtures/examples/modulo-calculator/cases.json', import.meta.url));
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
