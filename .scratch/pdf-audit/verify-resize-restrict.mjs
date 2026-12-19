import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function run(slug, file, setup) {
  await page.goto(`http://127.0.0.1:4361/app/${slug}/`);
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1200);
  if (setup) await setup(page);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(2500);
  const link = page.locator('a[download]').first();
  const err = (await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ').trim();
  if (!(await link.count())) return { error: err };
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { bytes: await readFile(await d.path()), meta: await page.locator('.wb-meta, [data-wb-meta]').first().innerText().catch(() => '') };
}
const res = await run('pdf-resize', '.scratch/pdf-edge-corpus/files/rotated.pdf');
if (res.bytes) { const doc = await PDFDocument.load(res.bytes); console.log('resize rotated -> sizes', doc.getPages().map(p => p.getSize()).map(s => `${Math.round(s.width)}x${Math.round(s.height)}`)); }
const blank = await run('pdf-resize', '.scratch/pdf-edge-corpus/files/blank-mixed.pdf');
console.log('resize blank-mixed ->', blank.bytes ? `ok ${(await PDFDocument.load(blank.bytes)).getPageCount()} pages` : JSON.stringify(blank.error));
const form = await run('pdf-resize', '.scratch/pdf-edge-corpus/files/acroform.pdf');
console.log('resize acroform ->', form.bytes ? `ok meta=${JSON.stringify(form.meta)}` : JSON.stringify(form.error));
const prot = await run('pdf-resize', '.scratch/pdf-edge-corpus/files/protected.pdf');
console.log('resize protected ->', prot.bytes ? 'downloaded?!' : JSON.stringify(prot.error));
const restrict = await run('pdf-restrict', '.scratch/pdf-edge-corpus/files/protected.pdf');
console.log('restrict protected ->', restrict.bytes ? 'downloaded?!' : JSON.stringify(restrict.error));
const blankPw = await run('pdf-restrict', '.scratch/pdf-edge-corpus/files/one-page.pdf');
console.log('restrict no password ->', JSON.stringify(blankPw.meta));
await browser.close();
