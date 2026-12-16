// Plain-JS replication of the text-shadow-generator branch in
// src/tools/suite/design-suite.ts (lines 8-11 num helper and lines 203-210
// slug branch), same structure/template so the strings below are the
// processor's own output format. Equivalence: same Math.round calls,
// same Math.max(0, ...) blur floor, same `values.color || '#051c2c'`
// fallback, same template `text-shadow: ${x}px ${y}px ${blur}px ${color};`.
// Unlike the css-shadow-generator branch (lines 25-43) this branch parses
// NO colour channels: there is no parseInt(... ) || fallback, no rgba()
// conversion and no alpha/opacity argument, so colour is written verbatim
// and 00 channels are kept. It has no spread length, no inset keyword, no
// comma-separated second shadow and no swatchStyle/preview return.
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function generate(values) {
  const x = Math.round(num(values, 'x', 2));
  const y = Math.round(num(values, 'y', 3));
  const blur = Math.max(0, Math.round(num(values, 'blur', 6)));
  const color = String(values.color || '#051c2c');
  const css = `text-shadow: ${x}px ${y}px ${blur}px ${color};`;
  return { css };
}

const cases = [
  {
    name: 'defaults (registry initials x2 y3 blur6 #051c2c)',
    values: { x: 2, y: 3, blur: 6, color: '#051c2c' },
    expected: 'text-shadow: 2px 3px 6px #051c2c;',
  },
  {
    name: 'custom offsets and blur (matches .scratch/results/text-shadow-generator.json custom run)',
    values: { x: 8, y: 12, blur: 18, color: '#d92662' },
    expected: 'text-shadow: 8px 12px 18px #d92662;',
  },
  {
    name: 'negative X offset, sharp blur 0',
    values: { x: -6, y: 3, blur: 0, color: '#1a73e8' },
    expected: 'text-shadow: -6px 3px 0px #1a73e8;',
  },
  {
    name: 'negative offsets on both axes',
    values: { x: -4, y: -5, blur: 12, color: '#2251ff' },
    expected: 'text-shadow: -4px -5px 12px #2251ff;',
  },
  {
    name: 'registry extremes high (x40 y40 blur60)',
    values: { x: 40, y: 40, blur: 60, color: '#ffffff' },
    expected: 'text-shadow: 40px 40px 60px #ffffff;',
  },
  {
    name: 'registry extremes low (x-40 y-40 blur0)',
    values: { x: -40, y: -40, blur: 0, color: '#000000' },
    expected: 'text-shadow: -40px -40px 0px #000000;',
  },
  {
    name: 'black #000000 written verbatim, no 00-channel fallback',
    values: { x: 2, y: 3, blur: 6, color: '#000000' },
    expected: 'text-shadow: 2px 3px 6px #000000;',
  },
  {
    name: 'pure red #ff0000 written verbatim',
    values: { x: 5, y: 7, blur: 10, color: '#ff0000' },
    expected: 'text-shadow: 5px 7px 10px #ff0000;',
  },
  {
    name: 'green 00 channels #00ff00 written verbatim',
    values: { x: 1, y: 2, blur: 4, color: '#00ff00' },
    expected: 'text-shadow: 1px 2px 4px #00ff00;',
  },
  {
    name: 'opacity 0 supplied: no alpha argument exists, colour unchanged',
    values: { x: 2, y: 3, blur: 6, color: '#051c2c', opacity: 0 },
    expected: 'text-shadow: 2px 3px 6px #051c2c;',
  },
  {
    name: 'opacity 1 supplied: no alpha argument exists, colour unchanged',
    values: { x: 2, y: 3, blur: 6, color: '#051c2c', opacity: 1 },
    expected: 'text-shadow: 2px 3px 6px #051c2c;',
  },
  {
    name: 'spread supplied: ignored, only three lengths emitted',
    values: { x: 2, y: 3, blur: 6, color: '#051c2c', spread: 99 },
    expected: 'text-shadow: 2px 3px 6px #051c2c;',
  },
  {
    name: 'lengths rounded, blur floored at 0 via negative blur',
    values: { x: 8.6, y: 18.4, blur: -5, color: '#ff5733' },
    expected: 'text-shadow: 9px 18px 0px #ff5733;',
  },
  {
    name: 'processor does not clamp offsets/blur to field ranges',
    values: { x: 100, y: -80, blur: 120, color: '#051c2c' },
    expected: 'text-shadow: 100px -80px 120px #051c2c;',
  },
  {
    name: 'missing numeric keys fall back to branch defaults 2/3/6',
    values: {},
    expected: 'text-shadow: 2px 3px 6px #051c2c;',
  },
  {
    // workbench-client collectValues maps a cleared number field to null;
    // Number(null) is 0 (finite), so the branch defaults do not apply.
    name: 'cleared number fields collected as null become 0, not defaults',
    values: { x: null, y: null, blur: null, color: '#051c2c' },
    expected: 'text-shadow: 0px 0px 0px #051c2c;',
  },
  {
    name: 'short hex #fff at processor level written verbatim (picker never supplies it, no parsing)',
    values: { x: 2, y: 3, blur: 6, color: '#fff' },
    expected: 'text-shadow: 2px 3px 6px #fff;',
  },
  {
    name: 'empty colour falls back to #051c2c via ||',
    values: { x: 2, y: 3, blur: 6, color: '' },
    expected: 'text-shadow: 2px 3px 6px #051c2c;',
  },
];

let failures = 0;
const results = [];
for (const c of cases) {
  const out = generate(c.values);
  const ok = out.css === c.expected;
  const noInset = !out.css.includes('inset');
  const noCommaShadow = !out.css.slice(0, -1).includes(',');
  const noRgba = !out.css.includes('rgba(');
  const pass = ok && noInset && noCommaShadow && noRgba;
  if (!pass) failures += 1;
  results.push({ name: c.name, values: c.values, css: out.css, expected: c.expected, ok, noInset, noCommaShadow, noRgba });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${c.name}`);
  console.log(`      ${out.css}`);
}

console.log('\nJSON:');
console.log(JSON.stringify(results, null, 2));
if (failures) process.exit(1);
