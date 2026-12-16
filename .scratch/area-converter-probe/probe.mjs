// Plain-JS replication of the area-converter branch in
// src/tools/suite/calc-suite.ts (lines 4-5 fmt, 11 AREA_M2, 75-96 branch),
// plus the workbench client's collectValues() null-for-empty-number rule
// (src/tools/workbench-client.ts line 97).
// Verifies fixed cases for the landing guide and its Playwright replay test.

const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);

const AREA_M2 = { mm2: 1e-6, cm2: 1e-4, m2: 1, ha: 10000, km2: 1e6, ft2: 0.09290304, acre: 4046.8564224 };

function convert(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const value = num('value', 1);
  const from = String(values.from || '');
  const to = String(values.to || '');
  const table = AREA_M2;
  if (!(from in table) || !(to in table)) throw new Error('Select matching source and target units.');
  const base = value * table[from];
  const result = base / table[to];
  return {
    meta: `${fmt(value, 6)} ${from} = ${fmt(result, 6)} ${to}`,
    rows: [['Unit', 'Value'], ...Object.entries(table).map(([u, factor]) => [u, fmt(base / factor, 6)])],
    base,
    result,
  };
}

let failures = 0;
function show(label, values, expectedMeta) {
  let out;
  try {
    out = convert(values);
  } catch (err) {
    console.log(`${label}: ERROR "${err.message}"`);
    return null;
  }
  const ok = !expectedMeta || out.meta === expectedMeta;
  if (!ok) failures += 1;
  console.log(`${label}: meta="${out.meta}"${expectedMeta ? (ok ? ' [match]' : ` [MISMATCH expected "${expectedMeta}"]`) : ''}`);
  console.log(`  rows=${JSON.stringify(out.rows)}`);
  console.log(`  raw base(m2)=${out.base} raw result=${out.result}`);
  return out;
}

// --- Worked examples for the landing guide ---
show('default 100 m2->ft2', { value: 100, from: 'm2', to: 'ft2' }, '100 m2 = 1,076.391042 ft2');
show('1 acre->ft2', { value: 1, from: 'acre', to: 'ft2' }, '1 acre = 43,560 ft2');
show('1500 ft2->m2', { value: 1500, from: 'ft2', to: 'm2' }, '1,500 ft2 = 139.35456 m2');
show('1 ha->acre', { value: 1, from: 'ha', to: 'acre' }, '1 ha = 2.471054 acre');
show('5 ha->acre', { value: 5, from: 'ha', to: 'acre' });
show('1 acre->ha', { value: 1, from: 'acre', to: 'ha' });
show('1 km2->ha', { value: 1, from: 'km2', to: 'ha' }, '1 km2 = 100 ha');
show('1 m2->mm2', { value: 1, from: 'm2', to: 'mm2' }, '1 m2 = 1,000,000 mm2');
show('same unit 100 m2->m2', { value: 100, from: 'm2', to: 'm2' }, '100 m2 = 100 m2');

// --- Edge / default cases ---
show('zero 0 m2->ft2', { value: 0, from: 'm2', to: 'ft2' }, '0 m2 = 0 ft2');
show('negative -10 m2->ft2', { value: -10, from: 'm2', to: 'ft2' }, '-10 m2 = -107.639104 ft2');
// UI empty number input collects as null (workbench-client line 97): Number(null) === 0.
show('empty UI value (null) m2->ft2', { value: null, from: 'm2', to: 'ft2' }, '0 m2 = 0 ft2');
show('empty string value m2->ft2', { value: '', from: 'm2', to: 'ft2' }, '0 m2 = 0 ft2');
// Missing key would be Number(undefined) = NaN -> fallback 1 (never sent by the UI).
show('missing value key m2->ft2', { from: 'm2', to: 'ft2' }, '1 m2 = 10.76391 ft2');

// --- Tiny value display rounding: 1 mm2 in km2 at 6dp ---
show('tiny 1 mm2->km2', { value: 1, from: 'mm2', to: 'km2' }, '1 mm2 = 0 km2');

// --- Error case: units outside the table ---
try {
  convert({ value: 1, from: 'yd2', to: 'm2' });
  console.log('bad units yd2->m2: NO ERROR (unexpected)');
  failures += 1;
} catch (err) {
  const ok = err.message === 'Select matching source and target units.';
  if (!ok) failures += 1;
  console.log(`bad units yd2->m2: ERROR "${err.message}"${ok ? ' [match]' : ' [MISMATCH]'}`);
}

// --- Exactness of the coded constants vs definitions (float note) ---
console.log(`0.3048^2 raw=${0.3048 * 0.3048} literal 0.09290304 equal=${0.3048 * 0.3048 === 0.09290304}`);
console.log(`43560*0.09290304 raw=${43560 * 0.09290304} literal 4046.8564224 equal=${43560 * 0.09290304 === 4046.8564224}`);
console.log(`acre/ft2 raw=${4046.8564224 / 0.09290304}`);

console.log(failures ? `FAILURES: ${failures}` : 'ALL EXPECTED METAS MATCH');
process.exit(failures ? 1 : 0);
