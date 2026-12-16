// Probe for the html-formatter tool.
// formatMarkup() below copies src/tools/suite/dev-extras.ts lines 832-854
// verbatim; the html-formatter branch (lines 754-756) is:
//   return { text: formatMarkup(input), format: 'code', meta: 'Formatted HTML (2-space indent).' };
// with input = String(values.input || '') (line 95). There is no formatter
// library: package.json lists no HTML beautifier package, and formatMarkup
// is a hand-rolled tokenizer:
//   tokens = src.replace(/>\s+</g, '><').match(/<[^>]+>|[^<]+/g) ?? []
//   depth starts at 0; each token is trimmed and empty tokens are skipped.
//   - '</...'            -> depth = max(0, depth-1), line at the new depth
//   - /^<[\w]/           -> line at current depth; depth += 1 unless the tag
//                           name (lowercased) is in the fixed void set
//                           {area,base,br,col,embed,hr,img,input,link,meta,
//                            source,track,wbr} or the token ends in '/>'
//   - '<!--', '<!', '<?' -> line at current depth, depth unchanged
//   - anything else      -> text line at current depth
//   lines joined with '\n'. No DOMParser, no tag-name matching, no validation:
//   a closing tag dedents whatever the depth counter holds (clamped at 0).
// The registry entry (src/tools/suite/registry.ts line 3948) defines one
// field only: a textarea with id 'input' (rows 7), labelled 'Input text'.
// There is no indent-size select, wrap setting or inline/block choice.
//
// Every expected string below was derived by tracing that tokenizer by hand
// and is then checked against the ported function; a mismatch fails the probe.
// All cases are replayable through the textarea (live: true): the branch
// never throws, so invalid HTML is reformatted best-effort and empty input
// yields empty code text under the same meta line.

import { writeFileSync } from 'node:fs';

function formatMarkup(src) {
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const tokens = src.replace(/>\s+</g, '><').match(/<[^>]+>|[^<]+/g) ?? [];
  const out = [];
  let depth = 0;
  for (const tok of tokens) {
    const t = tok.trim();
    if (!t) continue;
    if (t.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      out.push('  '.repeat(depth) + t);
    } else if (/^<[\w]/.test(t)) {
      const tag = /^<\s*([\w-]+)/.exec(t)?.[1].toLowerCase() ?? '';
      out.push('  '.repeat(depth) + t);
      if (!voidTags.has(tag) && !/\/\s*>$/.test(t)) depth += 1;
    } else if (t.startsWith('<!--') || t.startsWith('<!') || t.startsWith('<?')) {
      out.push('  '.repeat(depth) + t);
    } else {
      out.push('  '.repeat(depth) + t);
    }
  }
  return out.join('\n');
}

function formatHtml(input) {
  return { text: formatMarkup(input), format: 'code', meta: 'Formatted HTML (2-space indent).' };
}

const META = 'Formatted HTML (2-space indent).';

