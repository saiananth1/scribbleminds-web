// Replicates buildDoc() from src/components/interactive/PlaygroundStudio.astro
// (css-playground branch, line 50):
//   `<!doctype html><style>\n${cssEl?.value ?? ''}\n</style>\n${html}`
// No selector is generated, no property is added, removed, reordered or
// validated by the tool: the CSS textarea value is placed verbatim between
// <style> and </style>, and the HTML textarea value verbatim after it.
// The same string is assigned to iframe[data-preview].srcdoc on render and
// saved as css-playground.html by Download HTML.
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../../src/components/interactive/PlaygroundStudio.astro', import.meta.url),
  'utf8',
);

const checks = [
  source.includes("`<!doctype html><style>\\n${cssEl?.value ?? ''}\\n</style>\\n${html}`"),
  source.includes('sandbox="allow-scripts allow-modals"'),
  source.includes('setTimeout(render, 250)'),
  source.includes('a.download = `${slug}.html`'),
  source.includes("type: 'text/html'"),
  source.includes('frame.srcdoc = buildDoc()'),
  source.includes("'Preview updated just now.'"),
];
console.log('source verbatim checks (buildDoc, sandbox, 250ms, download name, status):', checks.join(' '));
if (checks.some((ok) => !ok)) {
  console.error('FAIL: PlaygroundStudio source no longer matches the replicated assembly');
  process.exit(1);
}

const buildDoc = (html, css) => `<!doctype html><style>\n${css}\n</style>\n${html}`;

const HTML = '<p class="card">Preview card</p>';
const cases = [
  ['defaults empty/empty', '', ''],
  ['hero CSS only (html empty)', '', '.card { color: #2251ff; }'],
  ['border + padding', HTML, '.card { border: 2px solid #051c2c; padding: 16px; }'],
  [
    'background + radius + shadow',
    HTML,
    '.card { background: #2251ff; border-radius: 12px; box-shadow: 0 8px 24px rgba(5, 28, 44, 0.25); padding: 16px; }',
  ],
  ['transform', HTML, '.card { transform: rotate(-2deg); }'],
  ['invalid declaration kept verbatim', HTML, '.card { border: 2px solid ; padding: 16px; }'],
];

for (const [name, html, css] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(JSON.stringify(buildDoc(html, css)));
  console.log(buildDoc(html, css));
}
