import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/downloads';
for (const name of (await readdir(dir)).sort()) {
  const bytes = await readFile(path.join(dir, name));
  try {
    const task = getDocument({ data: new Uint8Array(bytes), stopAtErrors: true, disableWorkerRendering: true });
    const doc = await task.promise;
    const texts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      texts.push(c.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim().slice(0, 16));
    }
    console.log(`OK ${name}: ${doc.numPages} pages ${JSON.stringify(texts.slice(0, 8))}${texts.length > 8 ? '…' : ''}`);
    await task.destroy();
  } catch (e) {
    console.log(`FAIL ${name}: ${e.message}`);
  }
}
