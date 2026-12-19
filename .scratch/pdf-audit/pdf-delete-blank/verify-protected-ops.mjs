import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function ops(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), password, verbosity: 0, disableWorkerRendering: true });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(1);
    const opList = await page.getOperatorList();
    const counts = {};
    for (const fn of opList.fnArray) counts[fn] = (counts[fn] ?? 0) + 1;
    return { numPages: doc.numPages, ops: counts, viewport: page.getViewport({ scale: 1 }) };
  } finally {
    await task.destroy();
  }
}

const original = await readFile('.scratch/pdf-edge-corpus/files/protected.pdf');
const produced = await readFile('.scratch/pdf-audit/pdf-delete-blank/out-protected-ranges.pdf');
for (const pw of ['secret', 'Montréal-étoile', 'password', 'test', 'protect']) {
  try {
    const r = await ops(original, pw);
    console.log('original password', JSON.stringify(pw), '->', JSON.stringify(r));
  } catch (e) {
    console.log('original password', JSON.stringify(pw), '-> ERROR', e.name);
  }
}
console.log('produced ->', JSON.stringify(await ops(produced)));
