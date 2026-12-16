// Plain-JS replication of the bytes-converter branch of
// src/tools/suite/calc-suite.ts (BYTES_B, fmt, num, meta/rows code).
const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const BYTES_B = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4, PB: 1024 ** 5 };

function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}

function convert(values) {
  const value = num(values, 'value', 1);
  const from = String(values.from || '');
  const to = String(values.to || '');
  const table = BYTES_B;
  if (!(from in table) || !(to in table)) throw new Error('Select matching source and target units.');
  const base = value * table[from];
  const result = base / table[to];
  return {
    meta: `${fmt(value, 6)} ${from} = ${fmt(result, 6)} ${to}`,
    rows: [['Unit', 'Value'], ...Object.entries(table).map(([u, factor]) => [u, fmt(base / factor, 6)])],
  };
}

const cases = [
  { label: 'default 1024 MB -> GB', values: { value: 1024, from: 'MB', to: 'GB' } },
  { label: '1024 B -> KB', values: { value: 1024, from: 'B', to: 'KB' } },
  { label: '1 MB -> B', values: { value: 1, from: 'MB', to: 'B' } },
  { label: '1.5 GB -> MB', values: { value: 1.5, from: 'GB', to: 'MB' } },
  { label: '1.5 GB -> B', values: { value: 1.5, from: 'GB', to: 'B' } },
  { label: '1000 B -> KB (binary division, rounding)', values: { value: 1000, from: 'B', to: 'KB' } },
  { label: '1 TB -> GB', values: { value: 1, from: 'TB', to: 'GB' } },
  { label: '1 PB -> TB', values: { value: 1, from: 'PB', to: 'TB' } },
  { label: '1 B -> PB (tiny rounds to 0)', values: { value: 1, from: 'B', to: 'PB' } },
  { label: 'empty value (Number("")=0)  -> KB', values: { value: '', from: 'B', to: 'KB' } },
  { label: 'missing value (fallback 1) MB -> B', values: { from: 'MB', to: 'B' } },
  { label: 'negative -1024 B -> KB', values: { value: -1024, from: 'B', to: 'KB' } },
  { label: 'negative -10 MB -> GB', values: { value: -10, from: 'MB', to: 'GB' } },
  { label: 'same unit 5 GB -> GB', values: { value: 5, from: 'GB', to: 'GB' } },
];

for (const c of cases) {
  const out = convert(c.values);
  console.log(`\n== ${c.label}`);
  console.log(out.meta);
  console.log(out.rows.map((r) => r.join(' | ')).join('\n'));
}

// error case verbatim
try {
  convert({ value: 1, from: 'KiB', to: 'KB' });
  console.log('\n== KiB error: NO ERROR (unexpected)');
} catch (e) {
  console.log(`\n== KiB/MiB not in table -> error: ${e.message}`);
}
try {
  convert({ value: 1, from: 'MB', to: 'MiB' });
} catch (e) {
  console.log(`== MiB as target -> error: ${e.message}`);
}
console.log('\nBYTES_B factors:', BYTES_B);
