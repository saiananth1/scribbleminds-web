import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const files = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf',
  'protected.pdf',
];

for (const name of files) {
  const path = `${dir}/${name}`;
  try {
    const data = new Uint8Array(await readFile(path));
    const task = getDocument({ data, stopAtErrors: true, disableWorkerRendering: true });
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim();
      pages.push(text);
    }
    const blanks = pages.map((t, i) => (t.length ? null : i + 1)).filter(Boolean);
    console.log(`${name}: pages=${doc.numPages} blankPages=${JSON.stringify(blanks)}`);
    if (doc.numPages <= 12) pages.forEach((t, i) => console.log(`   p${i + 1}: ${JSON.stringify(t.slice(0, 70))}`));
    await task.destroy();
  } catch (err) {
    console.log(`${name}: ERROR ${err?.name}: ${String(err?.message).slice(0, 120)}`);
  }
}
