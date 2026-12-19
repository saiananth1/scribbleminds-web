import { PDFDocument } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { launch, outDir } from './lib.mjs';
import { runFixture } from './runner.mjs';

const doc = await PDFDocument.create();
for (let i = 0; i < 30; i += 1) doc.addPage([595, 842]).drawText(`Boundary page ${i + 1}`, { x: 40, y: 780, size: 14 });
await writeFile(resolve(outDir, 'thirty.pdf'), await doc.save());

const browser = await launch();
const record = await runFixture(browser, { filePath: resolve(outDir, 'thirty.pdf') });
console.log(JSON.stringify({
  ok: record.ok,
  problems: record.problems,
  outputCount: record.outputCount,
  zipVisible: record.zipVisible,
  first: record.outputs[0],
  last: record.outputs.at(-1),
  logs: record.logs,
}, null, 1));
await browser.close();
