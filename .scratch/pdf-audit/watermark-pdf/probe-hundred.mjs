// Boundary probe: exactly 100 pages must be accepted (limit is 100).
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CORPUS, DL, OUT, launch, open, upload, waitForFileState, setText, run, downloadFirst, verifyWatermark } from './lib.mjs';

const FIX = path.join(OUT, 'fixtures', 'hundred-pages.pdf');
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 100; i += 1) doc.addPage([612, 792]).drawText(`Boundary page ${i}`, { x: 40, y: 700, size: 14, font });
  await writeFile(FIX, await doc.save());
}
const browser = await launch();
const logs = [];
const page = await open(browser, { logs });
await upload(page, FIX);
const state = await waitForFileState(page);
await setText(page, 'HUNDRED');
const outcome = await run(page, 180000);
console.log('100 PAGES:', outcome.outcome, JSON.stringify(outcome.error), 'previewPapers:', state.previewPapers);
if (outcome.outcome === 'result') {
  const saved = await downloadFirst(page, path.join(DL, 'hundred-pages-watermarked.pdf'));
  const verify = await verifyWatermark({ inputFile: FIX, outputFile: saved.path, text: 'HUNDRED' });
  console.log('VERIFY:', verify.ok ? 'ok' : JSON.stringify(verify.problems).slice(0, 400), 'pages:', verify.pages);
}
console.log('LOGS', JSON.stringify(logs));
await page.close();
await browser.close();
