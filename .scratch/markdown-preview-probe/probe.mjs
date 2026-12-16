// Probe for the Markdown Preview studio.
//
// src/tools/definitions/markdown-preview/workspace.astro mounts the same
// shared component as the markdown-editor sibling:
// src/components/interactive/MarkdownStudio.astro (lines 11-33 markup,
// lines 35-102 script). There is no Markdown package import: package.json
// has no marked/markdown-it/DOMPurify dependency, and the preview is built
// by a hand-written esc/inline/toHtml converter (MarkdownStudio.astro
// lines 41-80), ported verbatim below with its render() assignment and
// status line (lines 81-86) and its two download builders (lines 88-98).
// This probe statically checks the component for this slug's selectors,
// download filenames, blob types and HTML template, then runs the ported
// converter over fixed samples to record expected preview HTML, status
// text and download contents in
// tests/fixtures/examples/markdown-preview/cases.json.
//
// Catalogue from MarkdownStudio.astro (slug = tool.slug):
//   root        #studio-markdown-preview (id from slug, line 13)
//   entry       textarea[data-entry-for="input"], label "Markdown to
//               preview", placeholder "Paste your Markdown" (line 12).
//               StudioHeroShell.astro lines 127-144 copy a non-empty
//               entry value into the workspace field, dispatch 'input',
//               then fire 'studio-open' on .studio. Launch button
//               [data-studio-launch] is labelled from copy.title:
//               "Open Markdown Preview" (StudioHeroShell line 16).
//   editor      textarea[data-input], label "Markdown", rows=16,
//               spellcheck=false, no initial value, no placeholder
//               (lines 18-20)
//   preview     span.studio-preview-label "Preview" plus
//               article[data-preview].studio-preview (lines 21-24).
//               render() sets innerHTML to toHtml(text), or the fallback
//               '<p><em>Nothing to preview yet.</em></p>' when empty
//               (line 83), runs on each 'input' event (line 87) and on
//               'studio-open' (line 100).
//   status      [data-status].studio-status, initial text
//               "0 words · 0 characters" (line 15); render() recounts
//               from the SOURCE text (lines 84-85).
//   actions     [data-action="download-html"] "Download HTML" (primary),
//               [data-action="download-md"] "Download Markdown",
//               [data-action="clear"] "Clear" (lines 27-29)
// There is no file input, drag-drop handler, localStorage/sessionStorage
// or keyboard-shortcut handler in the component script.
//
// Parser scope, exactly as coded (lines 41-80):
//   - CRLF -> LF, then one line at a time; blank lines emit nothing;
//     blocks joined with '\n'. Two adjacent text lines are two paragraphs.
//   - esc replaces & < > with entities before inline markup is built, so
//     typed HTML shows as visible text, including inside fenced code.
//   - inline, in order: `code` -> <code>, **strong** -> <strong>,
//     *em* -> <em>, [text](https?://...) -> anchor with
//     rel="noopener noreferrer" target="_blank". The link pattern allows
//     no spaces or ')' in the address and only http:// or https://.
//   - blocks: ^#{1,6}\s+ -> <h1>..<h6>; ^\s*[-*+] -> grouped flat <ul>
//     (a non-list line, blank line, heading or fence closes it; indent
//     does not nest); a trimmed line starting '> ' -> one <blockquote>
//     for that line; a trimmed line starting with triple backticks
//     toggles <pre><code> (language word ignored, contents escaped,
//     unclosed fence/list closed at end of input).
// Word count (lines 84-85): words from text.trim().split(/\s+/) on the
// source, so '#' and '-' markers count as tokens; characters is the raw
// text.length; both displayed with toLocaleString().
// Downloads:
//   - Download Markdown: Blob([source], type 'text/markdown'), filename
//     'markdown.md', editor value verbatim.
//   - Download HTML: Blob([doc], type 'text/html'), filename
//     'markdown.html', doc is the fixed template of line 89:
//     doctype / meta charset / title "Markdown preview" / body /
//     toHtml(source) / /body. No html/head element, no stylesheet, the
//     empty-source fallback is not inserted.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = new URL('../../', `file://${here}/`);
const readRepo = (rel) => readFileSync(new URL(rel, repoRoot), 'utf8');

