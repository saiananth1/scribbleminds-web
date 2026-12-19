import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:4361/app/pdf-remove-metadata/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(1500);
console.log('run visible:', await page.locator('[data-wb-run]:visible').count());
await page.locator('[data-wb-run]:visible').first().click();
await page.waitForTimeout(2500);
console.log('meta:', JSON.stringify(await page.locator('[data-wb-meta]').first().innerText().catch(() => '')));
console.log('error:', JSON.stringify(await page.locator('[data-wb-error]').first().innerText().catch(() => '')));
console.log('links:', await page.locator('a[download]').evaluateAll((els) => els.map((e) => ({ text: e.innerText, download: e.getAttribute('download'), href: e.getAttribute('href')?.slice(0, 60) }))));
const link = page.locator('a[download]').first();
if (await link.count()) {
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const bytes = await readFile(await d.path());
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  console.log('download', d.suggestedFilename(), bytes.length, 'pages', doc.getPageCount(), { title: doc.getTitle(), author: doc.getAuthor(), subject: doc.getSubject(), keywords: doc.getKeywords(), creator: doc.getCreator(), producer: doc.getProducer() });
  const raw = bytes.toString('latin1');
  console.log('raw has pdf-lib producer string:', raw.includes('pdf-lib'), 'has Info:', raw.includes('/Info'), 'has XMP:', raw.includes('<x:xmpmeta'));
  const infoIdx = raw.indexOf('/Producer');
  console.log('producer context:', JSON.stringify(raw.slice(infoIdx - 40, infoIdx + 120)));
}
console.log('LOGS:', logs);
await browser.close();
