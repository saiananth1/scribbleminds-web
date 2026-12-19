import { chromium } from 'playwright';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'America/Los_Angeles' });
const page = await context.newPage();
await page.clock?.install?.({ time: new Date('2026-03-10T23:30:00-07:00') }).catch?.(() => {});
await page.goto('http://127.0.0.1:4361/app/pdf-add-date/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/protected.pdf');
await page.waitForTimeout(1200);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
await page.waitForTimeout(3000);
console.log('protected error:', JSON.stringify((await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ')));
console.log('download links:', await page.locator('a[download]').count());
await page.goto('http://127.0.0.1:4361/app/pdf-add-date/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(1200);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
await page.waitForTimeout(3000);
const link = page.locator('a[download]').first();
if (await link.count()) {
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const { PDFDocument } = await import('pdf-lib');
  const { readFile } = await import('node:fs/promises');
  const doc = await PDFDocument.load(await readFile(await d.path()));
  const raw = new TextDecoder('latin1').decode(doc.getPages()[0].node.Contents().asArray?.()[0] ? doc.context.lookup(doc.getPages()[0].node.Contents().asArray()[0]).getContents() : doc.getPages()[0].node.Contents().getContents());
  console.log('stamp text present:', raw.match(/\(([^)]*2026[^)]*)\)/)?.[1] ?? raw.slice(0, 120));
}
await browser.close();
