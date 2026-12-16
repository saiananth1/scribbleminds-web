// Plain-JS replication of the gradient-generator branch in
// src/tools/suite/design-suite.ts (lines 8-11 num helper and lines 13-23
// slug branch), copied verbatim in structure/template so the strings below
// are the processor's own output format. Equivalence: same Number()/isFinite
// fallback in num, same Math.round on angle, same `||` color/kind fallbacks,
// same ternary: kind === 'radial' -> radial-gradient(circle, start, end),
// otherwise linear-gradient(angledeg, start, end), wrapped as
// `background: ${bg};`. Two stops only, never with positions/units after
// the colors. No clamp/normalisation of angle, no conic branch, no presets,
// no stop-position fields exist in that branch or in registry.ts fields
// (start color, end color, angle number 0-360 step 1, kind select
// linear/radial).
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function generate(values) {
  const start = String(values.start || '#2251ff');
  const end = String(values.end || '#00a9f4');
  const angle = Math.round(num(values, 'angle', 135));
  const kind = String(values.kind || 'linear');
  const bg = kind === 'radial'
    ? `radial-gradient(circle, ${start}, ${end})`
    : `linear-gradient(${angle}deg, ${start}, ${end})`;
  const css = `background: ${bg};`;
  return {
    css,
    bg,
    swatchStyle: { background: bg, height: '96px' },
  };
}

const cases = [
  {
    name: 'defaults (registry initials start #2251ff end #00a9f4 angle 135 kind linear)',
    values: { start: '#2251ff', end: '#00a9f4', angle: 135, kind: 'linear' },
    expected: 'background: linear-gradient(135deg, #2251ff, #00a9f4);',
  },
  {
    name: 'radial defaults, angle 135 ignored',
    values: { start: '#2251ff', end: '#00a9f4', angle: 135, kind: 'radial' },
    expected: 'background: radial-gradient(circle, #2251ff, #00a9f4);',
  },
  {
    name: 'warm custom linear 90deg',
    values: { start: '#ff5733', end: '#ffb347', angle: 90, kind: 'linear' },
    expected: 'background: linear-gradient(90deg, #ff5733, #ffb347);',
  },
  {
    name: 'warm custom radial, angle 90 ignored',
    values: { start: '#ff5733', end: '#ffb347', angle: 90, kind: 'radial' },
    expected: 'background: radial-gradient(circle, #ff5733, #ffb347);',
  },
  {
    name: 'angle edge 0',
    values: { start: '#2251ff', end: '#00a9f4', angle: 0, kind: 'linear' },
    expected: 'background: linear-gradient(0deg, #2251ff, #00a9f4);',
  },
  {
    name: 'angle edge 360 written as 360deg, not normalised to 0deg',
    values: { start: '#2251ff', end: '#00a9f4', angle: 360, kind: 'linear' },
    expected: 'background: linear-gradient(360deg, #2251ff, #00a9f4);',
  },
  {
    name: 'angle 180',
    values: { start: '#1a73e8', end: '#051c2c', angle: 180, kind: 'linear' },
    expected: 'background: linear-gradient(180deg, #1a73e8, #051c2c);',
  },
  {
    name: 'angle fractional 135.6 rounds to 136deg',
    values: { start: '#2251ff', end: '#00a9f4', angle: 135.6, kind: 'linear' },
    expected: 'background: linear-gradient(136deg, #2251ff, #00a9f4);',
  },
  {
    name: 'angle fractional 135.4 rounds to 135deg',
    values: { start: '#2251ff', end: '#00a9f4', angle: 135.4, kind: 'linear' },
    expected: 'background: linear-gradient(135deg, #2251ff, #00a9f4);',
  },
  {
    name: 'same color both stops',
    values: { start: '#ff0000', end: '#ff0000', angle: 45, kind: 'linear' },
    expected: 'background: linear-gradient(45deg, #ff0000, #ff0000);',
  },
  {
    name: 'black start #000000 inserted verbatim, no channel fallback in this branch',
    values: { start: '#000000', end: '#00a9f4', angle: 90, kind: 'linear' },
    expected: 'background: linear-gradient(90deg, #000000, #00a9f4);',
  },
  {
    name: 'missing angle key falls back to 135 via num fallback',
    values: { start: '#2251ff', end: '#00a9f4', kind: 'linear' },
    expected: 'background: linear-gradient(135deg, #2251ff, #00a9f4);',
  },
  {
    name: 'missing kind falls back to linear',
    values: { start: '#2251ff', end: '#00a9f4', angle: 90 },
    expected: 'background: linear-gradient(90deg, #2251ff, #00a9f4);',
  },
  {
    name: 'missing start/end fall back to #2251ff/#00a9f4',
    values: { angle: 90, kind: 'linear' },
    expected: 'background: linear-gradient(90deg, #2251ff, #00a9f4);',
  },
  {
    // workbench-client collectValues maps a cleared number field to null;
    // Number(null) is 0 (finite), so the branch default 135 does not apply.
    name: 'cleared angle collected as null becomes 0deg, not 135deg',
    values: { start: '#ff5733', end: '#ffb347', angle: null, kind: 'linear' },
    expected: 'background: linear-gradient(0deg, #ff5733, #ffb347);',
  },
  {
    name: 'any non-radial kind (e.g. conic, not offered by the select) falls through to linear',
    values: { start: '#2251ff', end: '#00a9f4', angle: 90, kind: 'conic' },
    expected: 'background: linear-gradient(90deg, #2251ff, #00a9f4);',
  },
  {
    name: 'processor-level negative angle -90 is rounded but not clamped (field min is 0)',
    values: { start: '#2251ff', end: '#00a9f4', angle: -90, kind: 'linear' },
    expected: 'background: linear-gradient(-90deg, #2251ff, #00a9f4);',
  },
  {
    name: 'processor-level angle 720 is rounded but not normalised modulo 360',
    values: { start: '#2251ff', end: '#00a9f4', angle: 720, kind: 'linear' },
    expected: 'background: linear-gradient(720deg, #2251ff, #00a9f4);',
  },
  {
    name: 'radial with angle 0 still circle only, angle absent',
    values: { start: '#2251ff', end: '#00a9f4', angle: 0, kind: 'radial' },
    expected: 'background: radial-gradient(circle, #2251ff, #00a9f4);',
  },
];

let failures = 0;
const results = [];
for (const c of cases) {
  const out = generate(c.values);
  const ok = out.css === c.expected;
  const noStopPosition = !/%/.test(out.css);
  const noConic = !out.css.includes('conic-gradient');
  if (!ok || !noStopPosition || !noConic) failures += 1;
  results.push({
    name: c.name,
    values: c.values,
    css: out.css,
    expected: c.expected,
    ok,
    noStopPosition,
    noConic,
    swatchStyle: out.swatchStyle,
  });
  console.log(`${ok && noStopPosition && noConic ? 'PASS' : 'FAIL'}  ${c.name}`);
  console.log(`      ${out.css}`);
}

console.log('\nJSON:');
console.log(JSON.stringify(results, null, 2));
if (failures) process.exit(1);
