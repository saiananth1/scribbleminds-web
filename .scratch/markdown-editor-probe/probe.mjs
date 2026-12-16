// Probe for the Markdown Editor studio.
//
// The real tool is NOT backed by a markdown package: package.json has no
// marked/markdown-it/DOMPurify dependency, and
// src/components/interactive/MarkdownStudio.astro (mounted by
// src/tools/definitions/markdown-editor/workspace.astro) renders with a
// small hand-written converter defined inline (lines 41-80 there). The
// esc/inline/toHtml functions below are ported verbatim from that script,
// as is the word-count line (lines 84-85) and the two download builders
// (lines 88-97). This probe statically checks the component source for the
// selectors, download filenames, blob types and the HTML document template,
// then runs the ported converter over fixed sample Markdown to record the
// expected preview HTML, status text and download contents in
// tests/fixtures/examples/markdown-editor/cases.json.
//
// Workspace catalogue (MarkdownStudio.astro unless noted):
//   root        #studio-markdown-editor   (id={`studio-${slug}`}, line 13)
//   entry       textarea[data-entry-for="input"] labelled "Markdown to
//               preview", rows=6, placeholder "Paste your Markdown"
//               (line 12, landing/hero stage in StudioHeroShell.astro;
//               StudioHeroShell lines 127-144 copy a non-empty entry value
//               into the workspace field and dispatch 'input', then fire
//               'studio-open' on .studio)
//   editor      textarea[data-input], rows=16, spellcheck=false, empty,
//               no placeholder (lines 18-20, label "Markdown")
//   preview     article[data-preview].studio-preview, label span "Preview"
//               (lines 21-24); render() assigns
//               previewEl.innerHTML = toHtml(text) ||
//               '<p><em>Nothing to preview yet.</em></p>' (line 83)
//   status      [data-status].studio-status, initial text
//               "0 words · 0 characters" (line 15)
//   buttons     [data-action="download-html"] "Download HTML" (primary),
//               [data-action="download-md"] "Download Markdown" (secondary),
//               [data-action="clear"] "Clear" (lines 27-29)
//   launch      [data-studio-launch] in StudioHeroShell.astro, label
//               "Open Markdown Editor".
// There is no file input, no localStorage/sessionStorage, no keyboard
// shortcut handler and no markdown/DOMPurify import in the component.
//
// Parser scope, exactly as coded (toHtml, lines 47-80):
//   - CRLF normalized to LF, then line by line; output blocks joined '\n'.
//   - esc replaces & < > with entities before any inline markup is built,
//     so literal HTML typed in the source is shown as text in the preview.
//   - inline (lines 42-46), in order: `code` -> <code>, **strong** ->
//     <strong>, *em* -> <em>, [text](https?://...) ->
//     <a href="..." rel="noopener noreferrer" target="_blank">text</a>.
//     The link pattern excludes spaces and ')' from the address and only
//     accepts http:// or https:// targets.
//   - block rules: ^#{1,6}\s+ -> <hN>; ^\s*[-*+]\s+ -> grouped <ul><li>;
//     trimmed line starting '> ' -> one <blockquote> per line; a trimmed
//     line starting with ``` toggles <pre><code> (language word ignored,
//     contents escaped, unclosed fence closed at end of input); every other
//     non-blank line -> its own <p>; blank lines emit nothing.
// Word count (lines 84-85): words = text.trim() ? text.trim().split(/\s+/)
// .length : 0, counted on the SOURCE text, so '#' heading markers, '-'
// list markers and '**' attached to a word all count inside their
// whitespace-separated token. Characters = text.length (untrimmed length)
// via toLocaleString(). Status format:
//   `${words.toLocaleString()} words · ${text.length.toLocaleString()} characters`
// Downloads:
//   - Download Markdown: Blob([source], { type: 'text/markdown' }),
//     filename 'markdown.md', content is the editor value verbatim.
//   - Download HTML: Blob([doc], { type: 'text/html' }), filename
//     'markdown.html', doc =
//     `<!doctype html>\n<meta charset="utf-8">\n<title>Markdown preview</title>\n<body>\n${toHtml(source)}\n</body>`
//     No <html>/<head> element, no stylesheet, fixed title, and the preview
//     fallback paragraph is NOT used (empty source -> empty body content).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = new URL('../../', `file://${here}/`);
const readRepo = (rel) => readFileSync(new URL(rel, repoRoot), 'utf8');

const component = readRepo('src/components/interactive/MarkdownStudio.astro');
const shell = readRepo('src/components/interactive/StudioHeroShell.astro');
const pkg = readRepo('package.json');
const definition = readRepo('src/tools/definitions/markdown-editor/definition.ts');

