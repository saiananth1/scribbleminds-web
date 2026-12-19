// Ground-truth font inventory using pdfjs (independent of the tool's pdf-lib path).
import fs from 'node:fs';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = '/Users/sai/Documents/Scribbleminds/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => f.endsWith('.pdf'));

for (const f of files) {
  const data = new Uint8Array(fs.readFileSync(`${dir}/${f}`));
  try {
    const task = getDocument({ data, useSystemFonts: false, isEvalSupported: false, stopAtErrors: false });
    const doc = await task.promise;
    const seen = new Map();
    for (let p = 1; p <= doc.numPages; p += 1) {
      const page = await doc.getPage(p);
      const ops = await page.getOperatorList();
      const fontIds = new Set();
      for (let i = 0; i < ops.fnArray.length; i += 1) {
        // OPS.setFont = 73 in pdfjs 6
        if (ops.fnArray[i] === 37) fontIds.add(ops.argsArray[i][0]);
      }
      for (const id of fontIds) {
        const font = page.objs.get ? undefined : undefined;
        try {
          const obj = await new Promise((resolve) => {
            const timeout = setTimeout(() => resolve(null), 100);
            page.commonObjs.get(id, (v) => { clearTimeout(timeout); resolve(v); });
          });
          const name = obj?.name || '(unnamed)';
          const entry = seen.get(name) ?? { pages: new Set(), type: obj?.type ?? '', loaded: obj?.loadedName ?? '' };
          entry.pages.add(p);
          seen.set(name, entry);
        } catch (e) {
          seen.set(`ERR:${id}`, { pages: new Set([p]), type: String(e).slice(0, 60) });
        }
      }
    }
    const list = [...seen.entries()].map(([n, v]) => `${n} [${v.type}] pages=${[...v.pages].join(',')}`);
    console.log(f, '=>', list.length ? list.join(' | ') : '(no fonts used in content)');
    await task.destroy();
  } catch (e) {
    console.log(f, '=> ERROR', String(e).slice(0, 120));
  }
}
