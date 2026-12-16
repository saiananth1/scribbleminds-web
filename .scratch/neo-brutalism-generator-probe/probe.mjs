import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Verbatim port of the slug === 'neo-brutalism-generator' branch in
// src/tools/suite/design-suite.ts (lines 78-94), including its local num()
// helper. Field labels, starting values and ranges come from
// src/tools/suite/registry.ts (lines 1624-1638).
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function build(values) {
  const bg = String(values.background || '#fadd7c');
  const border = String(values.borderColor || '#111111');
  const offset = Math.max(2, Math.round(num(values, 'offset', 6)));
  const css = [
    `background: ${bg};`,
    `border: 2px solid ${border};`,
    `box-shadow: ${offset}px ${offset}px 0 ${border};`,
    `border-radius: 4px;`,
  ].join('\n');
  return {
    css,
    meta: `${offset}px offset neo-brutal card`,
    swatchStyle: {
      background: bg,
      border: `2px solid ${border}`,
      boxShadow: `${offset}px ${offset}px 0 ${border}`,
      width: '75%',
      margin: '12px auto',
      height: '72px',
    },
  };
}

const DEFAULT_CSS = [
  'background: #fadd7c;',
  'border: 2px solid #111111;',
  'box-shadow: 6px 6px 0 #111111;',
  'border-radius: 4px;',
].join('\n');

const cases = [
  {
    name: 'defaults',
    values: { background: '#fadd7c', borderColor: '#111111', offset: 6 },
    css: DEFAULT_CSS,
    meta: '6px offset neo-brutal card',
  },
  {
    name: 'offset minimum edge 2',
    values: { background: '#fadd7c', borderColor: '#111111', offset: 2 },
    css: [
      'background: #fadd7c;',
      'border: 2px solid #111111;',
      'box-shadow: 2px 2px 0 #111111;',
      'border-radius: 4px;',
    ].join('\n'),
    meta: '2px offset neo-brutal card',
  },
  {
    name: 'offset maximum edge 20',
    values: { background: '#fadd7c', borderColor: '#111111', offset: 20 },
    css: [
      'background: #fadd7c;',
      'border: 2px solid #111111;',
      'box-shadow: 20px 20px 0 #111111;',
      'border-radius: 4px;',
    ].join('\n'),
    meta: '20px offset neo-brutal card',
  },
  {
    name: 'offset below minimum clamps to 2',
    values: { background: '#fadd7c', borderColor: '#111111', offset: 1 },
    css: [
      'background: #fadd7c;',
      'border: 2px solid #111111;',
      'box-shadow: 2px 2px 0 #111111;',
      'border-radius: 4px;',
    ].join('\n'),
    meta: '2px offset neo-brutal card',
  },
  {
    name: 'custom colors',
    values: { background: '#ff6b6b', borderColor: '#051c2c', offset: 8 },
    css: [
      'background: #ff6b6b;',
      'border: 2px solid #051c2c;',
      'box-shadow: 8px 8px 0 #051c2c;',
      'border-radius: 4px;',
    ].join('\n'),
    meta: '8px offset neo-brutal card',
  },
  {
    name: 'empty colors fall back to defaults',
    values: { background: '', borderColor: '', offset: 6 },
    css: DEFAULT_CSS,
    meta: '6px offset neo-brutal card',
  },
  {
    name: 'fractional offset rounds',
    values: { background: '#fadd7c', borderColor: '#111111', offset: 6.6 },
    css: [
      'background: #fadd7c;',
      'border: 2px solid #111111;',
      'box-shadow: 7px 7px 0 #111111;',
      'border-radius: 4px;',
    ].join('\n'),
    meta: '7px offset neo-brutal card',
  },
];

// Assert every expected string is exactly what the ported branch emits.
for (const entry of cases) {
  const got = build(entry.values);
  if (got.css !== entry.css) {
    throw new Error(
      `CSS mismatch for ${entry.name}.\nExpected:\n${entry.css}\nGot:\n${got.css}`,
    );
  }
  if (got.meta !== entry.meta) {
    throw new Error(`Meta mismatch for ${entry.name}: expected ${entry.meta}, got ${got.meta}`);
  }
}

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'neo-brutalism-generator', 'cases.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${cases.length} cases to ${outPath}`);
for (const entry of cases) {
  console.log(`--- ${entry.name} ---`);
  console.log(entry.css);
  console.log(entry.meta);
}