function assertIncludes(haystack, needle, label) {
  if (!haystack.includes(needle)) throw new Error(`static extraction failed for ${label}: missing ${JSON.stringify(needle)}`);
}
function assertExcludes(haystack, needle, label) {
  if (haystack.includes(needle)) throw new Error(`static extraction failed for ${label}: unexpected ${JSON.stringify(needle)}`);
}

// --- Static extraction ---------------------------------------------------
for (const needle of [
  'data-entry-for="input"',
  'placeholder="Paste your Markdown"',
  'data-input',
  'data-preview',
  'data-status',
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
]) {
  assertIncludes(component, needle, 'MarkdownStudio.astro');
}
assertIncludes(shell, 'data-studio-launch', 'StudioHeroShell.astro');
assertIncludes(shell, 'studio-open', 'StudioHeroShell.astro');
assertExcludes(component, 'marked', 'MarkdownStudio.astro parser imports');
assertExcludes(component, 'DOMPurify', 'MarkdownStudio.astro sanitizer imports');
assertExcludes(component, 'localStorage', 'MarkdownStudio.astro persistence');
assertExcludes(component, 'sessionStorage', 'MarkdownStudio.astro persistence');
assertExcludes(component, "addEventListener('keydown'", 'MarkdownStudio.astro shortcuts');
assertExcludes(pkg, '"marked"', 'package.json dependencies');
assertIncludes(definition, "workflow: 'custom'", 'definition.ts');
assertIncludes(definition, 'Download Markdown', 'definition.ts instructions');

const downloadFilenames = [...component.matchAll(/a\.download = '([^']+)'/g)].map((m) => m[1]);
if (downloadFilenames.join(',') !== 'markdown.html,markdown.md') {
  throw new Error(`unexpected download filenames: ${downloadFilenames.join(',')}`);
}
const blobTypes = [...component.matchAll(/type: '([^']+)'/g)].map((m) => m[1]);
if (blobTypes.join(',') !== 'text/html,text/markdown') {
  throw new Error(`unexpected blob types: ${blobTypes.join(',')}`);
}

// --- Verbatim ports from MarkdownStudio.astro lines 41-80, 83-85, 88-89 --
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
  '# Weekly notes',
  '',
  'Draft the **release** notes.',
  '',
  '- Write the heading',
  '- Check the `preview`',
  '',
  '> Read it back before sending.',
  '',
  'See [the guide](https://example.com/guide).',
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
  makeCase('worked mini-document', 'worked', workedSource,
    'Heading, paragraph with strong, two-item list with inline code, blockquote, http link paragraph.'),
  makeCase('empty editor', 'empty', '',
    'toHtml returns empty string; preview shows the fallback paragraph; downloads carry empty content.'),
  makeCase('headings and inline emphasis', 'headings',
    '# Title\n\n## Section *two*\n\nA **bold** word and `code`.',
    'Heading hashes count as words in the source-based status (10 words for this case).'),
  makeCase('markdown symbols counted as words', 'word-count',
    '**bold** and *italic*\n\n- first\n- second',
    'Tokens are whitespace-separated source tokens: **bold**, and, *italic*, -, first, -, second = 7 words.'),
  makeCase('fenced code escapes markup and ignores language', 'code-fence',
    '```js\nconst label = "<b>hi</b>";\n```\n\nUse <b>literal</b> tags.',
    'The js word after the fence adds no class; < and > are escaped in code and in the paragraph.'),
  makeCase('links accept http and https only', 'links',
    'See [the guide](https://example.com/guide), [local](/local), [mail](mailto:ada@example.com) and https://example.com/plain.',
    'Relative, mailto and bare URLs stay literal text; only [text](http(s)://...) becomes an anchor.'),
  makeCase('ordered lists tables strikethrough and images stay paragraphs', 'unsupported',
    '1. first\n2. second\n\n| A | B |\n| --- | --- |\n\n~~gone~~ and ![alt](https://example.com/x.png)',
    'No ordered-list, table or strikethrough rule exists; the image syntax leaves ! before a link.'),
  makeCase('blockquote needs space and stays per line', 'blockquote',
    '> one\n> two\n\n>tight',
    'Each > line is its own blockquote; >tight without the space is a paragraph.'),
  makeCase('unclosed list and fence are closed at end', 'unclosed',
    '- one\n- two\n\n```\nnever closed',
    'The blank line closes the list; the open fence is closed after the last line.'),
  makeCase('inline replacements run code then strong', 'inline-order',
    'Use `**code**` here.',
    'Code spans are replaced first, then strong runs over the whole line, including inside the code element.'),
  makeCase('heading needs space and underscores stay literal', 'heading-space',
    '#Title\n\nUse _italic_ and __bold__.',
    '#Title without a space is a paragraph; underscore emphasis is never converted.'),
  makeCase('CRLF lines are normalized', 'crlf',
    '# Title\r\n\r\nNext line',
    'toHtml replaces CRLF with LF before splitting.'),
];

