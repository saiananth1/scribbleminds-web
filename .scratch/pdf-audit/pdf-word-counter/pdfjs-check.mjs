import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
const file = process.argv[2];
const data = new Uint8Array(fs.readFileSync(file));
const task = getDocument({ data, stopAtErrors: true });
const doc = await task.promise;
console.log('pages', doc.numPages);
for (let i = 1; i <= Math.min(doc.numPages, Number(process.argv[3] || 3)); i++) {
  const page = await doc.getPage(i);
  const content = await page.getTextContent();
  const text = content.items.map(it => 'str' in it ? it.str : '').join(' ').replace(/\s+/g, ' ').trim();
  console.log(`P${i} chars=${text.length} words=${text ? text.split(/\s+/).length : 0} text=${JSON.stringify(text)}`);
}
await task.destroy();
