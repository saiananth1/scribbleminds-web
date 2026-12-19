import { webkit, devices } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const pdf = await PDFDocument.create();
for (const n of [1, 2, 3]) {
  const s = pdf.addPage([400, 500]);
  s.drawText(`Fixture page ${n} of 3`, { x: 45, y: 460, size: 18 });
}
const bytes = await pdf.save();

const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
page.on('console', m => { if (m.type() !== 'debug') console.log('CONSOLE', m.type(), m.text().slice(0, 200)); });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:4361/app/redact-pdf/');
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
await (await picker).setFiles({ name: 'input.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
await page.getByRole('img', { name: 'Preview of page 1' }).waitFor({ timeout: 20000 });
console.log('draw pressed:', await page.getByRole('button', { name: 'Draw boxes' }).getAttribute('aria-pressed'));
const overlays = page.locator('[data-overlay]');
console.log('overlay count:', await overlays.count());
const overlay = overlays.first();
const box = await overlay.boundingBox();
console.log('overlay bbox:', box);
const sheets = page.locator('[data-page-index]');
console.log('sheet count:', await sheets.count());
for (let i = 0; i < await sheets.count(); i++) {
  const b = await sheets.nth(i).boundingBox();
  console.log('sheet', i, await sheets.nth(i).getAttribute('data-page-index'), b);
}
const x = box.x + box.width * 0.1, y = box.y + box.height * 0.15;
console.log('element at start point:', await page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  return el ? `${el.tagName}.${el.className}` : 'none';
}, [x, y]));
await page.mouse.move(x, y);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.27);
await page.mouse.up();
await page.waitForTimeout(500);
console.log('marks:', await page.locator('[data-overlay] .redact-mark').count());
console.log('area text visible:', await page.getByText('1 area marked').isVisible().catch(() => false));
await page.screenshot({ path: '.scratch/pdf-audit/redact-debug-mobile.png', fullPage: true });
await browser.close();
