import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

for (const f of process.argv.slice(2)) {
  const bytes = fs.readFileSync(f);
  console.log(`\n=== ${f} (${bytes.length} bytes)`);
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    console.log(`pages: ${doc.getPageCount()} sizes:`, doc.getPages().map((p) => `${Math.round(p.getWidth())}x${Math.round(p.getHeight())}`).join(', '));
  } catch (e) {
    console.log('pdf-lib load fail:', e.message.split('\n')[0]);
  }
  try {
    const task = getDocument({ data: new Uint8Array(bytes), disableWorkerRendering: true, stopAtErrors: false });
    const doc = await task.promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const items = content.items.filter((it) => 'str' in it && it.str.trim()).map((it) => {
        const t = it.transform;
        return `"${it.str.trim().slice(0, 22)}" x=${t[4].toFixed(0)} y=${t[5].toFixed(0)} dir=[${t[0].toFixed(0)},${t[1].toFixed(0)}]`;
      });
      console.log(`  sheet ${i} (${Math.round(page.view[2])}x${Math.round(page.view[3])}): ${items.join(' | ') || '(no text)'}`);
    }
    await task.destroy();
  } catch (e) {
    console.log('pdfjs fail:', e.message.split('\n')[0]);
  }
}
