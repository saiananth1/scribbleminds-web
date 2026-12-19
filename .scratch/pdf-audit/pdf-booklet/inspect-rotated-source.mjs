import fs from 'node:fs';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

const task = getDocument({ data: new Uint8Array(fs.readFileSync('.scratch/pdf-edge-corpus/files/rotated.pdf')), disableWorkerRendering: true });
const doc = await task.promise;
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  console.log(`source page ${i}: rotate=${page.rotate} view=${page.view.join(',')}`);
  const content = await page.getTextContent();
  for (const it of content.items) {
    if ('str' in it && it.str.trim()) {
      const t = it.transform;
      console.log(`   "${it.str.trim()}" x=${t[4].toFixed(0)} y=${t[5].toFixed(0)} dir=[${t[0].toFixed(1)},${t[1].toFixed(1)}]`);
    }
  }
}
await task.destroy();
