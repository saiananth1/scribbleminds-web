// Exact copy of htmlToMarkdown from src/tools/suite/text-suite.ts lines 65-84.
// No library, no DOM parser: hand-rolled chained regex replacements on the raw
// string. Node therefore needs no jsdom/linkedom; copied function is identical
// code path (browser also sees the same string; textarea value is LF-normalised
// by the browser before the processor sees it, see notes in results).
function htmlToMarkdown(html) {
  return html
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, inner) => `${'#'.repeat(Number(n))} ${inner.trim()}\n\n`)
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const cases = {
  basic: '<h1>Scribbleminds</h1><p>Runs <strong>locally</strong> in your browser.</p><ul><li>Zero uploads</li><li>Fast</li></ul>',
  headingsAll: '<h1>One</h1><h2>Two</h2><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>',
  headingAttrsTrimInline: '<h2 class="t">  A <em>styled</em> heading  </h2><p>Body</p>',
  headingWithLink: '<h2><a href="https://example.org/a">Linked heading</a></h2>',
  emphasis: '<p><strong>bold</strong> <b>also bold</b> <em>italic</em> <i>also italic</i> <strong><em>nested</em></strong></p>',
  links: '<p><a href="https://example.org/report">Report</a> <a href=\'/about\'>About</a> <a href="https://example.org" title="Ignored title">Titled</a> <a name="anchor">No href</a> <a href="https://example.org/?a=1&amp;b=2">Query</a></p>',
  linkStrongInside: '<p><a href="https://example.org"><strong>Bold link</strong></a></p>',
  listsNested: '<ul><li>Outer one<ul><li>Inner one</li><li>Inner two</li></ul></li><li>Outer two</li></ul>',
  listsOrdered: '<ol start="3"><li>Third</li><li>Fourth</li></ol>',
  listItemParagraph: '<ul><li><p>Para item</p></li><li>Plain item</li></ul>',
  codeInline: '<p>Run <code>npm run build</code> now.</p>',
  codeBlock: '<pre><code>const x = 1;\nconsole.log(x);</code></pre>',
  codeBlockLang: '<pre><code class="language-js">let y = 2;</code></pre>',
  paragraphsBr: '<p>First line<br>second line<br/>third</p><p>Next para</p>',
  tableCompact: '<table><thead><tr><th>Name</th><th>Score</th></tr></thead><tbody><tr><td>Ada</td><td>9</td></tr><tr><td>Bo</td><td>7</td></tr></tbody></table>',
  tableSpaced: '<table>\n<tr><th>Name</th> <th>Score</th></tr>\n<tr><td>Ada</td> <td>9</td></tr>\n</table>',
  imagesIframe: '<p>Before</p><img src="cat.jpg" alt="A cat"><p>After</p><iframe src="https://example.org/embed">Fallback text</iframe>',
  scriptStyleComment: '<p>Keep me</p><script>console.log("script text");</script><style>p { color: red; }</style><!-- a comment --><p>And me</p>',
  blockquoteHrDel: '<blockquote><p>Quoted</p></blockquote><hr><p><del>removed words</del> <u>underlined</u> <span>spanned</span></p>',
  entities: '<p>Fish &amp; chips &lt;tag&gt; &quot;quoted&quot; it&#39;s &apos;single&apos; a&nbsp;b &copy; &amp;lt;</p>',
  empty: '',
  whitespaceOnly: '  \n  ',
  plainText: 'Just text, no tags.',
  unclosed: '<h2>Open heading<p>Open para <strong>bold',
  divWrapper: '<div><p>Inside div</p><section>Section text</section></div>',
  headingSpacesInner: '<h3>  Spaced  heading  </h3>',
  collapseBlank: '<p>One</p>\n\n\n\n<p>Two</p>',
  uppercaseTags: '<H1>Upper</H1><P><STRONG>Bold</STRONG></P>',
  codeWithBacktick: '<p><code>use `tick` here</code></p>',
  codeEntities: '<pre><code>if (a &lt; b) { go(); }</code></pre>',
  listWithLinkCode: '<ul><li><a href="https://example.org">Site</a> and <code>code</code></li></ul>',
  quarterly: '<h2>Quarterly Update for Acme</h2>\n<p>Sales grew <strong>18 percent</strong> this quarter and the <em>new onboarding flow</em> shipped.</p>\n<p>Read the <a href="https://example.org/reports/q3">full Q3 report</a> or run <code>npm run build</code> locally.</p>\n<ul><li>Launch in Berlin</li><li>Hire two engineers</li></ul>',
  formattedBasic: '<h2>Guide</h2>\n<p>Some <strong>bold</strong> text.</p>\n<ul>\n<li>One</li>\n<li>Two</li>\n</ul>',
  crlfDirect: '<p>One</p>\r\n<p>Two</p>',
};

const out = {};
for (const [k, v] of Object.entries(cases)) out[k] = { input: v, output: htmlToMarkdown(v) };
console.log(JSON.stringify(out, null, 2));
