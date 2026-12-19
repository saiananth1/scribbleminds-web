// Inspect the shared PDF corpus: page count, sizes, rotation, text per page.
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const dir = process.argv[2] ?? '.scratch/pdf-edge-corpus/files';
const files = ['simple-3p', 'mixed-sizes', 'rotated', 'images', 'tables', 'acroform', 'attachment',
  'scanned', 'one-page', 'twelve-pages', 'sixty-pages', 'blank-mixed', 'corrupt', 'zero-byte', 'not-a-pdf', 'protected']
  .map((name) => join(dir, `${name}.pdf`));

for (const file of files) {
  const out = { file: basename(file) };
  try {
    const bytes = new Uint8Array(await readFile(file));
    out.bytes = bytes.length;
    const task = getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false });
    const doc = await task.promise;
    out.pages = doc.numPages;
    const pages = [];
    for (let n = 1; n <= Math.min(doc.numPages, 4); n += 1) {
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const text = await page.getTextContent();
      pages.push({
        n,
        w: Math.round(vp.width), h: Math.round(vp.height), rotate: page.rotate,
        text: text.items.flatMap((i) => ('str' in i && i.str.trim() ? [i.str.trim()] : [])).join(' | ').slice(0, 160),
      });
      page.cleanup();
    }
    out.pagesDetail = pages;
    await task.destroy();
  } catch (error) {
    out.error = String(error?.message ?? error).slice(0, 200);
  }
  console.log(JSON.stringify(out));
}
