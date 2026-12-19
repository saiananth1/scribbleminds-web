import { PDFDocument } from 'pdf-lib';
import { chromium } from 'playwright';
import fs from 'node:fs';

const scratch = '.scratch/pdf-audit/pdf-page-dimensions';
const cropPath = `${scratch}/cropbox.pdf`;
const doc = await PDFDocument.create();
const p1 = doc.addPage([612, 792]);
p1.setCropBox(100, 100, 300, 400);
const p2 = doc.addPage([595, 842]);
p2.setCropBox(0, 0, 400, 500);
fs.writeFileSync(cropPath, await doc.save());

const browser = await chromium.launch();
for (const viewport of [{ width: 1440, height: 1000 }]) {
  const page = await browser.newPage({ viewport });
  await page.goto('http://127.0.0.1:4361/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  await page.locator('[data-wb-file]').setInputFiles(cropPath);
  await page.waitForTimeout(2500);
  console.log('cropbox table:', JSON.stringify(await page.locator('main table').evaluateAll(ts => ts.map(t => [...t.rows].map(r => [...r.cells].map(c => c.textContent.trim()))))));
  console.log('cropbox preview papers:', JSON.stringify(await page.locator('.preview-paper').evaluateAll(els => els.map(e => `${e.dataset.width}x${e.dataset.height}`))));
  await page.screenshot({ path: `${scratch}/cropbox-app-desktop.png`, fullPage: true });
  await page.close();
}
await browser.close();
