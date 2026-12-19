import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function run(file) {
  await page.goto('http://127.0.0.1:4361/app/pdf-margins/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1200);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(2500);
  const link = page.locator('a[download]').first();
  if (!(await link.count())) return { error: (await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ').trim() };
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { bytes: await readFile(await d.path()) };
}
for (const f of ['rotated.pdf', 'acroform.pdf', 'blank-mixed.pdf', 'protected.pdf']) {
  const r = await run(`.scratch/pdf-edge-corpus/files/${f}`);
  if (r.error) { console.log(f, '-> ERROR:', JSON.stringify(r.error.slice(0, 90))); continue; }
  const doc = await PDFDocument.load(r.bytes, { ignoreEncryption: true });
  const p = doc.getPage(0);
  const box = p.getMediaBox();
  console.log(f, '-> pages', doc.getPageCount(), 'rot', doc.getPages().map(x => x.getRotation().angle).slice(0, 4), 'media', [box.x, box.y, box.width, box.height].map(Math.round), 'annots', doc.getPages().map(x => x.node.Annots()?.size() ?? 0).slice(0, 4));
}
await browser.close();
