import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

const path = process.argv[2];
const task = getDocument({ data: new Uint8Array(fs.readFileSync(path)), disableWorkerRendering: true, stopAtErrors: false });
const doc = await task.promise;
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const [, , vw, vh] = page.view;
  const content = await page.getTextContent();
  const items = content.items.filter((it) => 'str' in it && it.str.trim()).map((it) => ({ str: it.str.trim(), x: Math.round(it.transform[4]), y: Math.round(it.transform[5]), a: Math.round(it.transform[0]), b: Math.round(it.transform[1]), c: Math.round(it.transform[2]), d: Math.round(it.transform[3]) }));
  console.log(`sheet ${i}: ${Math.round(vw)}x${Math.round(vh)} rotate=${page.rotate}`, JSON.stringify(items));
}
await task.destroy();
