import fs from 'node:fs';
import path from 'node:path';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

const dir = '.scratch/pdf-audit/pdf-booklet/corpus-out';
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.pdf')).sort()) {
  const warnings = [];
  const task = getDocument({
    data: new Uint8Array(fs.readFileSync(path.join(dir, f))),
    disableWorkerRendering: true,
    stopAtErrors: true,
    verbosity: 1,
  });
  try {
    const doc = await task.promise;
    for (let i = 1; i <= doc.numPages; i++) await (await doc.getPage(i)).getOperatorList();
    console.log(`OK   ${f} (${doc.numPages} pages)`);
    await task.destroy();
  } catch (e) {
    console.log(`FAIL ${f}: ${e.message}`);
  }
}
