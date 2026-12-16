// Plain-JS replication of the css-noise-generator branch in
// src/tools/suite/design-extras.ts (lines 280-291), with the field
// defaults from src/tools/suite/registry.ts line 3998:
//   fields: opacity 0.35, frequency 0.8 (both number inputs)
// Equivalence: this function copies the processor arithmetic and string
// assembly verbatim (num helper, both clamps, svg template, encodeURIComponent
// call, meta, swatchStyle fields, text template). The only behavioural context
// not replicated is browser rendering of feTurbulence, which is Playwright's
// job for the live replay. The code string is deterministic in (opacity,
// frequency): there is NO Math.random, NO seed attribute and NO canvas in the
// branch — the only place "randomness" can appear is how a browser rasterises
// feTurbulence at render time, which no emitted string asserts.

function noiseGen(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const opacity = Math.max(0.02, Math.min(1, num('opacity', 0.35)));
  const baseFrequency = Math.max(0.1, Math.min(5, num('frequency', 0.8)));
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${baseFrequency}' numOctaves='3' stitchTiles='stitch'/></filter><rect width='300' height='300' filter='url(%23n)' opacity='${opacity}'/></svg>`;
  const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return {
    meta: `SVG noise tile (opacity ${opacity}, frequency ${baseFrequency}).`,
    swatchStyle: { backgroundImage: `url("${uri}")`, height: '90px' },
    text: `.noise {\n  background-image: url("${uri}");\n}\n.noise::after {\n  content: "";\n  position: absolute;\n  inset: 0;\n  background-image: url("${uri}");\n  opacity: ${opacity};\n  pointer-events: none;\n}`,
    svg,
    uri,
    opacity,
    baseFrequency,
  };
}

const cases = [
  { name: 'defaults', values: { opacity: 0.35, frequency: 0.8 } },
  { name: 'custom-0.12-1.7', values: { opacity: 0.12, frequency: 1.7 } },
  { name: 'custom-0.65-0.45', values: { opacity: 0.65, frequency: 0.45 } },
  { name: 'floors', values: { opacity: 0, frequency: 0 } },
  { name: 'ceilings', values: { opacity: 2, frequency: 9 } },
  { name: 'fractional-kept', values: { opacity: 0.123456, frequency: 1.2345 } },
];

const out = cases.map((c) => {
  const r = noiseGen(c.values);
  return { name: c.name, values: c.values, meta: r.meta, opacity: r.opacity, baseFrequency: r.baseFrequency, svg: r.svg, uri: r.uri, text: r.text, swatchStyle: r.swatchStyle };
});
console.log(JSON.stringify(out, null, 2));

// Invariants / edge probes printed for the landing copy.
const d = noiseGen({ opacity: 0.35, frequency: 0.8 });
console.log('\n-- invariants --');
console.log('determinism same inputs twice:', noiseGen({ opacity: 0.35, frequency: 0.8 }).text === d.text);
console.log('uri contains url(%2523n) double-encoded hash:', d.uri.includes('url(%2523n)'));
console.log('decoded svg contains url(%23n):', decodeURIComponent(d.uri).includes("filter='url(%23n)'"));
console.log('svg has seed attr:', /seed=/.test(d.svg), '| feColorMatrix:', d.svg.includes('feColorMatrix'), '| numOctaves=3:', d.svg.includes("numOctaves='3'"));
console.log('opacity occurrences in text (rect attr encoded + ::after):', (d.text.match(/opacity/g) || []).length, '| ::after opacity:', /opacity: 0\.35;/.test(d.text));
console.log('non-finite fallback:', noiseGen({ opacity: 'x', frequency: undefined }).meta);
console.log('empty-string (Number("")=0 -> floors):', noiseGen({ opacity: '', frequency: '' }).meta);
console.log('below-range clamp:', noiseGen({ opacity: -1, frequency: 0.01 }).meta);
console.log('above-range clamp:', noiseGen({ opacity: 99, frequency: 99 }).meta);
console.log('trailing-zero formatting 0.350/1.70:', noiseGen({ opacity: 0.350, frequency: 1.70 }).meta);
console.log('integer formatting 1/5:', noiseGen({ opacity: 1, frequency: 5 }).meta);
console.log('text prefix/suffix:', JSON.stringify(d.text.slice(0, 60)), JSON.stringify(d.text.slice(-30)));

// Fixture book for the Playwright replay (tests/.../cases.json).
import { writeFileSync } from 'node:fs';
const fixtureCases = cases
  .filter((c) => ['defaults', 'custom-0.12-1.7', 'custom-0.65-0.45', 'floors', 'ceilings'].includes(c.name))
  .map((c) => {
    const r = noiseGen(c.values);
    return { name: c.name, opacity: c.values.opacity, frequency: c.values.frequency, clampedOpacity: r.opacity, clampedFrequency: r.baseFrequency, meta: r.meta, svg: r.svg, uri: r.uri, text: r.text };
  });
writeFileSync(new URL('../../tests/fixtures/examples/css-noise-generator/cases.json', import.meta.url), `${JSON.stringify({ cases: fixtureCases }, null, 2)}\n`);
console.log('wrote tests/fixtures/examples/css-noise-generator/cases.json with', fixtureCases.length, 'cases');
