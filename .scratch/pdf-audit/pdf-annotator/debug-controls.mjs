import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { launch, newPage, pick, here, BASE } from './lib.mjs';

async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  return pdf.save();
}

const browser = await launch();
const { context, page, issues } = await newPage(browser);
await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
await pick(page, { name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });

// place a highlight by click (first annotation = highlight, not ink)
const box = await page.locator('[data-overlay]').boundingBox();
await page.locator('[data-overlay]').click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
await page.waitForTimeout(200);
console.log('annotations', await page.locator('[data-annotation]').count());

// select via list row
await page.locator('[data-annotations] .annotation-select').first().click();
console.log('selected kind', await page.locator('[data-annotation][data-selected]').getAttribute('data-kind'));
console.log('resize visible', await page.locator('[data-resize]').isVisible());

// color change
await page.locator('[data-color][value="blue"]').check();
console.log('bg after blue', await page.locator('[data-annotation][data-selected]').evaluate((el) => getComputedStyle(el).backgroundColor));

// keyboard move
const node = page.locator('[data-annotation][data-selected]');
await node.focus();
const l0 = await node.evaluate((el) => el.style.left);
await page.keyboard.press('ArrowRight');
const l1 = await node.evaluate((el) => el.style.left);
console.log('keyboard left', l0, '->', l1);

// resize handle drag
const rb = await page.locator('[data-resize]').boundingBox();
const w0 = await node.evaluate((el) => el.style.width);
await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
await page.mouse.down();
await page.mouse.move(rb.x + rb.width / 2 + 45, rb.y + rb.height / 2 + 30, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(300);
const w1 = await page.locator('[data-annotation][data-selected]').evaluate((el) => el.style.width);
console.log('resize width', w0, '->', w1);

// zoom + pan diagnostics
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(600);
console.log('zoom', await page.locator('[data-zoom]').textContent());
const diag = await page.evaluate(() => {
  const stage = document.querySelector('[data-stage]');
  const preview = stage.closest('.converter-preview') || stage.parentElement;
  const info = (el) => ({ cls: el.className, overflowX: getComputedStyle(el).overflowX, overflowY: getComputedStyle(el).overflowY, scrollW: el.scrollWidth, clientW: el.clientWidth, scrollH: el.scrollHeight, clientH: el.clientHeight });
  return { stage: info(stage), parent: info(preview), body: { scrollW: document.body.scrollWidth, clientW: document.body.clientWidth }, doc: { scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth } };
});
console.log(JSON.stringify(diag, null, 2));

await page.getByLabel('Hand', { exact: true }).check();
const stage = page.locator('[data-stage]');
const before = await stage.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop, winX: window.scrollX, winY: window.scrollY }));
const sb = await stage.boundingBox();
await page.mouse.move(sb.x + sb.width * 0.7, sb.y + sb.height * 0.4);
await page.mouse.down();
await page.mouse.move(sb.x + sb.width * 0.4, sb.y + sb.height * 0.4, { steps: 8 });
await page.mouse.move(sb.x + sb.width * 0.4, sb.y + sb.height * 0.2, { steps: 4 });
await page.mouse.up();
await page.waitForTimeout(300);
const after = await stage.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop, winX: window.scrollX, winY: window.scrollY }));
console.log('pan', JSON.stringify({ before, after }));
await page.screenshot({ path: path.join(here, 'shots', 'debug-pan.png') });
console.log('issues', JSON.stringify(issues));
await context.close();
await browser.close();
