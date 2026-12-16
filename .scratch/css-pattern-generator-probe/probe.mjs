// Plain-JS replication of the css-pattern-generator branch in
// src/tools/suite/images-extras.ts (lines 303-326), with the field
// defaults from src/tools/suite/registry.ts line 3883:
//   pattern stripes (values stripes,checkerboard,dots,grid),
//   foreground #2251ff, background #ffffff, size 24. No angle field.
// Equivalence: this function copies the processor arithmetic and string
// assembly verbatim (num helper, fg/bg fallbacks, size clamp
// Math.max(6, Math.round(num('size',24))), per-kind css templates,
// meta, swatchStyle branches, text template `.pattern {\n  ${css}\n}`).
// The only behavioural context not replicated is the workbench rendering,
// which is Playwright's job. The dots/grid css strings contain embedded
// \n with no indent, so only the first declaration line gets two spaces.

function cssPattern(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const fg = String(values.foreground || '#2251ff');
  const bg = String(values.background || '#ffffff');
  const size = Math.max(6, Math.round(num('size', 24)));
  const kind = String(values.pattern || 'stripes');
  let css = '';
  if (kind === 'checkerboard') {
    css = `background: repeating-conic-gradient(${fg} 0% 25%, ${bg} 0% 50%) 0 0 / ${size * 2}px ${size * 2}px;`;
  } else if (kind === 'dots') {
    css = `background-image: radial-gradient(circle, ${fg} ${Math.max(1, size / 6)}px, transparent ${Math.max(2, size / 4)}px);\nbackground-size: ${size}px ${size}px;\nbackground-color: ${bg};`;
  } else if (kind === 'grid') {
    css = `background-image: linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, transparent 1px);\nbackground-size: ${size}px ${size}px;\nbackground-color: ${bg};`;
  } else {
    css = `background: repeating-linear-gradient(45deg, ${fg} 0 ${Math.max(2, size / 3)}px, ${bg} ${Math.max(2, size / 3)}px ${size}px);`;
  }
  return {
    meta: `CSS ${kind} pattern.`,
    swatchStyle: kind === 'dots' || kind === 'grid'
      ? { backgroundColor: bg, backgroundImage: kind === 'dots' ? `radial-gradient(circle, ${fg} ${Math.max(1, size / 6)}px, transparent ${Math.max(2, size / 4)}px)` : `linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, transparent 1px)`, backgroundSize: `${size}px ${size}px`, height: '96px' }
      : { background: css.replace('background: ', '').replace(/;$/, ''), height: '96px' },
    text: `.pattern {\n  ${css}\n}`,
    css,
    kind,
    size,
  };
}

const cases = [
  { name: 'defaults-stripes', values: { pattern: 'stripes', foreground: '#2251ff', background: '#ffffff', size: 24 } },
  { name: 'defaults-checkerboard', values: { pattern: 'checkerboard', foreground: '#2251ff', background: '#ffffff', size: 24 } },
  { name: 'defaults-dots', values: { pattern: 'dots', foreground: '#2251ff', background: '#ffffff', size: 24 } },
  { name: 'defaults-grid', values: { pattern: 'grid', foreground: '#2251ff', background: '#ffffff', size: 24 } },
  { name: 'custom-stripes', values: { pattern: 'stripes', foreground: '#e11d48', background: '#fef3c7', size: 36 } },
  { name: 'custom-checkerboard', values: { pattern: 'checkerboard', foreground: '#0f766e', background: '#ecfeff', size: 20 } },
  { name: 'custom-dots', values: { pattern: 'dots', foreground: '#e11d48', background: '#fef3c7', size: 36 } },
  { name: 'custom-grid', values: { pattern: 'grid', foreground: '#0f766e', background: '#ecfeff', size: 20 } },
];

const out = cases.map((c) => {
  const r = cssPattern(c.values);
  return { name: c.name, values: c.values, meta: r.meta, text: r.text, size: r.size, swatchStyle: r.swatchStyle };
});
console.log(JSON.stringify(out, null, 2));

// Cross-check against .scratch/results/css-pattern-generator.json live outputs:
// dots #e11d48/#fef3c7 size36 and checkerboard #0f766e/#ecfeff size20 must match.
const liveDots = ".pattern {\n  background-image: radial-gradient(circle, #e11d48 6px, transparent 9px);\nbackground-size: 36px 36px;\nbackground-color: #fef3c7;\n}";
const liveCheck = ".pattern {\n  background: repeating-conic-gradient(#0f766e 0% 25%, #ecfeff 0% 50%) 0 0 / 40px 40px;\n}";
console.log('\nmatch live dots:', cssPattern({ pattern: 'dots', foreground: '#e11d48', background: '#fef3c7', size: 36 }).text === liveDots);
console.log('match live checkerboard:', cssPattern({ pattern: 'checkerboard', foreground: '#0f766e', background: '#ecfeff', size: 20 }).text === liveCheck);

// Edges
console.log('size 1 -> floor 6 stripes:', cssPattern({ pattern: 'stripes', foreground: '#2251ff', background: '#ffffff', size: 1 }).text);
console.log('size 0 -> floor 6 dots:', cssPattern({ pattern: 'dots', foreground: '#2251ff', background: '#ffffff', size: 0 }).text);
console.log('empty size (Number("")=0 -> 6):', cssPattern({ pattern: 'grid', foreground: '#2251ff', background: '#ffffff', size: '' }).size);
console.log('non-numeric size -> fallback 24:', cssPattern({ pattern: 'stripes', foreground: '#2251ff', background: '#ffffff', size: 'x' }).size);
console.log('size 25 stripes fractional:/3 =', 25 / 3, cssPattern({ pattern: 'stripes', foreground: '#2251ff', background: '#ffffff', size: 25 }).text);
console.log('size 25 dots fractional:', cssPattern({ pattern: 'dots', foreground: '#2251ff', background: '#ffffff', size: 25 }).text);
console.log('size 5000 no ceiling:', cssPattern({ pattern: 'checkerboard', foreground: '#2251ff', background: '#ffffff', size: 5000 }).size, cssPattern({ pattern: 'checkerboard', foreground: '#2251ff', background: '#ffffff', size: 5000 }).text);
console.log('size 24.6 rounds:', cssPattern({ pattern: 'stripes', foreground: '#2251ff', background: '#ffffff', size: 24.6 }).size);
console.log('empty colours fallback:', cssPattern({ pattern: 'stripes', foreground: '', background: '', size: 24 }).text);
console.log('unknown kind bogus -> else stripes css, meta keeps kind:', cssPattern({ pattern: 'bogus', foreground: '#2251ff', background: '#ffffff', size: 24 }).meta, cssPattern({ pattern: 'bogus', foreground: '#2251ff', background: '#ffffff', size: 24 }).text);
console.log('missing pattern -> stripes:', cssPattern({ foreground: '#2251ff', background: '#ffffff', size: 24 }).meta);
