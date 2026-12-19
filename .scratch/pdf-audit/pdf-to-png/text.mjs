import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync } from 'node:fs';
const doc = await getDocument({ data: new Uint8Array(readFileSync('.scratch/pdf-edge-corpus/files/rotated.pdf')), useWorkerFetch: false, isEvalSupported: false }).promise;
for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n);
  const text = await page.getTextContent();
  console.log(`page ${n} rotate=${page.rotate} size=${JSON.stringify(page.view)}`);
  console.log(text.items.map((i) => `${JSON.stringify(i.str)} @ ${i.transform.map((v) => Math.round(v * 100) / 100).join(',')}`).join('\n'));
}
await doc.destroy();
