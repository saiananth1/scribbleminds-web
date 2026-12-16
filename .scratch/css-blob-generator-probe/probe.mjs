// Plain-JS replication of the css-blob-generator branch in
// src/tools/suite/design-extras.ts (lines 266-278), with the field
// defaults from src/tools/suite/registry.ts line 3997:
//   fields: color #2251ff, size 220, seed 7
// Equivalence: this function copies the processor arithmetic and string
// assembly verbatim (num helper, seeded LCG, pct, blob, size clamp,
// meta, swatchStyle fields, text template). The only behavioural context
// not replicated is the workbench rendering, which is Playwright's job.

function blobGen(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const seedVal = Math.round(num('seed', 7));
  const rand = (() => { let s = seedVal * 2654435761 % 4294967296; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const pct = () => Math.round(30 + rand() * 40);
  const blob = `${pct()}% ${pct()}% ${pct()}% ${pct()}% / ${pct()}% ${pct()}% ${pct()}% ${pct()}%`;
  const size = Math.max(50, Math.round(num('size', 220)));
  return {
    meta: `Organic blob (seed ${seedVal}), ${size}px.`,
    swatchStyle: { background: String(values.color || '#2251ff'), borderRadius: blob, width: `${size}px`, height: `${size}px`, margin: '10px auto' },
    text: `.blob {\n  width: ${size}px;\n  height: ${size}px;\n  border-radius: ${blob};\n}`,
    blob,
    seedVal,
    size,
    pcts: blob.replaceAll('%', '').split(/[\s/]+/).filter(Boolean).map(Number),
  };
}

const cases = [
  { name: 'defaults', values: { color: '#2251ff', size: 220, seed: 7 } },
  { name: 'seed-0', values: { color: '#2251ff', size: 220, seed: 0 } },
  { name: 'seed-1', values: { color: '#2251ff', size: 220, seed: 1 } },
  { name: 'seed-12-size-300', values: { color: '#ff6a00', size: 300, seed: 12 } },
  { name: 'seed-42-size-140-orange', values: { color: '#ff6a00', size: 140, seed: 42 } },
  { name: 'size-below-minimum', values: { color: '#2251ff', size: 10, seed: 7 } },
  { name: 'size-800', values: { color: '#2251ff', size: 800, seed: 7 } },
  { name: 'size-fractional-220.5', values: { color: '#2251ff', size: 220.5, seed: 7 } },
  { name: 'seed-negative-1', values: { color: '#2251ff', size: 220, seed: -1 } },
  { name: 'seed-999-size-50', values: { color: '#2251ff', size: 50, seed: 999 } },
];

const out = cases.map((c) => {
  const r = blobGen(c.values);
  return { name: c.name, values: c.values, meta: r.meta, blob: r.blob, pcts: r.pcts, size: r.size, seedVal: r.seedVal, text: r.text, swatchStyle: r.swatchStyle };
});
console.log(JSON.stringify(out, null, 2));

// Invariants: every percentage is an integer in 30..70, meta/text shape,
// determinism (same seed -> same blob), size floor, no upper clamp here.
let min = Infinity, max = -Infinity;
for (let seed = 0; seed < 10000; seed++) {
  for (const p of blobGen({ seed, size: 220 }).pcts) { min = Math.min(min, p); max = Math.max(max, p); }
}
console.log(`\nseed sweep 0..9999: pct min=${min} max=${max}`);
console.log('determinism seed7 twice:', blobGen({ seed: 7, size: 220 }).blob === blobGen({ seed: 7, size: 220 }).blob);
console.log('fallbacks non-finite:', JSON.stringify(blobGen({ seed: 'x', size: undefined, color: '' })));
console.log('empty-string size (Number("")=0 -> floor 50):', blobGen({ seed: 7, size: '' }).size);
console.log('large size no upper clamp 5000:', blobGen({ seed: 7, size: 5000 }).size, blobGen({ seed: 7, size: 5000 }).meta);
console.log('fractional seed 7.6 -> round:', blobGen({ seed: 7.6, size: 220 }).seedVal);
