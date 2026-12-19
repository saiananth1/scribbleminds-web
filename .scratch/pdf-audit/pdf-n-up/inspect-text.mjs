import fs from 'node:fs';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

async function inspect(path) {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(path)), disableWorkerRendering: true, stopAtErrors: false });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = content.items.filter((it) => 'str' in it && it.str.trim()).map((it) => ({ str: it.str.replace(/\s+/g, ' ').trim().slice(0, 20), t: it.transform.map((n) => Math.round(n * 100) / 100) }));
    pages.push({ i, view: page.view, rotate: page.rotate, vp: `${Math.round(vp.width)}x${Math.round(vp.height)}`, n: items.length, sample: items.slice(0, 3) });
  }
  await task.destroy();
  return pages;
}

const dir = '.scratch/pdf-edge-corpus/files';
for (const name of ['rotated.pdf', 'simple-3p.pdf', 'twelve-pages.pdf', 'mixed-sizes.pdf', 'images.pdf', 'tables.pdf', 'scanned.pdf', 'blank-mixed.pdf', 'acroform.pdf', 'attachment.pdf', 'one-page.pdf', 'sixty-pages.pdf']) {
  const pages = await inspect(`${dir}/${name}`);
  console.log(`\n### ${name}`);
  for (const p of pages.slice(0, 6)) console.log(JSON.stringify(p));
}