const component = readRepo('src/components/interactive/MarkdownStudio.astro');
const shell = readRepo('src/components/interactive/StudioHeroShell.astro');
const workspace = readRepo('src/tools/definitions/markdown-preview/workspace.astro');
const definition = readRepo('src/tools/definitions/markdown-preview/definition.ts');
const pkg = readRepo('package.json');

function assertIncludes(haystack, needle, label) {
  if (!haystack.includes(needle)) throw new Error(`static extraction failed for ${label}: missing ${JSON.stringify(needle)}`);
}
function assertExcludes(haystack, needle, label) {
  if (haystack.includes(needle)) throw new Error(`static extraction failed for ${label}: unexpected ${JSON.stringify(needle)}`);
}

// --- Static extraction ---------------------------------------------------
assertIncludes(workspace, "from '../../../components/interactive/MarkdownStudio.astro'", 'markdown-preview workspace.astro');
assertIncludes(workspace, '<MarkdownStudio', 'markdown-preview workspace.astro');
for (const needle of [
  'data-entry-for="input"',
  'Markdown to preview',
  'placeholder="Paste your Markdown"',
  '<label>Markdown',
  'data-input',
  'studio-preview-label">Preview',
  'data-preview',
  'data-status',
  '0 words · 0 characters',
  'data-action="download-html"',
  'data-action="download-md"',
  'data-action="clear"',
  'Download HTML',
  'Download Markdown',
  'Nothing to preview yet.',
  "a.download = 'markdown.html'",
  "a.download = 'markdown.md'",
  "type: 'text/html'",
  "type: 'text/markdown'",
  '<!doctype html>',
  '<meta charset="utf-8">',
  '<title>Markdown preview</title>',
  'text.trim().split(/\\s+/).length',
  'previewEl.innerHTML = toHtml(text)',
  "previewEl.innerHTML = toHtml(text) || '<p><em>Nothing to preview yet.</em></p>'",
  "addEventListener('input', render)",
  "addEventListener('studio-open', render)",
]) {
  assertIncludes(component, needle, 'MarkdownStudio.astro');
}
assertIncludes(shell, 'data-studio-launch', 'StudioHeroShell.astro');
assertIncludes(shell, 'studio-open', 'StudioHeroShell.astro');
assertIncludes(shell, 'data-entry-for', 'StudioHeroShell.astro entry carry-over');
assertExcludes(component, 'marked', 'MarkdownStudio.astro parser imports');
assertExcludes(component, 'DOMPurify', 'MarkdownStudio.astro sanitizer imports');
assertExcludes(component, 'markdown-it', 'MarkdownStudio.astro parser imports');
assertExcludes(component, 'localStorage', 'MarkdownStudio.astro persistence');
assertExcludes(component, 'sessionStorage', 'MarkdownStudio.astro persistence');
assertExcludes(component, "addEventListener('keydown'", 'MarkdownStudio.astro shortcuts');
assertExcludes(component, 'type="file"', 'MarkdownStudio.astro file input');
assertExcludes(pkg, '"marked"', 'package.json dependencies');
assertExcludes(pkg, '"markdown-it"', 'package.json dependencies');
assertIncludes(definition, "workflow: 'custom'", 'markdown-preview definition.ts');
assertIncludes(definition, "slug: 'markdown-preview'", 'markdown-preview definition.ts');
assertIncludes(definition, 'Check the Preview pane for heading levels, list spacing and links.', 'markdown-preview definition.ts instructions');
assertIncludes(definition, 'Download HTML for the rendered document or Download Markdown for the source.', 'markdown-preview definition.ts instructions');

const downloadFilenames = [...component.matchAll(/a\.download = '([^']+)'/g)].map((m) => m[1]);
if (downloadFilenames.join(',') !== 'markdown.html,markdown.md') {
  throw new Error(`unexpected download filenames: ${downloadFilenames.join(',')}`);
}
const blobTypes = [...component.matchAll(/type: '([^']+)'/g)].map((m) => m[1]);
if (blobTypes.join(',') !== 'text/html,text/markdown') {
  throw new Error(`unexpected blob types: ${blobTypes.join(',')}`);
}

