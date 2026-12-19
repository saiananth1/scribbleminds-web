import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { corpus, launch, outDir } from './lib.mjs';
import { runFixture } from './runner.mjs';

// Large sheets exercise the 4,000 px side cap and the 16 MP clamp.
for (const [name, width, height] of [
  ['large-2400x1800', 2400, 1800],
  ['huge-square-3000', 3000, 3000],
  ['tall-1000x5000', 1000, 5000],
  ['tiny-10x10', 10, 10],
]) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([width, height]);
  page.drawText('Scale cap probe', { x: 4, y: Math.max(4, height - 20), size: Math.min(18, Math.max(3, height / 20)) });
  await writeFile(resolve(outDir, `${name}.pdf`), await doc.save());
}

// Multi-feature document: tables + photos + form widgets, in one PDF.
const combo = await PDFDocument.create();
for (const source of ['tables.pdf', 'images.pdf', 'acroform.pdf']) {
  const doc = await PDFDocument.load(await readFile(resolve(corpus, source)));
  for (const page of await combo.copyPages(doc, doc.getPageIndices())) combo.addPage(page);
}
await writeFile(resolve(outDir, 'combo.pdf'), await combo.save());

const browser = await launch();
for (const file of ['large-2400x1800', 'huge-square-3000', 'tall-1000x5000', 'tiny-10x10', 'combo']) {
  const record = await runFixture(browser, { filePath: resolve(outDir, `${file}.pdf`) });
  console.log(`\n=== ${file} ===`);
  console.log(JSON.stringify({
    ok: record.ok,
    problems: record.problems,
    outputCount: record.outputCount,
    zipVisible: record.zipVisible,
    sizes: record.outputs.map((o) => `${o.name}: ${o.width}x${o.height}`),
    logs: record.logs,
  }, null, 1));
}
await browser.close();
