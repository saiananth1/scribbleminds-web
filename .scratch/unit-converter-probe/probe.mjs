// Plain-JS replication of the unit-converter branch in
// src/tools/suite/calc-suite.ts (lines 80-96) plus the shared fmt()
// formatter (lines 4-5), LENGTH_M table (line 9) and num() reader
// (lines 75-78), copied verbatim.
// Registry (src/tools/suite/registry.ts lines 945-960): fields
// value number initial 1, from select initial m, to select initial ft,
// values [mm,cm,m,km,in,ft,yd,mi]; action "Convert Units".
// Equivalence: this probe runs the same arithmetic
// (base = value * table[from]; result = base / table[to];
// rows = every unit in table order via base / factor) in Node, so its
// meta/rows strings are byte-identical to the processor output for the
// same inputs. Raw UI values: an empty number field arrives as null
// (Number(null) === 0, finite, so no fallback); non-finite parsed values
// fall back to 1.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const LENGTH_M = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 };

function processUnitConverter(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const value = num('value', 1);
  const from = String(values.from || '');
  const to = String(values.to || '');
  const table = LENGTH_M;
  if (!(from in table) || !(to in table)) throw new Error('Select matching source and target units.');
  const base = value * table[from];
  const result = base / table[to];
  return {
    meta: `${fmt(value, 6)} ${from} = ${fmt(result, 6)} ${to}`,
    rows: [['Unit', 'Value'], ...Object.entries(table).map(([u, factor]) => [u, fmt(base / factor, 6)])],
  };
}

// Typed UI strings -> raw values as the workbench delivers them.
const rawValue = (s) => (s === '' ? null : Number(s));

// name, typed value, from, to, live-replayable in the browser?
const specs = [
  ['defaults unchanged 1 m to ft', '1', 'm', 'ft', true],
  ['one metre to feet 1 m to ft', '1', 'm', 'ft', true],
  ['100 cm to m', '100', 'cm', 'm', true],
  ['1 mi to km factor probe', '1', 'mi', 'km', true],
  ['25.4 mm to in identity-ish', '25.4', 'mm', 'in', true],
  ['1 ft to mm hand-derived 304.8', '1', 'ft', 'mm', true],
  ['12 in to ft', '12', 'in', 'ft', true],
  ['zero 0 m to ft', '0', 'm', 'ft', true],
  ['empty value reads as zero', '', 'm', 'ft', true],
  ['negative -2 m to ft', '-2', 'm', 'ft', true],
  ['same unit 2.5 m to m', '2.5', 'm', 'm', true],
  ['fractional value 1.8 m to ft', '1.8', 'm', 'ft', true],
  ['fractional value 0.5 mi to km', '0.5', 'mi', 'km', true],
  ['grouping 1000 m to km', '1000', 'm', 'km', true],
  ['tiny result rounds to zero 0.001 mm to km', '0.001', 'mm', 'km', true],
  // Processor-only: a typed Infinity cannot be entered into the number
  // field, so this is asserted from the fixture, not replayed.
  ['non-finite value takes the 1 fallback', 'Infinity', 'm', 'ft', false],
];

const cases = specs.map(([name, value, from, to, live]) => {
  const values = { value: rawValue(value), from, to };
  try {
    const { meta, rows } = processUnitConverter(values);
    console.log(`${name}: meta=${JSON.stringify(meta)} rows=${JSON.stringify(rows)}`);
    return { name, input: { value, from, to }, expected: { meta, rows }, error: null, live };
  } catch (err) {
    console.log(`${name}: error=${JSON.stringify(err.message)}`);
    return { name, input: { value, from, to }, expected: null, error: err.message, live };
  }
});

// Hand-derived checks (exact international definitions):
// 1 in = 25.4 mm exactly, so 1 ft = 12 * 25.4 mm = 304.8 mm;
// in metres 0.0254 * 12 = 0.3048, which must equal the code's ft factor.
console.log(`hand check: 12 * 25.4 = ${12 * 25.4} mm; 12 * LENGTH_M.in = ${12 * LENGTH_M.in} m; LENGTH_M.ft = ${LENGTH_M.ft}`);
console.log(`hand check: LENGTH_M.mi / LENGTH_M.km = ${LENGTH_M.mi / LENGTH_M.km} (1 mi in km)`);
console.log(`hand check: 1 / LENGTH_M.ft = ${1 / LENGTH_M.ft} (1 m in ft, before fmt)`);
// In decimal arithmetic 12 * 25.4 = 304.8 exactly; as JS doubles the
// product lands a hair below (304.79999999999995), so compare with a
// tolerance here and rely on the processor's own 6-decimal display
// (1 ft -> mm prints "304.8") for the user-visible exactness. The coded
// constants themselves are the literals 0.0254 and 0.3048.
if (Math.abs(12 * 25.4 - 304.8) > 1e-9 || Math.abs(12 * LENGTH_M.in - LENGTH_M.ft) > 1e-12 || LENGTH_M.ft !== 0.3048 || LENGTH_M.in !== 0.0254) {
  throw new Error('Code factors do not match exact international foot/inch definitions.');
}

const out = fileURLToPath(new URL('../../tests/fixtures/examples/unit-converter/cases.json', import.meta.url));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
