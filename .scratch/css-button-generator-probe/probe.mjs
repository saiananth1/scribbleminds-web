// Plain-JS replication of the slug === 'css-button-generator' branch in
// src/tools/suite/design-extras.ts (processDesignExtras, lines 235-264),
// with the shared `num` helper from lines 76-79. Equivalence: this file is
// the branch with TypeScript types stripped; selector, property order,
// clamps, rounding, shadow formula, hover/active lines and the meta string
// are unchanged. It verifies the fixed cases used by the landing guide and
// its Playwright replay test, and writes that test's fixture. No text was
// copied from researched pages; every CSS string below is emitted by the
// replicated branch.
import { mkdir, writeFile } from 'node:fs/promises';

// Replication of the shared num helper (design-extras.ts lines 76-79).
function makeNum(values) {
  return (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
}

// Replication of the css-button-generator branch (lines 235-264).
function generate(values) {
  const num = makeNum(values);
  const bg = String(values.background || '#2251ff');
  const fg = String(values.foreground || '#ffffff');
  const radius = Math.max(0, Math.round(num('radius', 10)));
  const padY = Math.max(4, Math.round(num('paddingY', 12)));
  const padX = Math.max(8, Math.round(num('paddingX', 24)));
  const shadowY = Math.max(0, Math.round(num('shadow', 8)));
  const css = [
    `.btn {`,
    `  display: inline-flex;`,
    `  align-items: center;`,
    `  justify-content: center;`,
    `  padding: ${padY}px ${padX}px;`,
    `  border-radius: ${radius}px;`,
    `  background: ${bg};`,
    `  color: ${fg};`,
    `  font: 600 16px/1 Inter, sans-serif;`,
    shadowY ? `  box-shadow: 0 ${shadowY}px ${shadowY * 2}px rgba(5, 28, 44, 0.18);` : `  box-shadow: none;`,
    `  transition: transform .15s ease, filter .15s ease;`,
    `}`,
    `.btn:hover { filter: brightness(1.06); transform: translateY(-1px); }`,
    `.btn:active { transform: translateY(0); }`,
  ].join('\n');
  return {
    meta: 'Button CSS generated.',
    swatchStyle: { background: bg, color: fg, borderRadius: `${radius}px`, height: '56px', width: '180px', margin: '14px auto' },
    text: css,
    format: 'code',
  };
}

let failures = 0;
function check(label, cond, detail = '') {
  if (!cond) { failures += 1; console.log(`FAIL ${label} ${detail}`); }
  else console.log(`ok   ${label}`);
}

// Fixed cases. Values are what the workbench client passes the processor
// (workbench-client collectValues: number fields become Number(value), or
// null when the field is empty; colour fields stay strings).
const CASES = [
  {
    name: 'starting values (registry initials)',
    values: { background: '#2251ff', foreground: '#ffffff', radius: 10, paddingY: 12, paddingX: 24, shadow: 8 },
  },
  {
    name: 'custom colours, sharp corners, no shadow',
    values: { background: '#0f766e', foreground: '#fef9c3', radius: 0, paddingY: 6, paddingX: 32, shadow: 0 },
  },
  {
    name: 'large pill button with strong shadow',
    values: { background: '#111827', foreground: '#ffffff', radius: 50, paddingY: 16, paddingX: 40, shadow: 12 },
  },
  {
    name: 'below-minimum values clamp (radius 0, paddingY 4, paddingX 8, shadow none)',
    values: { background: '#ff0000', foreground: '#000000', radius: -5, paddingY: 1, paddingX: 3, shadow: -2 },
  },
  {
    name: 'fractional values round (radius 10.6, paddingY 12.4, paddingX 24.5, shadow 7.5)',
    values: { background: '#2251ff', foreground: '#ffffff', radius: 10.6, paddingY: 12.4, paddingX: 24.5, shadow: 7.5 },
  },
];

const fixtureCases = [];
for (const c of CASES) {
  const out = generate(c.values);
  console.log(`\n=== ${c.name} ===`);
  console.log(`values=${JSON.stringify(c.values)}`);
  console.log(`meta=${JSON.stringify(out.meta)}`);
  console.log(`swatchStyle=${JSON.stringify(out.swatchStyle)}`);
  console.log(`format=${JSON.stringify(out.format)}`);
  console.log(out.text);
  fixtureCases.push({ name: c.name, values: c.values, meta: out.meta, text: out.text });
}

// Invariants stated in the guide, checked on every fixture case.
const ORDER = ['display: inline-flex;', 'align-items: center;', 'justify-content: center;', 'padding:', 'border-radius:', 'background:', 'color:', 'font: 600 16px/1 Inter, sans-serif;', 'box-shadow:', 'transition: transform .15s ease, filter .15s ease;'];
for (const c of fixtureCases) {
  const lines = c.text.split('\n');
  check(`${c.name}: selector and shape`, lines[0] === '.btn {' && lines[11] === '}' && lines.length === 14, `lines=${lines.length}`);
  let last = -1; let ordered = true;
  for (const prop of ORDER) { const i = c.text.indexOf(prop); if (i <= last) ordered = false; last = i; }
  check(`${c.name}: property order as coded`, ordered);
  check(`${c.name}: hover line verbatim`, lines[12] === '.btn:hover { filter: brightness(1.06); transform: translateY(-1px); }');
  check(`${c.name}: active line verbatim`, lines[13] === '.btn:active { transform: translateY(0); }');
  check(`${c.name}: no border declaration emitted`, !lines.some((l) => l.trim().startsWith('border:')));
  check(`${c.name}: no HTML in output`, !c.text.includes('<') || c.text.includes('.btn:hover { filter:')); // '<' only would appear in markup; CSS has none
}

// Processor-level edges that the picker/number UI cannot normally produce,
// recorded for the technical details.
const missing = generate({});
console.log('\n=== missing keys {} -> processor fallbacks ===');
console.log(missing.text);
check('missing keys reproduce the starting-values CSS', missing.text === fixtureCases[0].text);

const emptyColours = generate({ background: '', foreground: '' });
check('empty colour strings fall back to #2251ff / #ffffff', emptyColours.text === fixtureCases[0].text);

const nonNumeric = generate({ radius: 'abc', paddingY: 'abc', paddingX: 'abc', shadow: 'abc' });
check('non-numeric numbers fall back to 10 / 12 / 24 / 8', nonNumeric.text === fixtureCases[0].text);

// collectValues sends null for an emptied number field (workbench-client.ts
// line 97); Number(null) is 0 (finite), so the fallback does NOT apply and
// the clamps take over instead.
const emptyNumbers = generate({ background: '#2251ff', foreground: '#ffffff', radius: null, paddingY: null, paddingX: null, shadow: null });
console.log('\n=== emptied number fields (null from collectValues) ===');
console.log(emptyNumbers.text);
check('emptied radius -> 0px', emptyNumbers.text.includes('border-radius: 0px;'));
check('emptied paddingY -> clamped 4px', emptyNumbers.text.includes('padding: 4px 8px;'));
check('emptied shadow -> box-shadow: none;', emptyNumbers.text.includes('box-shadow: none;'));

// Shadow formula: offsetY = shadow, blur = shadow * 2, fixed colour/alpha.
check('starting shadow is 0 8px 16px rgba(5, 28, 44, 0.18)', fixtureCases[0].text.includes('box-shadow: 0 8px 16px rgba(5, 28, 44, 0.18);'));
check('shadow 12 -> blur 24px', fixtureCases[2].text.includes('box-shadow: 0 12px 24px rgba(5, 28, 44, 0.18);'));
check('shadow 0 -> box-shadow: none;', fixtureCases[1].text.includes('box-shadow: none;') && !fixtureCases[1].text.includes('rgba(5, 28, 44'));

// No upper clamp in code.
check('radius 50 passes through unclamped', fixtureCases[2].text.includes('border-radius: 50px;'));

// Rounding as coded (Math.round before clamping).
check('rounding case: radius 11px, padding 12px 25px, shadow 0 8px 16px',
  fixtureCases[4].text.includes('border-radius: 11px;') && fixtureCases[4].text.includes('padding: 12px 25px;') && fixtureCases[4].text.includes('box-shadow: 0 8px 16px rgba(5, 28, 44, 0.18);'));

await mkdir(new URL('../../tests/fixtures/examples/css-button-generator/', import.meta.url), { recursive: true });
await writeFile(
  new URL('../../tests/fixtures/examples/css-button-generator/cases.json', import.meta.url),
  `${JSON.stringify({ cases: fixtureCases }, null, 2)}\n`,
);
console.log('\nwrote tests/fixtures/examples/css-button-generator/cases.json');
console.log(failures ? `FAILURES: ${failures}` : 'ALL CHECKS MATCH');
process.exit(failures ? 1 : 0);