// --- Verbatim ports from MarkdownStudio.astro lines 41-46, 47-80, 83-85, 89
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener noreferrer" target="_blank">$1</a>');
const toHtml = (md) => {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inList = false;
  let inCode = false;
  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(inCode ? '</code></pre>' : '<pre><code>');
      inCode = !inCode;
      continue;
    }
    if (inCode) { out.push(esc(line)); continue; }
    const h = /^(#{1,6})\s+(.+)$/.exec(line);
    if (h) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    const li = /^\s*[-*+]\s+(.+)$/.exec(line);
    if (li) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inline(li[1])}</li>`);
      continue;
    }
    if (inList) { out.push('</ul>'); inList = false; }
    if (!line.trim()) continue;
    if (line.trim().startsWith('> ')) out.push(`<blockquote>${inline(line.trim().slice(2))}</blockquote>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  if (inList) out.push('</ul>');
  if (inCode) out.push('</code></pre>');
  return out.join('\n');
};
const previewHtmlFor = (text) => toHtml(text) || '<p><em>Nothing to preview yet.</em></p>';
const statusFor = (text) => {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return {
    words,
    characters: text.length,
    status: `${words.toLocaleString()} words · ${text.length.toLocaleString()} characters`,
  };
};
const downloadHtmlFor = (source) =>
  `<!doctype html>\n<meta charset="utf-8">\n<title>Markdown preview</title>\n<body>\n${toHtml(source)}\n</body>`;

// --- Cases ---------------------------------------------------------------
const workedSource = [
  '# Release preview',
  '',
  'Check the **heading levels** first.',
  '',
  '- First item',
  '- Second with `code`',
  '',
  '> Read it back before sending.',
  '',
  '```text',
  'Use <b>literal</b> text',
  '```',
  '',
  'See [the preview guide](https://example.com/guide) and [local notes](/local).',
  'Literal <b>markup</b> stays visible.',
].join('\n');

function makeCase(name, kind, source, note) {
  const { words, characters, status } = statusFor(source);
  return {
    name,
    kind,
    live: true,
    note,
    source,
    expectedPreviewHtml: toHtml(source),
    expectedPreviewShown: previewHtmlFor(source),
    words,
    characters,
    expectedStatus: status,
    downloadMarkdown: { filename: 'markdown.md', blobType: 'text/markdown', content: source },
    downloadHtml: { filename: 'markdown.html', blobType: 'text/html', content: downloadHtmlFor(source) },
  };
}

const cases = [
  makeCase('worked preview-check document', 'worked', workedSource,
    'Heading, strong paragraph, two-item list with inline code, blockquote, fenced block with escaped markup, https link plus literal local link, and an escaped-markup paragraph.'),
  makeCase('empty editor', 'empty', '',
    'toHtml returns an empty string; the preview shows the fallback paragraph; the HTML download leaves the body blank.'),
  makeCase('heading levels shown in the preview', 'headings',
    '# Top\n\n## Middle *section*\n\n### Deep `detail`\n\nBody line',
    'One to six # characters plus a space set the level; inline marks also run inside headings.'),
  makeCase('list grouping and blank-line spacing', 'list-spacing',
    '- alpha\n- beta\n\n- gamma alone\n\nAfter the lists',
    'A blank line closes one <ul>; the next dash line opens a second list, visible as spacing in the preview.'),
  makeCase('links become anchors only for http targets', 'links',
    'Open [the guide](https://example.com/guide) or [the mirror](http://example.com/mirror); [notes](/notes) and https://example.com/bare stay text.',
    'Only bracketed http/https targets become anchors; relative and bare addresses stay literal.'),
  makeCase('fenced code escapes markup and drops the language word', 'code-fence',
    '```js\nconst tag = "<b>hi</b>";\nif (a < b) run();\n```\n\nOutside <i>text</i>.',
    'Fence contents are escaped line by line, no language class is added, and markup after the fence is escaped too.'),
  makeCase('literal html stays visible text', 'escaping',
    'Type <b>bold</b> & "quotes" here.\n\n> A <span>quoted</span> tag',
    'esc() runs before inline markup, so typed tags and the ampersand show as entities in the preview.'),
  makeCase('unsupported syntax stays in paragraphs', 'unsupported',
    '1. first\n2. second\n\n| A | B |\n\n~~gone~~ and _calm_ and __strong__\n\n![alt](https://example.com/x.png)',
    'Ordered lists, table rows, strikethrough and underscore emphasis have no rule; image syntax leaves the leading ! before a link.'),
  makeCase('heading and quote each need their space', 'space-needed',
    '#Tight\n\n>tight\n\n> spaced',
    '#Tight and >tight are paragraphs; only # plus space and > plus space trigger heading and quote rendering.'),
  makeCase('unclosed list and fence close at the end', 'unclosed',
    '- one\n- two\n\n```\nnever closed',
    'The blank line closes the list and the open fence is closed after the last line.'),
  makeCase('inline passes run code before strong', 'inline-order',
    'Use `**code**` here.',
    'Code spans are replaced first, then the strong pass still runs inside the resulting code element.'),
  makeCase('wrapped text lines stay separate paragraphs', 'line-by-line',
    'First wrapped line\nsecond wrapped line\n\n> one\n> two',
    'Each non-blank line is its own paragraph, and each > line is its own blockquote.'),
];

