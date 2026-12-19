import { webkit, devices } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const pdf = await PDFDocument.create();
for (const n of [1, 2, 3]) pdf.addPage([400, 500]).drawText(`Fixture page ${n} of 3`, { x: 45, y: 460, size: 18 });
const bytes = await pdf.save();

const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
await page.addInitScript(() => {
  const siv = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...args) {
    console.log('SCROLLINTOVIEW ' + (this.className || this.tagName) + ' ' + JSON.stringify(args) + ' :: ' + new Error().stack?.split('\n').slice(2, 5).join(' | '));
    return siv.apply(this, args);
  };
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (...args) {
    console.log('FOCUS ' + (this.className || this.tagName) + ' :: ' + new Error().stack?.split('\n').slice(2, 5).join(' | '));
    return focus.apply(this, args);
  };
});
page.on('console', m => { if (/SCROLLINTOVIEW|FOCUS/.test(m.text())) console.log(m.text().slice(0, 500)); });
await page.goto('http://127.0.0.1:4361/app/redact-pdf/');
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
await (await picker).setFiles({ name: 'input.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
await page.waitForTimeout(3000);
console.log('final scrollY:', await page.evaluate(() => scrollY));
await browser.close();