// name, input, expected output, live (replayable through the real controls?)
const rows = [
  // Minified nested blocks: every tag and every text run gets its own line,
  // indented two spaces per nesting depth; closing tags dedent first.
  ['minified nested blocks',
    '<div><p>Hello</p><p>World</p></div>',
    '<div>\n  <p>\n    Hello\n  </p>\n  <p>\n    World\n  </p>\n</div>',
    true],
  // Article fragment with a heading: the heading text sits one level deeper
  // than the <h2> line itself.
  ['article with heading',
    '<article><h2>Heading</h2><p>First paragraph.</p></article>',
    '<article>\n  <h2>\n    Heading\n  </h2>\n  <p>\n    First paragraph.\n  </p>\n</article>',
    true],
  // Full page: the doctype stays at depth 0 without deepening anything, and
  // the void <meta> sits at head depth without pushing </head> deeper.
  ['full page with doctype',
    '<!DOCTYPE html><html lang="en"><head><title>Page</title><meta charset="utf-8"></head><body><h1>Title</h1></body></html>',
    '<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <title>\n      Page\n    </title>\n    <meta charset="utf-8">\n  </head>\n  <body>\n    <h1>\n      Title\n    </h1>\n  </body>\n</html>',
    true],
  // Inline elements are NOT kept inline: <strong> and <a> open and close on
  // their own lines and each surrounding text fragment is trimmed onto its
  // own line ('Hello', 'and', '!').
  ['inline elements split onto own lines',
    '<p>Hello <strong>world</strong> and <a href="/x">link</a>!</p>',
    '<p>\n  Hello\n  <strong>\n    world\n  </strong>\n  and\n  <a href="/x">\n    link\n  </a>\n  !\n</p>',
    true],
  // Attributes pass through exactly as typed (order, quoting, spacing); the
  // void <img> does not deepen the following </div>.
  ['attributes preserved and void img',
    '<div class="card" id="main" data-count="42"><img src="chart.png" alt="Revenue chart"></div>',
    '<div class="card" id="main" data-count="42">\n  <img src="chart.png" alt="Revenue chart">\n</div>',
    true],
  // Void <br>/<hr> and a tag ending in '/>' do not deepen following lines; a
  // hyphenated custom element name still counts as an opening tag.
  ['voids self-closing and custom element',
    '<p>Line<br>break</p><hr><div class="x" /><custom-card>Hi</custom-card>',
    '<p>\n  Line\n  <br>\n  break\n</p>\n<hr>\n<div class="x" />\n<custom-card>\n  Hi\n</custom-card>',
    true],
  // Uppercase void tags are recognised (the name is lowercased for the void
  // check only) while the typed case of every tag is preserved verbatim.
  ['uppercase tags and void',
    '<DIV><P>Hi</P></DIV>',
    '<DIV>\n  <P>\n    Hi\n  </P>\n</DIV>',
    true],
  ['uppercase void img',
    '<p>Text<BR>more</p><IMG src="x.png">',
    '<p>\n  Text\n  <BR>\n  more\n</p>\n<IMG src="x.png">',
    true],
  // Comments sit at the current depth and do not deepen following lines.
  ['comment at depth',
    '<div><!-- header note --><p>Text</p></div>',
    '<div>\n  <!-- header note -->\n  <p>\n    Text\n  </p>\n</div>',
    true],
  // A processing instruction takes the same no-deepen branch as '<!'.
  ['processing instruction',
    '<?xml version="1.0"?><root><item>One</item></root>',
    '<?xml version="1.0"?>\n<root>\n  <item>\n    One\n  </item>\n</root>',
    true],
  // Already-formatted input is normalised to depth-based 2-space indents:
  // the original 4/8-space indents and the blank line are dropped.
  ['already formatted input',
    '<div>\n    <p>\n        Hello\n    </p>\n\n    <p>World</p>\n</div>\n',
    '<div>\n  <p>\n    Hello\n  </p>\n  <p>\n    World\n  </p>\n</div>',
    true],
  // Nested list: each <li> text sits two levels deeper than the <ul>.
  ['nested list',
    '<ul><li>One</li><li>Two</li></ul>',
    '<ul>\n  <li>\n    One\n  </li>\n  <li>\n    Two\n  </li>\n</ul>',
    true],
  // A simple script body is one text token: trimmed at both ends and placed
  // on its own line one level deeper than <script>.
  ['script simple body',
    '<script>const total = prices.reduce((a, b) => a + b, 0);</script>',
    '<script>\n  const total = prices.reduce((a, b) => a + b, 0);\n</script>',
    true],
  // A multi-line script body keeps its internal line breaks and indents
  // verbatim; only the first line receives the formatter's indent prefix.
  ['script multiline body',
    '<script>\n  const x = 1;\n  console.log(x);\n</script>',
    '<script>\n  const x = 1;\n  console.log(x);\n</script>',
    true],
  // A '<' comparison inside a script starts a new token that swallows the
  // rest of the line including </script>: the closing tag is lost.
  ['script containing less-than comparison',
    '<script>if (a < b) { go(); }</script>',
    '<script>\n  if (a\n  < b) { go(); }</script>',
    true],
  // A tag-like string inside a script is tokenised as real markup.
  ['script string containing a tag',
    '<script>const s = "<p>hi</p>";</script>',
    '<script>\n  const s = "\n  <p>\n    hi\n  </p>\n  ";\n</script>',
    true],
  // Style bodies take the same text-token path as script bodies.
  ['style simple body',
    '<style>.card { color: red; }</style>',
    '<style>\n  .card { color: red; }\n</style>',
    true],
  ['style multiline body',
    '<style>\n.card {\n  color: red;\n}\n</style>',
    '<style>\n  .card {\n  color: red;\n}\n</style>',
    true],
  // <pre> and <textarea> bodies are text tokens too: ends trimmed, internal
  // lines kept exactly, no depth-aware re-indentation of inner lines.
  ['pre body internal lines kept',
    '<pre>line one\n  indented</pre>',
    '<pre>\n  line one\n  indented\n</pre>',
    true],
  ['textarea body internal lines kept',
    '<textarea>\n  some text\n</textarea>',
    '<textarea>\n  some text\n</textarea>',
    true],
  // A line break inside an ordinary text run survives untouched (only the
  // two ends of the run are trimmed); the second line gets no indent prefix.
  ['text run internal newline kept',
    '<p>first line\nsecond line</p>',
    '<p>\n  first line\nsecond line\n</p>',
    true],
  // A '>' inside a quoted attribute value ends the tag token early: the
  // remainder of the attribute becomes a text line at the deeper depth.
  ['attribute value containing greater-than',
    '<div title="a > b"><p>Text</p></div>',
    '<div title="a >\n  b">\n  <p>\n    Text\n  </p>\n</div>',
    true],
  // The same split happens for a '>' inside a comment.
  ['comment containing greater-than',
    '<!-- a > b --><p>Text</p>',
    '<!-- a >\nb -->\n<p>\n  Text\n</p>',
    true],
  // Invalid HTML is never refused and never repaired: an unclosed element
  // stays unclosed and following text is indented as if still nested.
  ['invalid unclosed element',
    '<div><p>Unclosed text',
    '<div>\n  <p>\n    Unclosed text',
    true],
  // An extra closing tag is kept on its own line; the depth counter clamps
  // at 0 so the following sibling is not pushed negative.
  ['invalid extra closing tag',
    '<p>Text</p></div><p>After</p>',
    '<p>\n  Text\n</p>\n</div>\n<p>\n  After\n</p>',
    true],
  // Mismatched closing tags are not matched by name: each '</...' simply
  // dedents by one level, so the indents drift without any error.
  ['invalid mismatched closing tags',
    '<div><span>Text</div></span>',
    '<div>\n  <span>\n    Text\n  </div>\n</span>',
    true],
  // Plain text with no markup passes through trimmed and unchanged.
  ['invalid plain text',
    'just some text',
    'just some text',
    true],
  // Empty and whitespace-only input format to empty code text; the branch
  // does not throw and still returns the same meta line.
  ['whitespace-only input',
    '  \n \n ',
    '',
    true],
  ['empty input',
    '',
    '',
    true],
];