const byName = new Map(cases.map((c) => [c.name, c]));
const expectEq = (actual, expected, label) => {
  if (actual !== expected) {
    throw new Error(`${label} mismatch\n  actual:   ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`);
  }
};
expectEq(byName.get('worked preview-check document').expectedPreviewHtml, [
  '<h1>Release preview</h1>',
  '<p>Check the <strong>heading levels</strong> first.</p>',
  '<ul>',
  '<li>First item</li>',
  '<li>Second with <code>code</code></li>',
  '</ul>',
  '<blockquote>Read it back before sending.</blockquote>',
  '<pre><code>',
  'Use &lt;b&gt;literal&lt;/b&gt; text',
  '</code></pre>',
  '<p>See <a href="https://example.com/guide" rel="noopener noreferrer" target="_blank">the preview guide</a> and [local notes](/local).</p>',
  '<p>Literal &lt;b&gt;markup&lt;/b&gt; stays visible.</p>',
].join('\n'), 'worked preview');
expectEq(byName.get('empty editor').expectedPreviewHtml, '', 'empty toHtml');
expectEq(byName.get('empty editor').expectedPreviewShown, '<p><em>Nothing to preview yet.</em></p>', 'empty fallback');
expectEq(byName.get('empty editor').expectedStatus, '0 words · 0 characters', 'empty status');
expectEq(byName.get('empty editor').downloadHtml.content,
  '<!doctype html>\n<meta charset="utf-8">\n<title>Markdown preview</title>\n<body>\n\n</body>', 'empty html download');
expectEq(byName.get('list grouping and blank-line spacing').expectedPreviewHtml,
  '<ul>\n<li>alpha</li>\n<li>beta</li>\n</ul>\n<ul>\n<li>gamma alone</li>\n</ul>\n<p>After the lists</p>', 'list spacing preview');
expectEq(byName.get('links become anchors only for http targets').expectedPreviewHtml,
  '<p>Open <a href="https://example.com/guide" rel="noopener noreferrer" target="_blank">the guide</a> or <a href="http://example.com/mirror" rel="noopener noreferrer" target="_blank">the mirror</a>; [notes](/notes) and https://example.com/bare stay text.</p>', 'links preview');
expectEq(byName.get('fenced code escapes markup and drops the language word').expectedPreviewHtml,
  '<pre><code>\nconst tag = "&lt;b&gt;hi&lt;/b&gt;";\nif (a &lt; b) run();\n</code></pre>\n<p>Outside &lt;i&gt;text&lt;/i&gt;.</p>', 'fence preview');
expectEq(byName.get('literal html stays visible text').expectedPreviewHtml,
  '<p>Type &lt;b&gt;bold&lt;/b&gt; &amp; "quotes" here.</p>\n<blockquote>A &lt;span&gt;quoted&lt;/span&gt; tag</blockquote>', 'escaping preview');
