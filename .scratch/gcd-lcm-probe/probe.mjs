// Plain-JS replication of the gcd-lcm branch in
// src/tools/suite/calc-suite.ts (lines 170-180) plus the shared gcd()
// helper (lines 15-22) and num() reader (lines 75-78), copied verbatim.
// Registry (src/tools/suite/registry.ts lines 1091-1102): fields
// a initial 48 min 1 step 1, b initial 18 min 1 step 1;
// labels "Integer A" / "Integer B"; action "Compute GCD & LCM";
// title "GCD & LCM Calculator". There is no list field and no third input.
// Equivalence: this probe runs the same arithmetic in Node
// (Math.abs(Math.trunc(...)) on both fields, Euclidean gcd on absolute
// values, (a / g) * b for the LCM, i.e. divide first then multiply),
// so its meta/rows strings are byte-identical to the processor output
// for the same numeric values. Raw UI values: collectValues in
// src/tools/workbench-client.ts delivers an empty number field as null
// (Number(null) === 0, finite, so no fallback, then trunc/abs gives 0 and
// the branch refuses); a non-finite parsed value takes the 48 / 18
// fallback. The form has novalidate, so min/step do not block submission.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

function processGcdLcm(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const a = Math.abs(Math.trunc(num('a', 48)));
  const b = Math.abs(Math.trunc(num('b', 18)));
  if (!a || !b) throw new Error('Enter two non-zero integers.');
  const g = gcd(a, b);
  const l = (a / g) * b;
  return {
    gcd: g,
    lcm: l,
    meta: `GCD = ${g} · LCM = ${l}`,
    rows: [
      ['Metric', 'Value'],
      ['GCD (Greatest Common Divisor)', String(g)],
      ['LCM (Least Common Multiple)', String(l)],
      ['Simplified Fraction', `${a / g} / ${b / g}`],
    ],
  };
}

// Typed UI strings -> raw values as the workbench delivers them.
const raw = (s) => (s === '' ? null : Number(s));

// name, typed Integer A, typed Integer B, live-replayable in the browser?
const specs = [
  ['defaults unchanged 48 and 18', '48', '18', true],
  ['coprime 7 and 13', '7', '13', true],
  ['equal values 12 and 12', '12', '12', true],
  ['both one 1 and 1', '1', '1', true],
  ['one and other 9 and 1', '9', '1', true],
  ['common pair 12 and 18', '12', '18', true],
  ['reversed order 18 and 48', '18', '48', true],
  ['one divides the other 5 and 10', '5', '10', true],
  ['shared factor 4 and 6', '4', '6', true],
  ['negative A -48 and 18', '-48', '18', true],
  ['negative B 48 and -18', '48', '-18', true],
  ['both negative -12 and -18', '-12', '-18', true],
  ['decimal inputs truncated 48.9 and 18.9', '48.9', '18.9', true],
  ['negative decimal inputs truncated toward zero -48.9 and 18.9', '-48.9', '18.9', true],
  ['huge values with a large common factor', '999999999', '333333333', true],
  ['consecutive integers 100 and 101', '100', '101', true],
  ['zero A refused 0 and 18', '0', '18', true],
  ['zero B refused 48 and 0', '48', '0', true],
  ['both zero refused', '0', '0', true],
  ['empty A refused', '', '18', true],
  ['empty B refused', '48', '', true],
  ['both fields empty refused', '', '', true],
  ['fractional A truncated to zero 0.5 and 18', '0.5', '18', true],
  ['negative fractional B truncated to zero 48 and -0.5', '48', '-0.5', true],
  // Processor-only: values past Number.MAX_SAFE_INTEGER lose integer
  // precision as doubles, a typed Infinity cannot be entered into the
  // number fields, and a coprime pair near 10^9 has an LCM past the safe
  // integer range held as a rounded double, so these are asserted from
  // the fixture, not replayed.
  ['beyond safe integer precision', '9007199254740993', '2', false],
  ['non-finite values take the 48 over 18 fallback', 'Infinity', 'Infinity', false],
  ['large coprime pair past safe integer product', '999999937', '999999929', false],
];

const cases = specs.map(([name, a, b, live]) => {
  const values = { a: raw(a), b: raw(b) };
  try {
    const { gcd: g, meta, rows } = processGcdLcm(values);
    console.log(`${name}: gcd=${g} meta=${JSON.stringify(meta)} rows=${JSON.stringify(rows)}`);
    return { name, input: { a, b }, expected: { meta, rows }, error: null, live };
  } catch (err) {
    console.log(`${name}: error=${JSON.stringify(err.message)}`);
    return { name, input: { a, b }, expected: null, error: err.message, live };
  }
});

const out = fileURLToPath(new URL('../../tests/fixtures/examples/gcd-lcm/cases.json', import.meta.url));
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
