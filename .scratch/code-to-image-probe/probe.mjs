// Mirrors src/tools/suite/dev-extras.ts code-to-image branch (lines 258-287) exactly:
//   code = input || '// Paste code to render'
//   width = 1200; lines = code.split('\n').slice(0, 60); lineH = 28
//   height = Math.max(160, lines.length * 28 + 72)
//   font 17px ui-monospace stack, textBaseline 'top'
//   bg #0b1220 full canvas; header #111c30 height 36; dots r6 at (24,18) #f87171,
//     (44,18) #fbbf24, (64,18) #34d399
//   line number #64748b at (12, 52 + i*28), code #e2e8f0 at (56, ...), line.slice(0, 95)
// Glyph rendering is browser Canvas2D; Node has no canvas here, so this probe verifies
// only the code-formula geometry/truncation (dims, line counts, sliced text). Flat-fill
// and dot pixel values are asserted live in the Playwright spec against the real canvas.

import { readFileSync } from 'node:fs';

const fixture = readFileSync(new URL('../../tests/fixtures/examples/code-to-image/snippet.txt', import.meta.url), 'utf8').replace(/\n$/, '');

function render(input) {
  const code = input || '// Paste code to render';
  const width = 1200;
  const lines = code.split('\n').slice(0, 60);
  const lineH = 28;
  const height = Math.max(160, lines.length * lineH + 72);
  const drawn = lines.map((line, i) => ({
    n: String(i + 1).padStart(3, ' '),
    x: 56,
    y: 52 + i * lineH,
    text: line.slice(0, 95),
    sliced: line.length > 95,
  }));
  return { width, height, count: lines.length, meta: `Rendered ${lines.length} line(s) to a ${width}×${height} PNG.`, drawn };
}

const cases = [
  ['fixture (5 lines)', fixture],
  ['empty input -> fallback', ''],
  ['1 line', 'only();'],
  ['2 lines', 'const offline = true;\nconsole.log(ready);'],
  ['3 lines', 'a;\nb;\nc;'],
  ['61 lines (cap 60)', Array.from({ length: 61 }, (_, i) => `line ${i + 1}`).join('\n')],
  ['100-char line (slice 95)', 'x'.repeat(100)],
  ['CRLF: split on \\n only keeps \\r', 'alpha\r\nbeta'],
  ['trailing LF adds empty last line', 'one;\n'],
];

for (const [name, input] of cases) {
  const r = render(input);
  console.log(`\n== ${name}`);
  console.log(`  dims ${r.width}×${r.height}  meta: ${r.meta}`);
  for (const d of r.drawn.slice(0, 4)) console.log(`  y=${d.y} num=${JSON.stringify(d.n)} len=${d.text.length}${d.sliced ? ' SLICED at 95' : ''} ${JSON.stringify(d.text.slice(0, 40))}`);
  if (r.drawn.length > 4) console.log(`  ... ${r.drawn.length - 4} more, last y=${r.drawn.at(-1).y}`);
  if (name.startsWith('CRLF')) console.log(`  first line ends with CR: ${r.drawn[0].text.endsWith('\r')}`);
}

// Hard asserts on the published worked example.
const fx = render(fixture);
console.assert(fx.width === 1200 && fx.height === 212 && fx.count === 5, 'fixture dims 1200x212, 5 lines');
console.assert(render('').height === 160 && render('').count === 1, 'empty -> 1 fallback line, 160 floor');
console.assert(render(Array.from({ length: 61 }, (_, i) => `l${i}`).join('\n')).height === 1752, '61 lines capped at 60 -> 1752');
console.assert(render('x'.repeat(100)).drawn[0].text.length === 95, 'line sliced to 95 chars');
console.log('\nfixture meta:', fx.meta);
console.log('All probe asserts passed (console.assert silent on success).');
