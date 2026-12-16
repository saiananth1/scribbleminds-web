// Probe for pdf-converter hub local paths runnable in Node:
// textPdf + csvPdf (pdf-lib only) via tsc-compiled copies of the real
// src/tools/documents/text-pdf.ts and csv-pdf.ts in ./build.
// HTML needs DOMParser (browser) and image/PDF routes need canvas/PDF.js
// rendering, so those are code-verified only, not probed here.
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const { textPdf, csvPdf } = { ...require('./build/text-pdf.cjs'), ...require('./build/csv-pdf.cjs') };
const { decodeText, pdfFilename, DocumentError } = require('./build/text-pdf.cjs');

const signal = new AbortController().signal;
const outDir = new URL('./output/', import.meta.url);
await mkdir(outDir, { recursive: true });

async function pdfInfo(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    const sizes = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      sizes.push([vp.width, vp.height]);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((it) => ('str' in it && it.str.trim() ? [it.str] : [])).join(' '));
    }
    return { numPages: pdf.numPages, sizes, text: pages.join(' | ') };
  } finally { await task.destroy(); }
}

const evidence = {};

// --- TXT example (published asset) ---
const txtSource = 'PDF Converter check\nThis note travelled from TXT to PDF.\nThe words stay selectable; the page is US Letter.';
const txtBytes = Buffer.from(txtSource, 'utf8');
const txtPdf = await textPdf(decodeText(new Uint8Array(txtBytes)), signal);
await writeFile(new URL('notes.txt', outDir), txtBytes);
await writeFile(new URL('notes.pdf', outDir), txtPdf);
evidence.txt = {
  sourceName: 'notes.txt', sourceBytes: txtBytes.length,
  outputName: pdfFilename('notes.txt'), outputBytes: txtPdf.length,
  ...(await pdfInfo(txtPdf)),
};

// --- CSV example (published asset) ---
const csvSource = 'Item,Quantity,Price,Status\nNotebooks,12,4.50,Packed\nPens,40,1.25,Packed\nFolders,8,2.75,Waiting';
const csvBytes = Buffer.from(csvSource, 'utf8');
const csvOut = await csvPdf(decodeText(new Uint8Array(csvBytes)), signal);
await writeFile(new URL('ledger.csv', outDir), csvBytes);
await writeFile(new URL('ledger.pdf', outDir), csvOut);
evidence.csv = {
  sourceName: 'ledger.csv', sourceBytes: csvBytes.length,
  outputName: pdfFilename('ledger.csv'), outputBytes: csvOut.length,
  ...(await pdfInfo(csvOut)),
};

// --- Refusals (DocumentError keys mapped by definition processorMessages) ---
async function refusal(label, fn) {
  try { await fn(); evidence[label] = 'NO ERROR (unexpected)'; }
  catch (e) { evidence[label] = e instanceof DocumentError ? `DocumentError(${e.key})` : String(e); }
}
await refusal('txtEmoji', () => textPdf(decodeText(new Uint8Array(Buffer.from('Hi 😀', 'utf8'))), signal));
await refusal('txtCjk', () => textPdf('你好', signal));
await refusal('txtInvalidUtf8', () => decodeText(new Uint8Array([0xff, 0xfe, 0x41])));
await refusal('txtOversize256KiB', () => decodeText(new Uint8Array(256 * 1024 + 1).fill(0x61)));
await refusal('txtEmpty', () => textPdf('', signal));
await refusal('csv13Cols', () => csvPdf(Array.from({ length: 13 }, (_, i) => `c${i}`).join(',') + '\n1,2,3,4,5,6,7,8,9,10,11,12,13', signal));
await refusal('csv201Rows', () => csvPdf('A\n' + Array.from({ length: 200 }, () => 'x').join('\n'), signal));

// Long CSV cell clipping: 60-char cell -> first 47 chars + ellipsis in drawn text.
const longCell = 'x'.repeat(60);
const clipPdf = await csvPdf(`H\n${longCell}`, signal);
evidence.csvCellClip = { inputCellChars: 60, ...(await pdfInfo(clipPdf)) };

// pdfFilename evidence for the routing names the hub uses.
evidence.filenames = ['notes.txt', 'ledger.csv', 'page.html', 'photo.jpg', 'my report.TXT'].map((n) => [n, pdfFilename(n)]);

console.log(JSON.stringify(evidence, null, 2));