// --- Self-checks against independently derived expectations --------------
const byName = new Map(cases.map((c) => [c.name, c]));
const expectEq = (actual, expected, label) => {
  if (actual !== expected) {
    throw new Error(`${label} mismatch\n  actual:   ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`);
  }
};
expectEq(byName.get('worked mini-document').expectedPreviewHtml, [
  '<h1>Weekly notes</h1>',
  '<p>Draft the <strong>release</strong> notes.</p>',
  '<ul>',
  '<li>Write the heading</li>',
  '<li>Check the <code>preview</code></li>',
  '</ul>',
  '<blockquote>Read it back before sending.</blockquote>',
  '<p>See <a href="https://example.com/guide" rel="noopener noreferrer" target="_blank">the guide</a>.</p>',
].join('\n'), 'worked preview');
expectEq(byName.get('empty editor').expectedPreviewHtml, '', 'empty toHtml');
expectEq(byName.get('empty editor').expectedPreviewShown, '<p><em>Nothing to preview yet.</em></p>', 'empty fallback');
expectEq(byName.get('empty editor').expectedStatus, '0 words · 0 characters', 'empty status');
expectEq(byName.get('empty editor').downloadHtml.content,
  '<!doctype html>\n<meta charset="utf-8">\n<title>Markdown preview</title>\n<body>\n\n</body>', 'empty html download');
expectEq(byName.get('headings and inline emphasis').words, 10, 'heading word count');
expectEq(byName.get('markdown symbols counted as words').words, 7, 'symbol word count');
expectEq(byName.get('fenced code escapes markup and ignores language').expectedPreviewHtml,
  '<pre><code>\nconst label = "&lt;b&gt;hi&lt;/b&gt;";\n</code></pre>\n<p>Use &lt;b&gt;literal&lt;/b&gt; tags.</p>', 'fence preview');
expectEq(byName.get('links accept http and https only').expectedPreviewHtml,
  '<p>See <a href="https://example.com/guide" rel="noopener noreferrer" target="_blank">the guide</a>, [local](/local), [mail](mailto:ada@example.com) and https://example.com/plain.</p>', 'links preview');
expectEq(byName.get('blockquote needs space and stays per line').expectedPreviewHtml,
  '<blockquote>one</blockquote>\n<blockquote>two</blockquote>\n<p>&gt;tight</p>', 'blockquote preview');
expectEq(byName.get('inline replacements run code then strong').expectedPreviewHtml,
  '<p>Use <code><strong>code</strong></code> here.</p>', 'inline order preview');
expectEq(byName.get('CRLF lines are normalized').expectedPreviewHtml,
  '<h1>Title</h1>\n<p>Next line</p>', 'crlf preview');

const book = {
  tool: 'markdown-editor',
  route: '/text-tools/markdown-editor/',
  title: 'Markdown Editor',
  sourceFiles: {
    definition: 'src/tools/definitions/markdown-editor/definition.ts',
    workspace: 'src/tools/definitions/markdown-editor/workspace.astro',
    component: 'src/components/interactive/MarkdownStudio.astro',
    shell: 'src/components/interactive/StudioHeroShell.astro',
  },
  staticExtraction: {
    studioRoot: '#studio-markdown-editor',
    entryField: 'textarea[data-entry-for="input"]',
    entryLabel: 'Markdown to preview',
    entryPlaceholder: 'Paste your Markdown',
    editorField: 'textarea[data-input]',
    editorLabel: 'Markdown',
    previewElement: 'article[data-preview]',
    statusElement: '[data-status]',
    initialStatus: '0 words · 0 characters',
    emptyPreviewFallback: '<p><em>Nothing to preview yet.</em></p>',
    actions: {
      downloadHtml: '[data-action="download-html"]',
      downloadMarkdown: '[data-action="download-md"]',
      clear: '[data-action="clear"]',
    },
    launchButton: '[data-studio-launch]',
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

const outPath = new URL('tests/fixtures/examples/markdown-editor/cases.json', repoRoot);
mkdirSync(dirname(fileURLToPath(outPath)), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(book, null, 2)}\n`);

console.log(`markdown-editor probe: ${cases.length} cases`);
for (const entry of cases) {
  console.log(`- ${entry.name}: ${entry.words} words, ${entry.characters} characters, preview ${entry.expectedPreviewHtml.length} chars`);
}
console.log(`worked status: ${byName.get('worked mini-document').expectedStatus}`);
console.log(`worked downloadHtml:\n${byName.get('worked mini-document').downloadHtml.content}`);
console.log(`wrote ${fileURLToPath(outPath)}`);
