// Submit probe for unreadable inputs: type text, run, read error/result.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const name of ['not-a-pdf.pdf', 'corrupt.pdf', 'protected.pdf']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${name}`);
  await page.waitForTimeout(1500);
  await page.locator('input[name=text]').fill('DRAFT');
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => ({ runDisabled: document.querySelector('[data-run]')?.disabled, preview: document.querySelector('[data-generic-preview]')?.textContent?.trim().slice(0, 200) }));
  await page.locator('[data-run]').click().catch((e) => logs.push(`click: ${e.message.split('\n')[0]}`));
  await page.waitForFunction(() => !document.querySelector('[data-results]')?.hidden || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({
    error: document.querySelector('[data-error]')?.textContent?.trim(),
    status: document.querySelector('[data-status]')?.textContent?.trim(),
    resultsHidden: document.querySelector('[data-results]')?.hidden,
    fieldError: document.querySelector('[data-option-error]')?.textContent?.trim(),
  }));
  console.log(name, 'BEFORE', JSON.stringify(before), 'AFTER', JSON.stringify(after), 'LOGS', JSON.stringify(logs));
  await page.close();
}
await browser.close();