const failures = [];
const cases = [];

for (const [name, input, expected, live] of rows) {
  let actual = null;
  let error = null;
  let meta = null;
  let format = null;
  try {
    const result = formatHtml(input);
    actual = result.text;
    meta = result.meta;
    format = result.format;
  } catch (err) {
    error = err.message;
  }
  if (error !== null || actual !== expected) {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(error ?? actual)}`);
  }
  if (meta !== META) failures.push(`${name}: expected meta ${JSON.stringify(META)}, got ${JSON.stringify(meta)}`);
  if (format !== 'code') failures.push(`${name}: expected format 'code', got ${JSON.stringify(format)}`);
  cases.push({ name, input, expected, error: null, format: 'code', meta: META, live });
  console.log(`${name}\n  input:    ${JSON.stringify(input)}\n  output:   ${JSON.stringify(actual ?? `ERROR: ${error}`)}`);
}

// Structural invariants read from formatMarkup: depth indent is exactly two
// spaces per level, the output has no trailing newline, well-formed input
// re-formats to itself (idempotent), nothing is invented for unclosed tags,
// and empty input never throws.
const sample = formatHtml('<div><p>Hello</p></div>').text;
if (sample !== '<div>\n  <p>\n    Hello\n  </p>\n</div>') {
  failures.push(`unexpected sample ${JSON.stringify(sample)}`);
}
if (sample.endsWith('\n')) failures.push('output must not end with a newline');
for (const [name, input, expected] of rows) {
  if (expected && formatHtml(expected).text !== expected) {
    failures.push(`${name}: formatted output must be a fixed point, reformat gave ${JSON.stringify(formatHtml(expected).text)}`);
  }
  void input;
}
if (formatHtml('').text !== '' || formatHtml('   ').text !== '') {
  failures.push('empty and whitespace-only input must format to empty text');
}
if (formatHtml('<div><p>Unclosed').text.includes('</p>') || formatHtml('<div><p>Unclosed').text.includes('</div>')) {
  failures.push('unclosed input must not gain invented closing tags');
}

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-extras.ts lines 754-756 and 832-854.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/html-formatter/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
