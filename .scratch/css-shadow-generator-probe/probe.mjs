// Plain-JS replication of the css-shadow-generator branch in
// src/tools/suite/design-suite.ts (lines 8-11 num helper and lines 25-43
// slug branch), copied verbatim in structure/template so the strings below
// are the processor's own output format. Equivalence: same Math.round /
// Math.max / clamp calls, same `||` channel fallbacks, same template
// `${x}px ${y}px ${blur}px ${spread}px rgba(${r}, ${g}, ${b}, ${alpha})`
// wrapped as `box-shadow: ${shadow};`. No inset keyword, no comma-separated
// multi-shadow list, and no preset logic exist in that branch.
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function generate(values) {
  const x = Math.round(num(values, 'x', 0));
  const y = Math.round(num(values, 'y', 12));
  const blur = Math.max(0, Math.round(num(values, 'blur', 28)));
  const spread = Math.round(num(values, 'spread', -4));
  const color = String(values.color || '#051c2c');
  const alpha = Math.max(0, Math.min(1, num(values, 'opacity', 0.22)));
  const hex = color.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) || 5;
  const g = parseInt(hex.slice(2, 4), 16) || 28;
  const b = parseInt(hex.slice(4, 6), 16) || 44;
  const shadow = `${x}px ${y}px ${blur}px ${spread}px rgba(${r}, ${g}, ${b}, ${alpha})`;
  const css = `box-shadow: ${shadow};`;
  return {
    css,
    shadow,
    swatchStyle: { background: '#ffffff', boxShadow: shadow, width: '75%', margin: '18px auto', height: '72px' },
  };
}

const cases = [
  {
    name: 'defaults (registry initials x0 y12 blur28 spread-4 #051c2c opacity0.22)',
    values: { x: 0, y: 12, blur: 28, spread: -4, color: '#051c2c', opacity: 0.22 },
    expected: 'box-shadow: 0px 12px 28px -4px rgba(5, 28, 44, 0.22);',
  },
  {
    name: 'warm custom (matches .scratch/results/css-shadow-generator.json output1)',
    values: { x: 8, y: 18, blur: 40, spread: 2, color: '#ff5733', opacity: 0.35 },
    expected: 'box-shadow: 8px 18px 40px 2px rgba(255, 87, 51, 0.35);',
  },
  {
    name: 'negative offset-x tighter blue (matches results output2)',
    values: { x: -6, y: 24, blur: 16, spread: 0, color: '#1a73e8', opacity: 0.5 },
    expected: 'box-shadow: -6px 24px 16px 0px rgba(26, 115, 232, 0.5);',
  },
  {
    name: 'negative offsets both axes, brand colour',
    values: { x: -10, y: -8, blur: 20, spread: -2, color: '#2251ff', opacity: 0.3 },
    expected: 'box-shadow: -10px -8px 20px -2px rgba(34, 81, 255, 0.3);',
  },
  {
    name: 'alpha edge 0',
    values: { x: 0, y: 12, blur: 28, spread: -4, color: '#051c2c', opacity: 0 },
    expected: 'box-shadow: 0px 12px 28px -4px rgba(5, 28, 44, 0);',
  },
  {
    name: 'alpha edge 1',
    values: { x: 0, y: 12, blur: 28, spread: -4, color: '#051c2c', opacity: 1 },
    expected: 'box-shadow: 0px 12px 28px -4px rgba(5, 28, 44, 1);',
  },
  {
    name: 'alpha not rounded by processor (0.123 stays 0.123)',
    values: { x: 4, y: 10, blur: 24, spread: 0, color: '#051c2c', opacity: 0.123 },
    expected: 'box-shadow: 4px 10px 24px 0px rgba(5, 28, 44, 0.123);',
  },
  {
    name: 'alpha clamped above/below processor range',
    values: { x: 4, y: 10, blur: 24, spread: 0, color: '#051c2c', opacity: 1.5 },
    expected: 'box-shadow: 4px 10px 24px 0px rgba(5, 28, 44, 1);',
  },
  {
    name: 'alpha clamped negative to 0',
    values: { x: 4, y: 10, blur: 24, spread: 0, color: '#051c2c', opacity: -0.2 },
    expected: 'box-shadow: 4px 10px 24px 0px rgba(5, 28, 44, 0);',
  },
  {
    name: 'lengths rounded, blur floored at 0 via negative blur',
    values: { x: 8.6, y: 18.4, blur: -5, spread: 2.4, color: '#ff5733', opacity: 0.35 },
    expected: 'box-shadow: 9px 18px 0px 2px rgba(255, 87, 51, 0.35);',
  },
  {
    name: 'missing numeric keys fall back to branch defaults',
    values: { color: '#051c2c' },
    expected: 'box-shadow: 0px 12px 28px -4px rgba(5, 28, 44, 0.22);',
  },
  {
    // workbench-client collectValues maps a cleared number field to null;
    // Number(null) is 0 (finite), so the branch defaults do not apply.
    name: 'cleared number fields collected as null become 0, not defaults',
    values: { x: null, y: null, blur: null, spread: null, color: '#051c2c', opacity: null },
    expected: 'box-shadow: 0px 0px 0px 0px rgba(5, 28, 44, 0);',
  },
  {
    name: 'black #000000 channel fallback (|| 5/28/44), not rgba(0,0,0)',
    values: { x: 0, y: 12, blur: 28, spread: -4, color: '#000000', opacity: 0.22 },
    expected: 'box-shadow: 0px 12px 28px -4px rgba(5, 28, 44, 0.22);',
  },
  {
    name: 'pure red #ff0000 green/blue 00 fall back to 28/44',
    values: { x: 6, y: 14, blur: 30, spread: 0, color: '#ff0000', opacity: 0.4 },
    expected: 'box-shadow: 6px 14px 30px 0px rgba(255, 28, 44, 0.4);',
  },
  {
    name: 'short hex #fff at processor level (picker never supplies it)',
    values: { x: 6, y: 14, blur: 30, spread: 0, color: '#fff', opacity: 0.4 },
    expected: 'box-shadow: 6px 14px 30px 0px rgba(255, 15, 44, 0.4);',
  },
];

let failures = 0;
const results = [];
for (const c of cases) {
  const out = generate(c.values);
  const ok = out.css === c.expected;
  const noInset = !out.css.includes('inset');
  if (!ok || !noInset) failures += 1;
  results.push({ name: c.name, values: c.values, css: out.css, expected: c.expected, ok, noInset, swatchStyle: out.swatchStyle });
  console.log(`${ok && noInset ? 'PASS' : 'FAIL'}  ${c.name}`);
  console.log(`      ${out.css}`);
}

console.log('\nJSON:');
console.log(JSON.stringify(results, null, 2));
if (failures) process.exit(1);