expectEq(byName.get('heading and quote each need their space').expectedPreviewHtml,
  '<p>#Tight</p>\n<p>&gt;tight</p>\n<blockquote>spaced</blockquote>', 'space-needed preview');
expectEq(byName.get('inline passes run code before strong').expectedPreviewHtml,
  '<p>Use <code><strong>code</strong></code> here.</p>', 'inline order preview');
expectEq(byName.get('wrapped text lines stay separate paragraphs').expectedPreviewHtml,
  '<p>First wrapped line</p>\n<p>second wrapped line</p>\n<blockquote>one</blockquote>\n<blockquote>two</blockquote>', 'line-by-line preview');

const book = {
  tool: 'markdown-preview',
  route: '/text-tools/markdown-preview/',
  title: 'Markdown Preview',
  sourceFiles: {
    definition: 'src/tools/definitions/markdown-preview/definition.ts',
    workspace: 'src/tools/definitions/markdown-preview/workspace.astro',
    component: 'src/components/interactive/MarkdownStudio.astro',
    shell: 'src/components/interactive/StudioHeroShell.astro',
  },
  staticExtraction: {
    studioRoot: '#studio-markdown-preview',
    entryField: 'textarea[data-entry-for="input"]',
    entryLabel: 'Markdown to preview',
    entryPlaceholder: 'Paste your Markdown',
    editorField: 'textarea[data-input]',
    editorLabel: 'Markdown',
    previewElement: 'article[data-preview]',
    previewLabel: 'Preview',
    statusElement: '[data-status]',
    initialStatus: '0 words · 0 characters',
    emptyPreviewFallback: '<p><em>Nothing to preview yet.</em></p>',
    actions: {
      downloadHtml: '[data-action="download-html"]',
      downloadMarkdown: '[data-action="download-md"]',
      clear: '[data-action="clear"]',
    },
    launchButton: '[data-studio-launch] "Open Markdown Preview"',
    parser: {
      kind: 'custom inline converter in MarkdownStudio.astro (no markdown package)',
      usesMarkedPackage: false,
      usesDomPurify: false,
      previewAssignment: 'previewEl.innerHTML = toHtml(text) || fallback',
      escaping: 'esc() replaces & < > before inline markup is built',
      inlineOrder: ['code', 'strong', 'em', 'link'],
      linkPattern: '[text](https?://...) with no spaces or ) in the address',
    },
    wordCount: {
      basis: 'source text',
      wordsExpression: 'text.trim() ? text.trim().split(/\\s+/).length : 0',
      charactersExpression: 'text.length',
      statusFormat: '`${words.toLocaleString()} words · ${text.length.toLocaleString()} characters`',
    },
    downloads: [
      { action: 'download-md', label: 'Download Markdown', filename: 'markdown.md', blobType: 'text/markdown', content: 'editor source verbatim' },
      { action: 'download-html', label: 'Download HTML', filename: 'markdown.html', blobType: 'text/html', content: 'fixed doctype/meta/title/body template around toHtml(source); no html/head element, no stylesheet' },
    ],
    initialContent: '',
    persistence: { localStorage: false, sessionStorage: false },
    keyboardShortcuts: false,
    fileInput: false,
  },
  cases,
};

const outPath = new URL('tests/fixtures/examples/markdown-preview/cases.json', repoRoot);
mkdirSync(dirname(fileURLToPath(outPath)), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(book, null, 2)}\n`);

console.log(`markdown-preview probe: ${cases.length} cases`);
for (const entry of cases) {
  console.log(`- ${entry.name}: ${entry.words} words, ${entry.characters} characters, preview ${entry.expectedPreviewHtml.length} chars`);
}
console.log(`worked status: ${byName.get('worked preview-check document').expectedStatus}`);
console.log(`worked preview:\n${byName.get('worked preview-check document').expectedPreviewHtml}`);
console.log(`worked downloadHtml:\n${byName.get('worked preview-check document').downloadHtml.content}`);
console.log(`wrote ${fileURLToPath(outPath)}`);
