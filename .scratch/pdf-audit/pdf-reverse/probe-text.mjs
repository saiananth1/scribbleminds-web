import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';

const path = process.argv[2];
const data = new Uint8Array(await readFile(path));
const task = getDocument({ data, verbosity: 0, useSystemFonts: false, disableFontFace: true });
const doc = await task.promise;
console.log('pages', doc.numPages);
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const content = await page.getTextContent();
  const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim();
  const vp = page.getViewport({ scale: 1 });
  console.log(i, `[${Math.round(vp.width)}x${Math.round(vp.height)} rot=${page.rotate}]`, JSON.stringify(text));
}
await task.destroy();
