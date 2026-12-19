// split-pdf: page cap, file size cap, multi-file cap.
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  CORPUS, OUT, issue, open, checkEnvironment, loadFile, waitForWorkspace, waitForSplitReady,
  waitForResults, downloadLinks, verifyOutputs, writeReport, setMode, setRanges, runButton, source,
} from './lib.mjs';

const FIX = path.join(OUT, 'fixtures');
fs.mkdirSync(FIX, { recursive: true });

async function makePdf(name, pages) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i += 1) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Generated page ${i} of ${pages}`, { x: 40, y: 700, size: 14, font });
  }
  const file = path.join(FIX, name);
  fs.writeFileSync(file, await doc.save());
  return path.resolve(file);
}

const hundred = await makePdf('hundred-pages.pdf', 100);
const hundredOne = await makePdf('hundred-one-pages.pdf', 101);

// pad sixty-pages to just over 20 MB with trailing bytes (still a valid PDF)
const bigBytes = fs.readFileSync(path.join(CORPUS, 'sixty-pages.pdf'));
const padded = Buffer.concat([bigBytes, Buffer.alloc(21 * 1024 * 1024)]);
const bigFile = path.join(FIX, 'over-20mb.pdf');
fs.writeFileSync(bigFile, padded);

const session = await open();
const { page, browser } = session;
const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)); };

// 101 pages: over the 100-page cap
await loadFile(page, path.resolve(hundredOne));
await waitForWorkspace(page);
await page.waitForTimeout(1500);
await setMode(page, 'ranges');
await setRanges(page, '1');
await runButton(page).click();
await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent.trim(), undefined, { timeout: 120000 });
step('101 pages run', { error: (await page.locator('[data-error]').innerText()).trim() });

// 100 pages: at the cap, split a couple of ranges
await loadFile(page, path.resolve(hundred));
await waitForWorkspace(page);
await waitForSplitReady(page);
await page.waitForTimeout(1000);
await setMode(page, 'ranges');
await setRanges(page, '1; 50; 100');
await runButton(page).click();
await waitForResults(page, 3, 180000);
const saved = await downloadLinks(page, 'hundred');
await verifyOutputs('100-page ranges 1;50;100', hundred, saved, [[1], [50], [100]]);

// over 20 MB file: rejected at selection (fresh page)
await page.goto('http://127.0.0.1:4361/app/split-pdf/');
await loadFile(page, path.resolve(bigFile));
await page.waitForTimeout(1200);
step('over-20MB', {
  groupError: (await page.locator('[data-group-error]').innerText()).trim(),
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
});

// two files dropped at once: maxFiles 1
await page.goto('http://127.0.0.1:4361/app/split-pdf/');
await page.evaluate(() => {
  const zone = document.querySelector('[data-group="pdf"] [data-drop-zone]');
  const dt = new DataTransfer();
  dt.items.add(new File([new TextEncoder().encode('%PDF-1.4\n%%EOF')], 'a.pdf', { type: 'application/pdf' }));
  dt.items.add(new File([new TextEncoder().encode('%PDF-1.4\n%%EOF')], 'b.pdf', { type: 'application/pdf' }));
  zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
});
await page.waitForTimeout(800);
step('two files dropped', {
  groupError: (await page.locator('[data-group-error]').innerText()).trim(),
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
});

await checkEnvironment(session, 'limits2');
writeReport('report-limits2.json', { log });
await browser.close();
