// Verbatim replication of the spacing-calculator branch in
// src/tools/suite/design-suite.ts (lines 229-236) plus its `num` helper
// (lines 8-11), with the registry default for `unit` (8) from
// src/tools/suite/registry.ts line 3292. No step in this file adds
// rounding, clamping, or formatting beyond what that branch does.
function buildScale(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const unit = Math.max(2, num('unit', 8));
  const steps = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12];
  return {
    meta: `${unit}px base spacing grid`,
    rows: [['Token', 'px', 'rem'], ...steps.map((m) => [`space-${m}`, `${m * unit}px`, `${((m * unit) / 16).toFixed(3)}rem`])],
  };
}

const inputs = [
  ['missing', {}],
  ['null (live empty field)', { unit: null }],
  ['empty string', { unit: '' }],
  ['non-numeric', { unit: 'abc' }],
  ['default-8', { unit: 8 }],
  ['custom-12', { unit: 12 }],
  ['small-4', { unit: 4 }],
  ['registry-min-2', { unit: 2 }],
  ['registry-max-32', { unit: 32 }],
  ['above-max-40', { unit: 40 }],
  ['fractional-6.5', { unit: 6.5 }],
  ['unit-7-rem-rounding', { unit: 7 }],
  ['zero', { unit: 0 }],
  ['negative--4', { unit: -4 }],
  ['below-floor-1', { unit: 1 }],
];

for (const [name, values] of inputs) {
  const out = buildScale(values);
  console.log(JSON.stringify({ name, input: values.unit ?? '(missing)', meta: out.meta, rows: out.rows }));
}
