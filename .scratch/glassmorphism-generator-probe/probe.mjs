// Plain-JS replication of the glassmorphism-generator branch in
// src/tools/suite/design-suite.ts (num helper lines 8-11 and slug branch
// lines 60-76), copied verbatim in structure/template so the strings below
// are the processor's own output format. Equivalence: same Math.round /
// Math.max floor on blur, same Math.max(0.05, Math.min(0.95, ...)) clamp on
// opacity with no rounding, same five-line array joined with '\n'
// (background, backdrop-filter, -webkit-backdrop-filter, fixed border,
// fixed radius), same meta template and same fixed swatchStyle gradient.
// No saturate() function, no tint-colour input, no radius/border input and
// no box-shadow exist in that branch.
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function generate(values) {
  const blur = Math.max(0, Math.round(num(values, 'blur', 14)));
  const alpha = Math.max(0.05, Math.min(0.95, num(values, 'opacity', 0.24)));
  const css = [
    `background: rgba(255, 255, 255, ${alpha});`,
    `backdrop-filter: blur(${blur}px);`,
    `-webkit-backdrop-filter: blur(${blur}px);`,
    `border: 1px solid rgba(255, 255, 255, 0.35);`,
    `border-radius: 12px;`,
  ].join('\n');
  return {
    css,
    meta: `Glassmorphism (${blur}px blur, ${Math.round(alpha * 100)}% tint)`,
    swatchStyle: { background: 'linear-gradient(135deg, #2251ff 0%, #00a9f4 100%)', height: '88px' },
  };
}

// Expected strings below are hand-derived from the branch templates above
// (alpha interpolated unrounded, blur rounded/floored, fixed border and
// radius lines). The probe fails unless replication matches them exactly.
const cases = [
  {
    name: 'defaults (registry initials blur14 opacity0.24)',
    values: { blur: 14, opacity: 0.24 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.24);',
      'backdrop-filter: blur(14px);',
      '-webkit-backdrop-filter: blur(14px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (14px blur, 24% tint)',
  },
  {
    name: 'field minimum edges (blur0 opacity0.05)',
    values: { blur: 0, opacity: 0.05 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.05);',
      'backdrop-filter: blur(0px);',
      '-webkit-backdrop-filter: blur(0px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (0px blur, 5% tint)',
  },
  {
    name: 'field maximum edges (blur40 opacity0.95)',
    values: { blur: 40, opacity: 0.95 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.95);',
      'backdrop-filter: blur(40px);',
      '-webkit-backdrop-filter: blur(40px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (40px blur, 95% tint)',
  },
  {
    name: 'heavy blur light tint (blur32 opacity0.12)',
    values: { blur: 32, opacity: 0.12 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.12);',
      'backdrop-filter: blur(32px);',
      '-webkit-backdrop-filter: blur(32px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (32px blur, 12% tint)',
  },
  {
    name: 'soft blur stronger tint (blur6 opacity0.5)',
    values: { blur: 6, opacity: 0.5 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.5);',
      'backdrop-filter: blur(6px);',
      '-webkit-backdrop-filter: blur(6px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (6px blur, 50% tint)',
  },
  {
    name: 'alpha below processor floor clamps to 0.05 (opacity 0)',
    values: { blur: 14, opacity: 0 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.05);',
      'backdrop-filter: blur(14px);',
      '-webkit-backdrop-filter: blur(14px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (14px blur, 5% tint)',
  },
  {
    name: 'alpha above processor ceiling clamps to 0.95 (opacity 1.5)',
    values: { blur: 14, opacity: 1.5 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.95);',
      'backdrop-filter: blur(14px);',
      '-webkit-backdrop-filter: blur(14px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (14px blur, 95% tint)',
  },
  {
    name: 'alpha unrounded by processor (0.123 stays, meta rounds to 12%)',
    values: { blur: 14, opacity: 0.123 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.123);',
      'backdrop-filter: blur(14px);',
      '-webkit-backdrop-filter: blur(14px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (14px blur, 12% tint)',
  },
  {
    name: 'blur rounded to whole pixels (14.6 -> 15)',
    values: { blur: 14.6, opacity: 0.24 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.24);',
      'backdrop-filter: blur(15px);',
      '-webkit-backdrop-filter: blur(15px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (15px blur, 24% tint)',
  },
  {
    name: 'negative blur floored at 0 (-5 -> 0)',
    values: { blur: -5, opacity: 0.24 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.24);',
      'backdrop-filter: blur(0px);',
      '-webkit-backdrop-filter: blur(0px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (0px blur, 24% tint)',
  },
  {
    name: 'processor sets no blur ceiling (55 -> 55px, field max is 40)',
    values: { blur: 55, opacity: 0.24 },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.24);',
      'backdrop-filter: blur(55px);',
      '-webkit-backdrop-filter: blur(55px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (55px blur, 24% tint)',
  },
  {
    name: 'missing numeric keys fall back to branch defaults 14 / 0.24',
    values: {},
    expectedCss: [
      'background: rgba(255, 255, 255, 0.24);',
      'backdrop-filter: blur(14px);',
      '-webkit-backdrop-filter: blur(14px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (14px blur, 24% tint)',
  },
  {
    // workbench-client collectValues maps a cleared number field to null;
    // Number(null) is 0 (finite), so branch defaults do not apply: blur 0
    // and alpha clamped from 0 up to the 0.05 processor floor.
    name: 'cleared number fields collected as null become 0, then clamp/floor',
    values: { blur: null, opacity: null },
    expectedCss: [
      'background: rgba(255, 255, 255, 0.05);',
      'backdrop-filter: blur(0px);',
      '-webkit-backdrop-filter: blur(0px);',
      'border: 1px solid rgba(255, 255, 255, 0.35);',
      'border-radius: 12px;',
    ].join('\n'),
    expectedMeta: 'Glassmorphism (0px blur, 5% tint)',
  },
];

let failures = 0;
const results = [];
for (const c of cases) {
  const out = generate(c.values);
  const ok = out.css === c.expectedCss && out.meta === c.expectedMeta;
  const noSaturate = !out.css.includes('saturate');
  const fixedLines =
    out.css.includes('border: 1px solid rgba(255, 255, 255, 0.35);') &&
    out.css.includes('border-radius: 12px;');
  if (!ok || !noSaturate || !fixedLines) failures += 1;
  results.push({ name: c.name, values: c.values, css: out.css, meta: out.meta, ok, noSaturate, fixedLines, swatchStyle: out.swatchStyle });
  console.log(`${ok && noSaturate && fixedLines ? 'PASS' : 'FAIL'}  ${c.name}`);
  console.log(`      meta: ${out.meta}`);
  console.log(out.css.split('\n').map((l) => `      ${l}`).join('\n'));
}

console.log('\nJSON:');
console.log(JSON.stringify(results, null, 2));
if (failures) process.exit(1);
