import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const file = process.argv[2];
const data = new Uint8Array(await readFile(file));
const task = getDocument({ data, useSystemFonts: true });
const doc = await task.promise;
for (let i = 1; i <= doc.numPages; i += 1) {
  const page = await doc.getPage(i);
  const ops = await page.getOperatorList();
  const modes = [];
  ops.fnArray.forEach((fn, index) => {
    if (fn === OPS.setTextRenderingMode) modes.push(ops.argsArray[index][0]);
  });
  const text = await page.getTextContent();
  const items = text.items.filter((item) => 'str' in item && item.str.trim());
  console.log(JSON.stringify({
    page: i,
    textModes: [...new Set(modes)],
    textItems: items.length,
    firstItem: items[0] ? { str: items[0].str, transform: items[0].transform.map((n) => Math.round(n * 100) / 100) } : null,
    pageSize: [Math.round(page.view[2] - page.view[0]), Math.round(page.view[3] - page.view[1])],
  }));
  page.cleanup();
}
await task.destroy();
