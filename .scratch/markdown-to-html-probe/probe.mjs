// Probe for the markdown-to-html text-suite tool.
// Ports escapeHtml + markdownToHtml VERBATIM from
// src/tools/suite/text-suite.ts lines 12-63, plus the slug branch wrapper
// (lines 238-246: meta, format 'code', converted.html download).
// Asserts exact HTML strings and writes
// tests/fixtures/examples/markdown-to-html/cases.json for the landing spec.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// ---- verbatim port: text-suite.ts:12-14 ----
function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ---- verbatim port: text-suite.ts:16-63 ----
function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inList = false;
  let inCode = false;

  const inline = (s) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inList) { html.push('</ul>'); inList = false; }
      html.push(inCode ? '</code></pre>' : '<pre><code>');
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      html.push(escapeHtml(line));
      continue;
    }
    const h = /^(#{1,6})\s+(.+)$/.exec(line);
    if (h) {
      if (inList) { html.push('</ul>'); inList = false; }
      html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    const li = /^\s*[-*+]\s+(.+)$/.exec(line);
    if (li) {
      if (!inList) { html.push('<ul>'); inList = true; }
      html.push(`  <li>${inline(li[1])}</li>`);
      continue;
    }
    if (inList) { html.push('</ul>'); inList = false; }
    if (!line.trim()) continue;
    if (line.trim().startsWith('> ')) {
      html.push(`<blockquote>${inline(line.trim().slice(2))}</blockquote>`);
    } else {
      html.push(`<p>${inline(line)}</p>`);
    }
  }
  if (inList) html.push('</ul>');
  if (inCode) html.push('</code></pre>');
  return html.join('\n');
}

// ---- verbatim port: text-suite.ts:238-246 (minus Blob, recorded as shape) ----
function convert(input) {
  const html = markdownToHtml(input);
  return {
    text: html,
    meta: `Converted Markdown (${html.length} chars of HTML).`,
    format: 'code',
    download: { filename: 'converted.html', blobType: 'text/html', content: html },
  };
}

const workedInput = [
  '# Weekly notes',
  '',
  'Draft the **release** notes with `preview` code.',
  '',
  '- Write the heading',
  '- Check the [guide](https://example.com/guide)',
  '',
  '> Read it back before sending.',
  '',
  '```js',
  'const status = "<ready>";',
  '```',
].join('\n');

