// Plain-JS replication of the slug === 'neumorphism-generator' branch of
// src/tools/suite/design-suite.ts (lines 212-227) plus its num() helper
// (lines 8-11). Equivalence: the function below copies the branch's
// statements verbatim, only replacing the TypeScript `values` record with
// a plain object. No colour derivation exists in the branch: the surface
// colour is passed through untouched and both shadows are fixed rgba()
// constants, so replication is exact for every input.
import { mkdirSync, writeFileSync } from 'node:fs';

function processNeumorphism(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  const bg = String(values.background || '#e0e5ec');
  const dist = Math.max(4, Math.round(num('distance', 10)));
  const blur = dist * 2;
  const css = [
    `background: ${bg};`,
    `border-radius: 16px;`,
    `box-shadow: ${dist}px ${dist}px ${blur}px rgba(0, 0, 0, 0.14), -${dist}px -${dist}px ${blur}px rgba(255, 255, 255, 0.8);`,
  ].join('\n');
  return {
    meta: `Soft neumorphism (${dist}px elevation)`,
    swatchStyle: { background: bg, borderRadius: '16px', boxShadow: `${dist}px ${dist}px ${blur}px rgba(0,0,0,0.14), -${dist}px -${dist}px ${blur}px rgba(255,255,255,0.8)`, width: '75%', margin: '16px auto', height: '72px' },
    text: css,
    format: 'code',
  };
}

const probeCases = [
  { name: 'defaults', values: { background: '#e0e5ec', distance: '10' } },
  { name: 'custom surface 18', values: { background: '#cfd8ff', distance: '18' } },
  { name: 'black base', values: { background: '#000000', distance: '10' } },
  { name: 'white base', values: { background: '#ffffff', distance: '10' } },
  { name: 'dark base', values: { background: '#2c2f36', distance: '12' } },
  { name: 'UI minimum distance 4', values: { background: '#e0e5ec', distance: '4' } },
  { name: 'UI maximum distance 40', values: { background: '#e0e5ec', distance: '40' } },
  { name: 'distance below floor -> 4', values: { background: '#e0e5ec', distance: '0' } },
  { name: 'distance 2.6 -> rounds 3 -> floor 4', values: { background: '#e0e5ec', distance: '2.6' } },
  { name: 'distance 10.6 -> 11', values: { background: '#e0e5ec', distance: '10.6' } },
  { name: 'cleared distance (empty string -> 0 -> floor 4)', values: { background: '#e0e5ec', distance: '' } },
  { name: 'missing distance -> fallback 10', values: { background: '#e0e5ec' } },
  { name: 'above UI max 55 (processor has no upper clamp)', values: { background: '#e0e5ec', distance: '55' } },
  { name: 'missing background -> fallback #e0e5ec', values: { distance: '10' } },
  { name: 'uppercase background preserved verbatim', values: { background: '#E0E5EC', distance: '10' } },
];

const fixtureCases = [
  { name: 'defaults', values: { background: '#e0e5ec', distance: '10' } },
  { name: 'custom surface 18', values: { background: '#cfd8ff', distance: '18' } },
  { name: 'black base', values: { background: '#000000', distance: '10' } },
  { name: 'white base', values: { background: '#ffffff', distance: '10' } },
  { name: 'UI minimum distance 4', values: { background: '#e0e5ec', distance: '4' } },
  { name: 'UI maximum distance 40', values: { background: '#e0e5ec', distance: '40' } },
];

function toEntry({ name, values }) {
  const out = processNeumorphism(values);
  return { name, values, meta: out.meta, css: out.text, swatchStyle: out.swatchStyle };
}

for (const c of probeCases) {
  const out = processNeumorphism(c.values);
  console.log(`=== ${c.name} values=${JSON.stringify(c.values)}`);
  console.log(`meta=${JSON.stringify(out.meta)}`);
  console.log(`css=${JSON.stringify(out.text)}`);
  console.log(`swatchStyle=${JSON.stringify(out.swatchStyle)}`);
}

const book = { cases: fixtureCases.map(toEntry) };
const fixturePath = new URL('../../tests/fixtures/examples/neumorphism-generator/cases.json', import.meta.url);
mkdirSync(new URL('.', fixturePath).pathname, { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify(book, null, 2)}\n`);
console.log(`wrote fixture: ${fixturePath.pathname} (${book.cases.length} cases)`);
