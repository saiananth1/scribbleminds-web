import { PDFDocument } from 'pdf-lib';
import { launch, newPage, pick, BASE } from './lib.mjs';

async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('One', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Two', { x: 60, y: 760, size: 20 });
  return pdf.save();
}

const browser = await launch();
const { context, page } = await newPage(browser);
await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
await pick(page, { name: 'r.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(500);
await page.getByLabel('Hand', { exact: true }).check();
const stage = page.locator('[data-stage]');
const sb = await stage.boundingBox();
console.log('stage box', JSON.stringify(sb));
const before = await stage.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop, winY: window.scrollY }));
// viewport point inside the stage's visible area
const x0 = sb.x + sb.width * 0.6;
const y0 = Math.min(500, sb.y + 300);
await page.mouse.move(x0, y0);
await page.mouse.down();
await page.mouse.move(x0 - 220, y0, { steps: 8 });
await page.mouse.move(x0 - 220, y0 - 150, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(300);
const after = await stage.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop, winY: window.scrollY }));
console.log('pan', JSON.stringify({ before, after }));
await context.close();
await browser.close();
