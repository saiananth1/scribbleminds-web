import { webkit, devices } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const pdf = await PDFDocument.create();
for (const n of [1, 2, 3]) pdf.addPage([400, 500]).drawText(`Fixture page ${n} of 3`, { x: 45, y: 460, size: 18 });
const bytes = await pdf.save();

const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
await page.addInitScript(() => {
  addEventListener('scroll', () => {
    const stack = new Error().stack?.split('\n').slice(2, 6).join(' | ');
    console.log('SCROLL y=' + scrollY + ' ' + stack);
  }, true);
});
page.on('console', m => { if (m.type() === 'debug' || m.text().startsWith('SCROLL')) console.log(m.text().slice(0, 400)); });
await page.goto('http://127.0.0.1:4361/app/redact-pdf/');
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
await (await picker).setFiles({ name: 'input.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
await page.waitForTimeout(3000);
console.log('final scrollY:', await page.evaluate(() => scrollY));
console.log('stage rect:', await page.evaluate(() => {
  const s = document.querySelector('[data-stage]');
  return { top: s.getBoundingClientRect().top, scrollTop: s.scrollTop, scrollH: s.scrollHeight, clientH: s.clientHeight, overflow: getComputedStyle(s).overflowY };
}));
await browser.close();
