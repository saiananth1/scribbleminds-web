// Verbatim replication of the type-scale branch in
// src/tools/suite/design-suite.ts (lines 8-11 `num`, lines 109-119 branch)
// plus registry defaults/choices in src/tools/suite/registry.ts
// (lines 1656-1673: base initial 16 min 10; ratio initial '1.25',
// values 1.125/1.2/1.25/1.333/1.414/1.5/1.618 with named choices).
// Workbench collection (src/tools/workbench-client.ts:97): a number
// field collects as Number(el.value), or null when el.value === ''.
// No rounding/clamping beyond Math.max(10, base) / Math.max(1.05, ratio)
// and the toFixed formatting in the branch itself.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

function typeScale(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const base = Math.max(10, num('base', 16));
  const ratio = Math.max(1.05, num('ratio', 1.25));
  const steps = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl'];
  const rows = [['Step', 'px', 'rem']];
  steps.forEach((step, idx) => {
    const px = base * ratio ** (idx - 2);
    rows.push([step, `${px.toFixed(2)}px`, `${(px / 16).toFixed(3)}rem`]);
  });
  return { meta: `Base ${base}px · Ratio ${ratio}`, rows, effective: { base, ratio } };
}

const REGISTRY_RATIOS = [
  ['1.125', '1.125 (Major Second)'],
  ['1.2', '1.200 (Minor Third)'],
  ['1.25', '1.250 (Major Third)'],
  ['1.333', '1.333 (Perfect Fourth)'],
  ['1.414', '1.414 (Augmented Fourth)'],
  ['1.5', '1.500 (Perfect Fifth)'],
  ['1.618', '1.618 (Golden Ratio)'],
];

// [name, processor values (fill-equivalent), live-replayable via the UI fields]
const caseDefs = [
  ['defaults-16-1.25', { base: 16, ratio: '1.25' }, true],
  ['golden-ratio-16-1.618', { base: 16, ratio: '1.618' }, true],
  ['base-20-1.25', { base: 20, ratio: '1.25' }, true],
  ['base-10-at-registry-min', { base: 10, ratio: '1.25' }, true],
  ['base-5-below-min-floored', { base: 5, ratio: '1.25' }, true],
  ['base-0-floored', { base: 0, ratio: '1.25' }, true],
  ['base-empty-null-live-collect', { base: null, ratio: '1.25' }, true],
  ['base-empty-string-processor', { base: '', ratio: '1.25' }, false],
  ['base-missing-fallback-16', {}, false],
  ['non-numeric-fallback', { base: 'abc', ratio: 'xyz' }, false],
  ['fractional-base-16.5', { base: 16.5, ratio: '1.25' }, true],
  ['ratio-unknown-numeric-2-processor-only', { base: 16, ratio: '2' }, false],
  ['ratio-below-floor-0.5-processor-only', { base: 16, ratio: '0.5' }, false],
  ['ratio-1.125-major-second', { base: 16, ratio: '1.125' }, true],
];

const cases = caseDefs.map(([name, input, live]) => {
  const out = typeScale(input);
  return { name, input, live, meta: out.meta, rows: out.rows, effective: out.effective };
});

for (const c of cases) {
  console.log(`\n=== ${c.name} === input=${JSON.stringify(c.input)} live=${c.live}`);
  console.log(`effective: base=${c.effective.base} ratio=${c.effective.ratio}`);
  console.log(`meta: ${c.meta}`);
  for (const row of c.rows) console.log(row.join(' | '));
}

// Hand-derived checks (unrounded arithmetic, then the branch's formatting).
// Step xl is exponent +2: 16 x 1.25^2 = 16 x 1.5625 = 25px exactly;
// unrounded rem = 25 / 16 = 1.5625. Displayed (toFixed(2)/toFixed(3)):
// 25.00px / 1.563rem.
assert.equal(16 * 1.25 ** 2, 25);
assert.equal(25 / 16, 1.5625);
const defaults = cases.find((c) => c.name === 'defaults-16-1.25');
assert.deepEqual(defaults.rows, [
  ['Step', 'px', 'rem'],
  ['xs', '10.24px', '0.640rem'],
  ['sm', '12.80px', '0.800rem'],
  ['base', '16.00px', '1.000rem'],
  ['lg', '20.00px', '1.250rem'],
  ['xl', '25.00px', '1.563rem'],
  ['2xl', '31.25px', '1.953rem'],
  ['3xl', '39.06px', '2.441rem'],
  ['4xl', '48.83px', '3.052rem'],
]);
assert.equal(defaults.meta, 'Base 16px · Ratio 1.25');

