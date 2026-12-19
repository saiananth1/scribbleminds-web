import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function run(file) {
  await page.goto('http://127.0.0.1:4361/app/pdf-remove-metadata/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1200);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(2000);
  const link = page.locator('a[download]').first();
  if (!(await link.count())) return { error: (await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ').trim() };
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { bytes: await readFile(await d.path()) };
}
const xmp = await run('.scratch/pdf-audit/pdf-remove-metadata/fixture-xmp.pdf');
if (xmp.bytes) {
  const raw = new TextDecoder('latin1').decode(xmp.bytes);
  console.log('xmp fixture -> has /Metadata:', raw.includes('/Metadata'), '| contains XMP Secret:', raw.includes('XMP Secret'));
  const doc = await PDFDocument.load(xmp.bytes);
  console.log('info fields:', JSON.stringify([doc.getTitle(), doc.getAuthor(), doc.getSubject(), doc.getCreator(), doc.getProducer()]));
} else console.log('xmp:', xmp);
const prot = await run('.scratch/pdf-edge-corpus/files/protected.pdf');
console.log('protected ->', prot.bytes ? `downloaded ${prot.bytes.length} bytes` : JSON.stringify(prot.error));
await browser.close();
