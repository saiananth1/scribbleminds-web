// Summarize corpus PDFs: page count, visible viewport per page, rotation, text presence.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const files = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
for (const file of files) {
  const bytes = await readFile(path.join(CORPUS, file));
  try {
    const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const text = content.items.filter((it) => 'str' in it).map((it) => it.str).join('').replace(/\s+/g, ' ').trim().slice(0, 30);
      pages.push(`${Math.round(vp.width)}x${Math.round(vp.height)}${page.rotate ? `@${page.rotate}` : ''}${text ? ` "${text}"` : ''}`);
    }
    console.log(`${file}: ${doc.numPages} pages :: ${pages.slice(0, 6).join(' | ')}${pages.length > 6 ? ' ...' : ''}`);
    await task.destroy();
  } catch (e) {
    console.log(`${file}: OPEN FAILED ${String(e).slice(0, 120)}`);
  }
}
