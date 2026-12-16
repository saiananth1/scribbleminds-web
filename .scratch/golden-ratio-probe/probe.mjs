// Plain-JS replication of the golden-ratio branch in
// src/tools/suite/dev-extras.ts (lines 743-752) plus the shared num()
// reader (lines 96-99), copied verbatim. Registry
// (src/tools/suite/registry.ts line 3965): one number field
// { id: 'value', initial: 100 }, no min/max/step; action and title both
// "Golden Ratio Calculator"; route /developer-tools/golden-ratio/.
// Equivalence: this probe runs the same arithmetic in Node —
//   value  = Math.max(0.0001, num('value', 100))
//   phi    = (1 + Math.sqrt(5)) / 2        // full double, not literal 1.618
//   larger = value / phi
//   smaller = value - larger
// with meta phi.toFixed(6) and larger/smaller/whole phi.toFixed(4) —
// so its meta/rows strings are byte-identical to the processor output
// for the same numeric values. Both ratio rows are phi.toFixed(4)
// written twice, not recomputed from the parts. Raw UI values: an empty
// number field arrives as null (Number(null) === 0, finite, so clamped
// to 0.0001); a missing/non-finite value takes the 100 fallback.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function processGoldenRatio(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const value = Math.max(0.0001, num('value', 100));
  const phi = (1 + Math.sqrt(5)) / 2;
  const larger = value / phi;
  const smaller = value - larger;
  return {
    phi,
    value,
    larger,
    smaller,
    meta: `φ ≈ ${phi.toFixed(6)} — larger ${larger.toFixed(4)}, smaller ${smaller.toFixed(4)}.`,
    rows: [
      ['Part', 'Value'],
      ['Whole', value.toFixed(4)],
      ['Larger part', larger.toFixed(4)],
      ['Smaller part', smaller.toFixed(4)],
      ['Ratio larger:smaller', phi.toFixed(4)],
      ['Ratio whole:larger', phi.toFixed(4)],
    ],
  };
}

// Typed UI strings -> raw values as the workbench delivers them
// (workbench-client: el.value === '' ? null : Number(el.value)).
const raw = (s) => (s === '' ? null : Number(s));

// name, typed value, live-replayable in the browser?
const specs = [
  ['defaults unchanged whole 100', '100', true],
  ['integer whole 1440', '1440', true],
  ['whole 10', '10', true],
  ['whole 1', '1', true],
  ['decimal whole 12.5', '12.5', true],
  ['decimal whole 2.5', '2.5', true],
  ['decimal whole 0.5', '0.5', true],
  ['tiny whole above the floor 0.001', '0.001', true],
  ['whole exactly at the floor 0.0001', '0.0001', true],
  ['whole below the floor 0.00001 clamps', '0.00001', true],
  ['zero clamps to the floor', '0', true],
  ['negative whole -50 clamps to the floor', '-50', true],
  ['empty field clamps to the floor', '', true],
  ['large whole 1000000', '1000000', true],
  // Processor-only: past 2^53 the entered digits are held as a double,
  // and Infinity cannot be typed into a number field, so these are
  // asserted from the fixture, not replayed live.
  ['beyond safe integer precision', '9007199254740993', false],
  ['non-finite value takes the 100 fallback', 'Infinity', false],
];

const cases = specs.map(([name, value, live]) => {
  const values = { value: raw(value) };
  const out = processGoldenRatio(values);
  const { meta, rows } = out;
  // Pre-rounding invariants of the coded derivation, for the report.
  const sumOk = Math.abs(out.larger + out.smaller - out.value) < 1e-9 * Math.max(1, out.value);
  const ratioOk =
    Math.abs(out.larger / out.smaller - out.phi) < 1e-9 &&
    Math.abs(out.value / out.larger - out.phi) < 1e-9;
  console.log(
    `${name}: value=${out.value} phi=${out.phi} larger=${out.larger} smaller=${out.smaller} sumOk=${sumOk} ratioOk=${ratioOk} meta=${JSON.stringify(meta)} rows=${JSON.stringify(rows)}`,
  );
  if (!sumOk || !ratioOk) throw new Error(`invariant failed for ${name}`);
  return { name, input: { value }, expected: { meta, rows }, error: null, live };
});

// Independent spot-checks against the earlier recorded run for 1440
// (.scratch/results/golden-ratio.json: whole 1440.0000, larger 889.9689,
// smaller 550.0311, phi rows 1.6180, phi to 6 places 1.618034).
const byName = new Map(cases.map((c) => [c.name, c]));
const w1440 = byName.get('integer whole 1440').expected;
if (w1440.meta !== 'φ ≈ 1.618034 — larger 889.9689, smaller 550.0311.') {
  throw new Error(`1440 meta mismatch: ${w1440.meta}`);
}
if (w1440.rows[2][1] !== '889.9689' || w1440.rows[3][1] !== '550.0311' || w1440.rows[4][1] !== '1.6180') {
  throw new Error(`1440 rows mismatch: ${JSON.stringify(w1440.rows)}`);
}
const phi = (1 + Math.sqrt(5)) / 2;
if (phi.toFixed(6) !== '1.618034' || phi.toFixed(4) !== '1.6180') {
  throw new Error(`phi display mismatch: ${phi}`);
}
console.log('spot-checks passed: 1440 meta/rows and phi displays match the recorded run');

const out = fileURLToPath(new URL('../../tests/fixtures/examples/golden-ratio/cases.json', import.meta.url));
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