// rem is always px/16, never px/base: at base 20 the base row is 1.250rem.
const base20 = cases.find((c) => c.name === 'base-20-1.25');
assert.deepEqual(base20.rows[3], ['base', '20.00px', '1.250rem']);
assert.equal(base20.meta, 'Base 20px · Ratio 1.25');

// Every registry ratio string parses to the named choice's number and is
// used unchanged by the processor (all are above the 1.05 floor).
for (const [value, label] of REGISTRY_RATIOS) {
  const out = typeScale({ base: 16, ratio: value });
  assert.equal(out.effective.ratio, Number(value), label);
  assert.equal(out.meta, `Base 16px · Ratio ${Number(value)}`);
}

// Golden ratio spot checks, hand-derived: 16/1.618=9.888.. -> 9.89px,
// 16 x 1.618 = 25.888 -> 25.89px / 1.618rem (25.888/16 = 1.618).
const golden = cases.find((c) => c.name === 'golden-ratio-16-1.618');
assert.equal(golden.meta, 'Base 16px · Ratio 1.618');
assert.deepEqual(golden.rows[2], ['sm', '9.89px', '0.618rem']);
assert.deepEqual(golden.rows[4], ['lg', '25.89px', '1.618rem']);

// Below-min / zero / empty all floor at 10 in the processor; only a
// missing or non-numeric value reaches the num() fallback of 16.
for (const name of ['base-10-at-registry-min', 'base-5-below-min-floored', 'base-0-floored', 'base-empty-null-live-collect', 'base-empty-string-processor']) {
  const c = cases.find((x) => x.name === name);
  assert.equal(c.effective.base, 10, name);
  assert.equal(c.meta, 'Base 10px · Ratio 1.25', name);
  assert.deepEqual(c.rows, cases.find((x) => x.name === 'base-10-at-registry-min').rows, name);
}
for (const name of ['base-missing-fallback-16', 'non-numeric-fallback']) {
  const c = cases.find((x) => x.name === name);
  assert.equal(c.effective.base, 16, name);
  assert.equal(c.effective.ratio, 1.25, name);
  assert.deepEqual(c.rows, defaults.rows, name);
}

// Fractional base is used unrounded (meta keeps 16.5; base row 16.50px,
// 16.5/16 = 1.03125 -> 1.031rem).
const frac = cases.find((c) => c.name === 'fractional-base-16.5');
assert.equal(frac.meta, 'Base 16.5px · Ratio 1.25');
assert.deepEqual(frac.rows[3], ['base', '16.50px', '1.031rem']);

// Processor-only ratio edges (the select cannot produce these):
// numeric 2 passes Math.max unchanged; 0.5 floors to 1.05.
assert.equal(cases.find((c) => c.name === 'ratio-unknown-numeric-2-processor-only').meta, 'Base 16px · Ratio 2');
assert.equal(cases.find((c) => c.name === 'ratio-below-floor-0.5-processor-only').meta, 'Base 16px · Ratio 1.05');

const here = dirname(fileURLToPath(import.meta.url));
const fxPath = resolve(here, '../../tests/fixtures/examples/type-scale/cases.json');
mkdirSync(dirname(fxPath), { recursive: true });
writeFileSync(
  fxPath,
  `${JSON.stringify({ cases: cases.map(({ name, input, live, meta, rows }) => ({ name, input, live, meta, rows })) }, null, 2)}\n`,
);
console.log(`\nWrote ${cases.length} cases to ${fxPath}`);
console.log('All probe assertions passed.');
