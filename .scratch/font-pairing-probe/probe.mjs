// Font Pairing probe: extract the coded catalogue from
// src/tools/suite/design-extras.ts (FONT_PAIRINGS literal, lines 49-70)
// and replicate the processor branch (slug === 'font-pairing', lines
// 203-211) exactly, plus the registry field definition
// (src/tools/suite/registry.ts line 3993: style select, initial
// 'modern', values modern/classic/editorial/playful).
//
// Equivalence: FONT_PAIRINGS is pure data (Record<string, [string,string,string][]>)
// with no computation, and the branch is a map/join over it. The probe
// parses the literal out of the source file (so counts/order come from
// the shipped code, not a hand copy) and re-implements only the branch's
// five lines. Determinism: there is no Math.random, Date, or seed anywhere
// in the branch — the same style value always yields the same meta, rows
// and text, in catalogue order. Unknown styles fall back to the modern
// pairs while the meta line still capitalises the raw requested style.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const src = readFileSync('src/tools/suite/design-extras.ts', 'utf8');

// --- Extract FONT_PAIRINGS literal from source ---
const start = src.indexOf('const FONT_PAIRINGS');
const end = src.indexOf('};', start);
if (start < 0 || end < 0) throw new Error('FONT_PAIRINGS literal not found');
const literal = src.slice(src.indexOf('{', start), end + 1);
// The literal is valid JS object syntax (single-quoted strings, trailing
// commas) once evaluated as an expression.
const FONT_PAIRINGS = new Function(`return (${literal});`)();

// --- Replicate the processor branch verbatim (design-extras.ts:203-211) ---
function processFontPairing(values) {
  const style = String(values.style || 'modern');
  const pairs = FONT_PAIRINGS[style] ?? FONT_PAIRINGS.modern;
  return {
    meta: `${style[0].toUpperCase() + style.slice(1)} font pairings.`,
    rows: [['Heading font', 'Body font', 'Why it works'], ...pairs.map(([h, b, w]) => [h, b, w])],
    text: pairs.map(([h, b, w]) => `${h} + ${b} — ${w}`).join('\n'),
  };
}

// --- Catalogue inventory, computed from the extracted data ---
const styles = Object.keys(FONT_PAIRINGS);
const allPairs = styles.flatMap((s) => FONT_PAIRINGS[s].map(([h, b, w]) => ({ style: s, heading: h, body: b, why: w })));
const headingFamilies = [...new Set(allPairs.map((p) => p.heading))];
const bodyFamilies = [...new Set(allPairs.map((p) => p.body))];
const allFamilies = [...new Set(allPairs.flatMap((p) => [p.heading, p.body]))];
const bodyCounts = {};
for (const p of allPairs) bodyCounts[p.body] = (bodyCounts[p.body] ?? 0) + 1;
const repeatedBodies = Object.entries(bodyCounts).filter(([, n]) => n > 1);

const inventory = {
  styles,
  pairsPerStyle: Object.fromEntries(styles.map((s) => [s, FONT_PAIRINGS[s].length])),
  totalPairs: allPairs.length,
  distinctHeadingFamilies: headingFamilies.length,
  distinctBodyFamilies: bodyFamilies.length,
  distinctFamiliesOverall: allFamilies.length,
  familiesInBothRoles: headingFamilies.filter((f) => bodyFamilies.includes(f)),
  repeatedBodyFamilies: repeatedBodies,
  pairs: allPairs,
};

// --- Deterministic cases: default + each style + fallbacks ---
const cases = [];
const inputs = [
  ['default-missing', {}],
  ['modern', { style: 'modern' }],
  ['classic', { style: 'classic' }],
  ['editorial', { style: 'editorial' }],
  ['playful', { style: 'playful' }],
  ['unknown-style', { style: 'bogus' }],
  ['empty-style', { style: '' }],
];
for (const [name, values] of inputs) {
  const out = processFontPairing(values);
  cases.push({ name, input: values, meta: out.meta, rows: out.rows, text: out.text });
}

// --- Determinism check: same input twice, plus order stability ---
const repeat = processFontPairing({ style: 'classic' });
const repeat2 = processFontPairing({ style: 'classic' });
const deterministic = JSON.stringify(repeat) === JSON.stringify(repeat2)
  && cases.filter((c) => c.name === 'classic')[0].text === repeat.text;

// Branch throws nothing for any string style; empty catalog lookup never occurs.
const throws = inputs.map(([name, values]) => {
  try { processFontPairing(values); return [name, false]; } catch { return [name, true]; }
});

mkdirSync('.scratch/font-pairing-probe', { recursive: true });
writeFileSync('.scratch/font-pairing-probe/results.json', JSON.stringify({ inventory, cases, deterministic, throws }, null, 2) + '\n');
mkdirSync('tests/fixtures/examples/font-pairing', { recursive: true });
const fixtureCases = cases
  .filter((c) => ['default-missing', 'modern', 'classic', 'editorial', 'playful', 'unknown-style'].includes(c.name))
  .map((c) => ({ name: c.name, style: c.input.style ?? null, meta: c.meta, text: c.text, rows: c.rows }));
writeFileSync('tests/fixtures/examples/font-pairing/cases.json', JSON.stringify({ cases: fixtureCases }, null, 2) + '\n');

console.log(JSON.stringify({
  styles,
  pairsPerStyle: inventory.pairsPerStyle,
  totalPairs: inventory.totalPairs,
  distinctHeadingFamilies: inventory.distinctHeadingFamilies,
  distinctBodyFamilies: inventory.distinctBodyFamilies,
  distinctFamiliesOverall: inventory.distinctFamiliesOverall,
  familiesInBothRoles: inventory.familiesInBothRoles,
  repeatedBodyFamilies: inventory.repeatedBodyFamilies,
  deterministic,
  throws,
}, null, 2));
for (const c of cases) {
  console.log(`\n--- ${c.name} ---`);
  console.log(`meta: ${c.meta}`);
  console.log(c.text);
}
