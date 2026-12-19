import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const names = process.argv.slice(2);
for (const name of names) {
  const file = path.join(dir, name);
  try {
    const data = new Uint8Array(await readFile(file));
    const task = getDocument({ data, useSystemFonts: true, stopAtErrors: true });
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const text = content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ').trim();
      const vp = page.getViewport({ scale: 1 });
      pages.push({ page: i, w: Math.round(vp.width), h: Math.round(vp.height), rotate: page.rotate, chars: text.length, sample: text.slice(0, 80) });
      page.cleanup();
    }
    console.log(JSON.stringify({ name, pages: doc.numPages, detail: pages }, null, 0));
    await task.destroy();
  } catch (error) {
    console.log(JSON.stringify({ name, error: `${error?.name}: ${error?.message}` }));
  }
}
