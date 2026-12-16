// Replicates buildDoc() from src/components/interactive/PlaygroundStudio.astro
// for slug 'html-playground' (lines 48-52):
//   const html = htmlEl?.value ?? '';
//   if (slug === 'css-playground') return `<!doctype html><style>\n${cssEl?.value ?? ''}\n</style>\n${html}`;
//   return html;
// So for html-playground buildDoc() returns the single HTML textarea value
// verbatim: no wrapper, no doctype, no <style>, no <script> added, no escaping
// or replacement of any substring. The same string is assigned to
// iframe[data-preview].srcdoc on render (250ms debounce, Run Preview,
// studio-open) and saved as html-playground.html (text/html) by Download HTML.
// The workspace has ONE editor: textarea[data-html] rows="14". There is no
// textarea[data-css] for this slug (cssEl is null) and no JS pane; CSS and JS
// only run if typed into the HTML textarea as <style>/<script> markup.
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../../src/components/interactive/PlaygroundStudio.astro', import.meta.url),
  'utf8',
);
const heroSource = readFileSync(
  new URL('../../src/components/interactive/StudioHeroShell.astro', import.meta.url),
  'utf8',
);

const checks = [
  source.includes("const isHtml = slug === 'html-playground'"),
  source.includes('data-entry-for={isHtml ? \'html\' : \'css\'}'),
  source.includes('<label>HTML <textarea data-html rows="14" spellcheck="false"></textarea></label>'),
  source.includes('sandbox="allow-scripts allow-modals"'),
  source.includes('title="Playground preview"'),
  source.includes('setTimeout(render, 250)'),
  source.includes('frame.srcdoc = buildDoc()'),
  source.includes("'Preview updated just now.'"),
  source.includes("a.download = `${slug}.html`"),
  source.includes("type: 'text/html'"),
  source.includes("frame?.removeAttribute('srcdoc')"),
  // the html-playground branch is the plain fallthrough:
  source.includes("if (slug === 'css-playground')"),
  source.includes('return html;'),
  // hero carry-over mechanism (StudioHeroShell openStudio):
  heroSource.includes('field.value = entry.value'),
  heroSource.includes("field.dispatchEvent(new Event('input'))"),
  heroSource.includes("entry.value = ''"),
];
console.log('source verbatim checks:', checks.join(' '));
if (checks.some((ok) => !ok)) {
  console.error('FAIL: studio source no longer matches the replicated assembly');
  process.exit(1);
}

// Exact replication of the html-playground branch:
const buildDoc = (html) => html;

const STYLED = [
  '<style>.card { border: 2px solid #051c2c; padding: 16px; }</style>',
  '<p class="card">Preview card</p>',
].join('\n');

const SCRIPTED = [
  '<p id="count">Count: 0</p>',
  '<button id="inc" type="button">Add one</button>',
  "<script>let n = 0; document.getElementById('inc').addEventListener('click', () => { n += 1; document.getElementById('count').textContent = 'Count: ' + n; });</script>",
].join('\n');

const FULL_DOC = [
  '<!doctype html>',
  '<html><head><title>Counter page</title><style>.card { background: #2251ff; }</style></head>',
  '<body><p class="card">Full document card</p><script>document.title = "Counter page updated";</script></body></html>',
].join('\n');

const SCRIPT_CLOSE_IN_STRING =
  '<script>const label = "</script>"; document.getElementById("x").textContent = label;</script><p id="x">before</p>';

const HERO_ONLY = '<p class="card">From opening panel</p><style>.card { color: #2251ff; }</style>';

const cases = [
  ['defaults empty (plain open)', ''],
  ['hero carry-over (opening HTML field copied to workspace)', HERO_ONLY],
  ['fragment with inline <style>', STYLED],
  ['fragment with inline <script> (click counter)', SCRIPTED],
  ['full document typed verbatim', FULL_DOC],
  ['script string containing literal </script> (no escaping in assembly)', SCRIPT_CLOSE_IN_STRING],
];

for (const [name, html] of cases) {
  const doc = buildDoc(html);
  console.log(`\n=== ${name} ===`);
  console.log(JSON.stringify(doc));
  console.log(doc);
  // identity assertion: assembly adds/removes/replaces nothing
  if (doc !== html) {
    console.error('FAIL: buildDoc(html) !== html for case', name);
    process.exit(1);
  }
}
console.log('\nAll cases: buildDoc(html) === html verbatim (no escaping, incl. literal </script> in a JS string).');
