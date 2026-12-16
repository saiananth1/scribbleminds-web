// Probe for html-to-pdf. Local HTML strings only - never loads external URLs.
// Step 1: try the real htmlPdf() (needs DOMParser, browser-only).
// Step 2: run the tool's text stage (textPdf/decodeText/pdfFilename from
// src/tools/documents/text-pdf.ts) directly in Node on the extracted text
// that the existing browser test already evidences.
import { writeFile } from 'node:fs/promises';

const html = '<!doctype html><html><head><title>Meeting Notes</title><style>p{color:red}</style></head><body><h1>Hello</h1><p>Café summary line.</p><script>window.x=1</script></body></html>';
const bytes = new TextEncoder().encode(html);
const signal = new AbortController().signal;

console.log('DOMParser available:', typeof DOMParser);

try {
  const { htmlPdf } = await import('./build/html-pdf.js');
  const out = await htmlPdf(bytes, signal);
  console.log('htmlPdf in Node: OK, bytes =', out.length);
} catch (e) {
  console.log('htmlPdf in Node: FAILED -', e && e.constructor.name, '-', e && e.message);
}

const { textPdf, decodeText, pdfFilename, DocumentError, textLimit, pageLimit } = await import('./build/text-pdf.js');
console.log('textLimit =', textLimit, 'pageLimit =', pageLimit);
console.log('pdfFilename(page.html) =', pdfFilename('page.html'));
console.log('pdfFilename(my.page.htm) =', pdfFilename('my.page.htm'));
console.log('pdfFilename(noext) =', pdfFilename('noext'));

// Extracted text the code builds: title + body innerText, normalised.
// Existing browser test asserts the PDF contains "Meeting Notes" and
// "Café summary line"; h1 text is body text by the same code path.
const extracted = 'Meeting Notes\n\nHello\nCafé summary line.';
const pdfBytes = await textPdf(extracted, signal);
console.log('textPdf bytes =', pdfBytes.length);
await writeFile(new URL('./example.pdf', import.meta.url), pdfBytes);
await writeFile(new URL('./example.html', import.meta.url), html);

// Verify with pdf-lib (page count / size) and pdfjs-dist (extractable text), as existing tests do.
const { PDFDocument } = await import('pdf-lib');
const doc = await PDFDocument.load(pdfBytes);
const pages = doc.getPages();
console.log('pdf-lib pages =', pages.length, 'sizes =', pages.map((p) => [p.getWidth(), p.getHeight()]));

const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
const task = getDocument({ data: new Uint8Array(pdfBytes), useSystemFonts: true });
try {
  const pdf = await task.promise;
  console.log('pdfjs numPages =', pdf.numPages);
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const content = await (await pdf.getPage(i)).getTextContent();
    console.log(`page ${i} text:`, JSON.stringify(content.items.flatMap((it) => ('str' in it && it.str.trim() ? [it.str] : [])).join(' ')));
    const vp = (await pdf.getPage(i)).getViewport({ scale: 1 });
    console.log(`page ${i} viewport:`, vp.width, 'x', vp.height);
  }
} finally { await task.destroy(); }

// Line-capacity check: how many short lines fit before paging?
async function pageCountFor(nLines) {
  const text = Array.from({ length: nLines }, (_, i) => `Line ${i + 1}`).join('\n');
  try {
    const b = await textPdf(text, signal);
    const d = await PDFDocument.load(b);
    return d.getPageCount();
  } catch (e) { return `${e.constructor.name}:${e.key ?? e.message}`; }
}
for (const n of [47, 48, 49, 96, 97]) console.log(`lines=${n} ->`, await pageCountFor(n));

// Error paths from code
async function errLabel(fn) {
  try { await fn(); return 'NO ERROR'; }
  catch (e) { return e instanceof DocumentError ? `DocumentError(${e.key})` : `${e.constructor.name}: ${e.message}`; }
}
console.log('decode empty ->', await errLabel(() => decodeText(new Uint8Array())));
console.log('decode invalid utf8 ->', await errLabel(() => decodeText(new Uint8Array([0xff, 0xfe, 0x61]))));
console.log('decode control char ->', await errLabel(() => decodeText(new TextEncoder().encode('a\x01b'))));
console.log('decode over 256KiB ->', await errLabel(() => decodeText(new Uint8Array(textLimit + 1).fill(97))));
console.log('emoji text ->', await errLabel(() => textPdf('Hello \u{1F600}', signal)));
console.log('CJK text ->', await errLabel(() => textPdf('Hello \u4E2D\u6587', signal)));
console.log('blank text ->', await errLabel(() => textPdf('   ', signal)));
console.log('3000 lines ->', await errLabel(() => textPdf(Array.from({ length: 3000 }, (_, i) => `Line ${i + 1}`).join('\n'), signal)));

// Long-word wrap: a 200-char unbroken word should hard-wrap, not error/overflow.
const longWord = await textPdf('x'.repeat(200), signal);
const longDoc = await PDFDocument.load(longWord);
console.log('200-char word pages =', longDoc.getPageCount());
