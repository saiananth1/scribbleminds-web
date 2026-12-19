import fs from 'node:fs';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

const dir = '.scratch/pdf-edge-corpus/files';
const wanted = process.argv.slice(2);
const files = wanted.length ? wanted : fs.readdirSync(dir).filter((f) => f.endsWith('.pdf'));
for (const f of files) {
  try {
    const task = getDocument({ data: new Uint8Array(fs.readFileSync(`${dir}/${f}`)), disableWorkerRendering: true, stopAtErrors: true });
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 4); i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim();
      pages.push(text.slice(0, 80));
    }
    console.log(`${f} (${doc.numPages}p):`, JSON.stringify(pages));
    await task.destroy();
  } catch (e) {
    console.log(`${f}: TEXT FAIL ${String(e.message).split('\n')[0]}`);
  }
}
