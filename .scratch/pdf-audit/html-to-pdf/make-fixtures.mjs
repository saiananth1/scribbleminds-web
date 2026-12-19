import fs from 'node:fs';
import path from 'node:path';
import { FIXTURES } from './harness.mjs';

fs.mkdirSync(FIXTURES, { recursive: true });
const write = (name, content) => fs.writeFileSync(path.join(FIXTURES, name), content);

// Tables + XSS + Western-European unicode (rich.html minus unsupported CJK/emoji).
write('rich-western.html', `<!doctype html><html><head><title>Rich Western</title>
<script>window.__xss = 1; document.title = 'XSS-RAN'; alert('xss')</script>
<style>body { color: red }</style></head><body>
<h1>Report</h1>
<table border="1"><tr><th>Item</th><th>Qty</th><th>Total</th></tr>
<tr><td>Widget</td><td>2</td><td>19.98</td></tr>
<tr><td>Gadget</td><td>11</td><td>1,250.00</td></tr></table>
<img src="x" onerror="alert(1)">
<p>Unicode: café ñ ü € “quoted” – dash … ellipsis</p>
</body></html>`);

// Pure XSS fixture: nothing should run, text should still convert.
write('script.html', `<!doctype html><html><head><title>Script Fixture</title>
<script>window.__xss = 1; document.title = 'XSS-RAN'; alert('xss')</script></head>
<body onload="window.__xss = 2; alert('onload')">
<p onclick="alert('click')">Visible paragraph after script.</p>
<img src="nope.png" onerror="window.__xss = 3; alert('img')">
<svg onload="alert('svg')"><text>SVG text</text></svg>
<iframe src="javascript:alert('iframe')"></iframe>
<a href="javascript:alert('link')">link text</a>
</body></html>`);

// Images (absolute/relative/data) + inline CSS: none should load or matter.
write('images.html', `<!doctype html><html><head><title>Images</title>
<style>.hero { background: url(/bg.png); color: blue }</style></head><body>
<div class="hero" style="background-image:url('https://example.com/x.png'); color: green">
<p>Styled paragraph.</p></div>
<img src="https://127.0.0.1:4361/does-not-exist.png" alt="absolute">
<img src="./relative.png" alt="relative">
<img src="data:image/png;base64,iVBORw0KGgo=" alt="data">
<p>Text after images.</p>
</body></html>`);

// 3000 paragraphs: exceeds the 50-page ceiling (< 256 KiB).
write('long.html', `<!doctype html><html><head><title>Long</title></head><body>${Array.from({ length: 3000 }, (_, i) => `<p>Line ${i + 1}</p>`).join('')}</body></html>`);

// 10k table rows kept under 256 KiB: exceeds the page ceiling, exercises table walk.
write('rows-10k.html', `<!doctype html><html><head><title>Rows</title></head><body><table>${Array.from({ length: 10000 }, (_, i) => `<tr><td>r${i + 1}</td></tr>`).join('')}</table></body></html>`);

// Over the 256 KiB input limit.
write('huge.html', `<!doctype html><html><head><title>Huge</title></head><body>${'<p>padding text to exceed the input limit</p>'.repeat(8000)}</body></html>`);

// Unclosed / malformed tags.
write('unclosed.html', `<!doctype html><html><head><title>Unclosed</title><body><div><p>First paragraph<b>bold<i>italic<p>Second paragraph</div><table><tr><td>cell one<td>cell two</table>`);

// No visible text at all (script/style only).
write('no-text.html', `<!doctype html><html><head><title></title><style>p{}</style><script>var x=1</script></head><body><script>var y=2</script><style>.z{}</style></body></html>`);

// Title only, empty body.
write('title-only.html', `<!doctype html><html><head><title>Only A Title</title></head><body></body></html>`);

// Entities and whitespace runs.
write('entities.html', `<!doctype html><html><head><title>Entities</title></head><body>
<p>A &amp; B &lt;tag&gt; &quot;q&quot; &#233; &#x20AC; &nbsp;nbsp</p>
<pre>  pre   keeps
    spacing</pre>
<p>many     spaces     collapse</p>


<p>after blank lines</p>
</body></html>`);

// One extremely long unbroken line.
write('long-line.html', `<!doctype html><html><head><title>Long Line</title></head><body><p>${'x'.repeat(5000)}</p><p>${'word '.repeat(1000)}</p></body></html>`);

// Zero byte HTML.
write('empty.html', '');

// Multilingual fallback-font sample: Latin + Cyrillic + Arabic + Thai + Vietnamese + currency.
write('unicode-mix.html', `<!doctype html><html><head><title>Unicode Mix</title></head><body>
<p>Привет · Москва · مرحبا · สวัสดี · Tiếng Việt · Café · ₹1,250 · ₺420</p>
<p>Line after unicode.</p></body></html>`);

// Invalid UTF-8.
fs.writeFileSync(path.join(FIXTURES, 'invalid-utf8.html'), Buffer.from([0xff, 0xfe, 0x3c, 0x70, 0x3e]));

console.log('fixtures written to', FIXTURES);
