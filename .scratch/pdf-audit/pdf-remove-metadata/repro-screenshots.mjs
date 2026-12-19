import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const OUT = '.scratch/pdf-audit/pdf-remove-metadata';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

async function runShot(file, shot) {
  logs.length = 0;
  await page.goto('http://127.0.0.1:4361/app/pdf-remove-metadata/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(800);
  await page.locator('[data-wb-run]:visible').first().click();
  await page.waitForSelector('a[download]', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(500);
  const meta = await page.locator('[data-wb-meta]').first().innerText().catch(() => '');
  const err = await page.locator('[data-wb-error]').first().innerText().catch(() => '');
  await page.screenshot({ path: `${OUT}/${shot}`, fullPage: false });
  console.log(JSON.stringify({ file, shot, meta, err, logs }));
}
await runShot('.scratch/pdf-edge-corpus/files/protected.pdf', 'bug-protected-success.png');
await runShot(`${OUT}/fixture-xmp.pdf`, 'bug-xmp-success.png');
await browser.close();
