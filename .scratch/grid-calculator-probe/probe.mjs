// Probe replicating src/tools/suite/dev-extras.ts grid-calculator branch exactly:
//   const num = (k, fallback) => { const v = Number(values[k]); return Number.isFinite(v) ? v : fallback; };
//   container = Math.max(100, num('container', 1200))
//   cols = Math.max(1, Math.min(24, Math.round(num('columns', 12))))
//   gap = Math.max(0, num('gap', 24))
//   colW = (container - gap * (cols - 1)) / cols
//   meta = `Column width ${colW.toFixed(2)}px at ${container}px container.`
//   rows = Metric/Value, Container, Columns, Gap, Column width (${colW.toFixed(2)}px)
//   text = `.grid {\n  display: grid;\n  grid-template-columns: repeat(${cols}, 1fr);\n  gap: ${gap}px;\n  max-width: ${container}px;\n}\n/* column width at ${container}px: ${colW.toFixed(2)}px */`

function grid(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const container = Math.max(100, num('container', 1200));
  const cols = Math.max(1, Math.min(24, Math.round(num('columns', 12))));
  const gap = Math.max(0, num('gap', 24));
  const colW = (container - gap * (cols - 1)) / cols;
  const css = `.grid {\n  display: grid;\n  grid-template-columns: repeat(${cols}, 1fr);\n  gap: ${gap}px;\n  max-width: ${container}px;\n}\n/* column width at ${container}px: ${colW.toFixed(2)}px */`;
  return {
    meta: `Column width ${colW.toFixed(2)}px at ${container}px container.`,
    rows: [['Metric', 'Value'], ['Container', `${container}px`], ['Columns', String(cols)], ['Gap', `${gap}px`], ['Column width', `${colW.toFixed(2)}px`]],
    text: css,
  };
}

const cases = [
  ['default 1200/12/24', { container: 1200, columns: 12, gap: 24 }],
  ['960/12/20', { container: 960, columns: 12, gap: 20 }],
  ['800/4/16', { container: 800, columns: 4, gap: 16 }],
  ['375/4/16', { container: 375, columns: 4, gap: 16 }],
  ['clamp low/high/negative-gap 80/99/-5', { container: 80, columns: 99, gap: -5 }],
  ['columns rounds 1200/12.6/24', { container: 1200, columns: 12.6, gap: 24 }],
  ['fractional 1200.5/12/24.25', { container: 1200.5, columns: 12, gap: 24.25 }],
  ['overflow negative colW 100/24/24', { container: 100, columns: 24, gap: 24 }],
  ['single column 600/1/24', { container: 600, columns: 1, gap: 24 }],
  ['empty strings', { container: '', columns: '', gap: '' }],
  ['non-finite fallback-ish NaN', { container: 'abc', columns: 'x', gap: 'y' }],
  ['columns 0.4 -> round 0 -> clamp 1', { container: 600, columns: 0.4, gap: 24 }],
  ['columns 24.6 -> round 25 -> clamp 24', { container: 1200, columns: 24.6, gap: 24 }],
];

for (const [name, values] of cases) {
  const r = grid(values);
  console.log(`\n=== ${name} ===`);
  console.log('meta:', r.meta);
  console.log('rows:', JSON.stringify(r.rows));
  console.log('text:');
  console.log(r.text);
}
