import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { launch, newPage, pick, waitReady, sheetReady, saveAndDownload, readPdf, here, corpus, BASE } from './sub-lib.mjs';

const src = path.join(corpus, 'rotated.pdf');
const info = await PDFDocument.load(await readFile(src));
console.log(
  'source pages',
  info.getPages().map((p, i) => `${i + 1}: ${Math.round(p.getWidth())}x${Math.round(p.getHeight())} rot ${p.getRotation().angle}`).join(' | '),
);

const browser = await launch();
const { context, page, issues } = await newPage(browser);
await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
await pick(page, src);
await waitReady(page);
await sheetReady(page);
const total = await page.locator('[data-stage] [data-page-index]').count();
const marks = [];
for (let i = 0; i < total; i += 1) {
  await page.locator(`[data-stage] [data-page-index="${i}"]`).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sheet = page.locator(`[data-stage] [data-page-index="${i}"] [data-overlay]`);
  await page.getByLabel('Note', { exact: true }).check();
  await page.locator('[data-note]').fill(`RTPAGE${i + 1}`);
  const box = await sheet.boundingBox();
  await sheet.click({ position: { x: box.width * 0.35, y: box.height * 0.35 } });
  await page.waitForTimeout(250);
  marks.push(`RTPAGE${i + 1}`);
  const editors = await page.locator('[data-inline-editor]').count();
  if (editors) await page.keyboard.press('Escape');
}
console.log('annotations placed', await page.locator('[data-annotation]').count());
const dl = await saveAndDownload(page, 120000);
console.log('save', JSON.stringify(dl));
if (dl.ok) {
  const parsed = await readPdf(await readFile(dl.path));
  console.log('pageCount', parsed.pageCount);
  for (let i = 0; i < parsed.pages.length; i += 1) {
    const found = marks.filter((m) => parsed.pages[i].replace(/\s+/g, '').includes(m));
    console.log(`page ${i + 1} text:`, JSON.stringify(parsed.pages[i].slice(0, 60)), 'marks:', found.join(','));
  }
  // Position sanity: the mark was placed at 35% / 35% of the displayed page.
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(await readFile(dl.path)), useSystemFonts: true });
  const doc = await task.promise;
  for (let p = 1; p <= doc.numPages; p += 1) {
    const pg = await doc.getPage(p);
    const viewport = pg.getViewport({ scale: 1 });
    const content = await pg.getTextContent();
    for (const item of content.items) {
      if (!('str' in item) || !item.str.includes(`RTPAGE${p}`)) continue;
      const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      const fx = vx / viewport.width;
      const fy = vy / viewport.height;
      const ok = Math.abs(fx - 0.35) < 0.12 && Math.abs(fy - 0.35) < 0.12;
      console.log(`page ${p} mark position: ${(fx * 100).toFixed(0)}% / ${(fy * 100).toFixed(0)}%`, ok ? 'ok' : 'OFF');
    }
  }
  await task.destroy();
}
console.log('issues', JSON.stringify(issues));
await context.close();
await browser.close();