const cases = [
  {
    name: 'worked',
    live: true,
    input: workedInput,
    text: [
      '<h1>Weekly notes</h1>',
      '<p>Draft the <strong>release</strong> notes with <code>preview</code> code.</p>',
      '<ul>',
      '  <li>Write the heading</li>',
      '  <li>Check the <a href="https://example.com/guide">guide</a></li>',
      '</ul>',
      '<blockquote>Read it back before sending.</blockquote>',
      '<pre><code>',
      'const status = "&lt;ready&gt;";',
      '</code></pre>',
    ].join('\n'),
  },
  {
    name: 'empty',
    live: true,
    input: '',
    text: '',
  },
  {
    name: 'headings',
    live: true,
    input: '# One\n\n## Two *em*\n\n###### Six\n\n####### Seven\n\n#NoSpace',
    text: '<h1>One</h1>\n<h2>Two <em>em</em></h2>\n<h6>Six</h6>\n<p>####### Seven</p>\n<p>#NoSpace</p>',
  },
  {
    name: 'paragraphGrouping',
    live: true,
    input: 'First line\nsecond line\n\nNew paragraph',
    text: '<p>First line</p>\n<p>second line</p>\n<p>New paragraph</p>',
  },
  {
    name: 'listsUlOlNested',
    live: true,
    input: '- one\n- two\n  - nested\n\n1. first\n2. second',
    text: '<ul>\n  <li>one</li>\n  <li>two</li>\n  <li>nested</li>\n</ul>\n<p>1. first</p>\n<p>2. second</p>',
  },
  {
    name: 'blockquotePerLine',
    live: true,
    input: '> one\n> two\n\n>tight',
    text: '<blockquote>one</blockquote>\n<blockquote>two</blockquote>\n<p>&gt;tight</p>',
  },
  {
    name: 'fenceWithLanguageRawHtmlEscaped',
    live: true,
    input: '```js\nconst label = "<b>hi</b>";\n```',
    text: '<pre><code>\nconst label = "&lt;b&gt;hi&lt;/b&gt;";\n</code></pre>',
  },
  {
    name: 'inlineCodeStrongEmLinkImage',
    live: true,
    input: 'Use `code` and **bold** and *italic* and [site](https://example.com) and ![alt](https://example.com/x.png).',
    text: '<p>Use <code>code</code> and <strong>bold</strong> and <em>italic</em> and <a href="https://example.com">site</a> and !<a href="https://example.com/x.png">alt</a>.</p>',
  },
  {
    name: 'rawHtmlTagEscapedFirst',
    live: true,
    input: 'Use <b>literal</b> tags & symbols.',
    text: '<p>Use &lt;b&gt;literal&lt;/b&gt; tags &amp; symbols.</p>',
  },
  {
    name: 'hrTableStrikethroughLiteral',
    live: true,
    input: 'Before\n\n---\n\n| A | B |\n| --- | --- |\n\n~~gone~~',
    text: '<p>Before</p>\n<p>---</p>\n<p>| A | B |</p>\n<p>| --- | --- |</p>\n<p>~~gone~~</p>',
  },
  {
    name: 'crlfNormalized',
    live: true,
    input: '# Title\r\n\r\nNext line',
    text: '<h1>Title</h1>\n<p>Next line</p>',
  },
  {
    name: 'inlineOrderCodeThenStrong',
    live: true,
    input: 'Use `**code**` here.',
    text: '<p>Use <code><strong>code</strong></code> here.</p>',
  },
  {
    name: 'unclosedListAndFence',
    live: true,
    input: '- one\n- two\n\n```\nnever closed',
    text: '<ul>\n  <li>one</li>\n  <li>two</li>\n</ul>\n<pre><code>\nnever closed\n</code></pre>',
  },
  {
    name: 'linkScopeHttpHttpsOnly',
    live: true,
    input: 'See [local](/local), [mail](mailto:ada@example.com) and https://example.com/plain.',
    text: '<p>See [local](/local), [mail](mailto:ada@example.com) and https://example.com/plain.</p>',
  },
  {
    name: 'underscoreEmphasisLiteral',
    live: true,
    input: 'Use _italic_ and __bold__.',
    text: '<p>Use _italic_ and __bold__.</p>',
  },
];

const out = [];
for (const c of cases) {
  const r = convert(c.input);
  assert.equal(r.text, c.text, `${c.name}: html`);
  assert.equal(r.meta, `Converted Markdown (${c.text.length} chars of HTML).`, `${c.name}: meta`);
  assert.equal(r.download.filename, 'converted.html', `${c.name}: filename`);
  assert.equal(r.download.blobType, 'text/html', `${c.name}: blobType`);
  assert.equal(r.download.content, c.text, `${c.name}: download content`);
  assert.equal(r.format, 'code', `${c.name}: format`);
  out.push({ name: c.name, live: c.live, input: c.input, text: c.text, meta: r.meta, download: r.download });
  console.log(`ok ${c.name}: ${c.text.length} chars`);
}

// Divergence guards vs the markdown-editor studio converter
// (src/components/interactive/MarkdownStudio.astro:41-80):
// 1) text-suite list items carry two leading spaces; the studio's do not.
assert.ok(out[0].text.includes('\n  <li>Write the heading</li>'), 'two-space list indent');
// 2) text-suite anchors are plain href only; the studio adds rel/target.
assert.ok(out[0].text.includes('<a href="https://example.com/guide">guide</a>'), 'plain anchor');
assert.ok(!out[0].text.includes('target='), 'no target attribute');
// 3) fragment only: no doctype/html/head wrapper in text or download.
assert.ok(!out[0].text.startsWith('<!doctype'), 'fragment only');

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'markdown-to-html', 'cases.json');
mkdirSync(dirname(fixturePath), { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
console.log(`wrote ${fixturePath} (${out.length} cases)`);
console.log('--- worked html ---');
console.log(out[0].text);
