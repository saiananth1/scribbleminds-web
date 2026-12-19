import { PDFDocument } from 'pdf-lib';
import { launch, newPage, pick, BASE, here } from './lib.mjs';
import path from 'node:path';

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

await page.evaluate(() => {
  window.__log = [];
  const stage = document.querySelector('[data-stage]');
  const orig = Element.prototype.scrollBy;
  Element.prototype.scrollBy = function (...args) {
    window.__log.push({ who: this.className || this.tagName, args });
    return orig.apply(this, args);
  };
  window.__log.push({ who: 'init', scrollLeft: stage.scrollLeft });
  const pd = [];
  const pm = [];
  document.addEventListener('pointerdown', (e) => pd.push({ t: e.target.className || e.target.tagName, id: e.pointerId, x: e.clientX }), true);
  document.addEventListener('pointermove', (e) => pm.push({ id: e.pointerId, x: e.clientX }), true);
  window.__events = { pd, pm };
});

await page.getByLabel('Hand', { exact: true }).check();
const sb = await page.locator('[data-stage]').boundingBox();
await page.mouse.move(sb.x + sb.width * 0.7, sb.y + sb.height * 0.4);
await page.mouse.down();
await page.mouse.move(sb.x + sb.width * 0.4, sb.y + sb.height * 0.4, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);

const out = await page.evaluate(() => ({
  log: window.__log,
  pd: window.__events.pd,
  pmCount: window.__events.pm.length,
  pmFirstLast: [window.__events.pm[0], window.__events.pm.at(-1)],
  scrollLeft: document.querySelector('[data-stage]').scrollLeft,
}));
console.log(JSON.stringify(out, null, 2).slice(0, 4000));
await context.close();
await browser.close();
