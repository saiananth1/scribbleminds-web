import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-color-space';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
for (const f of ['zero-byte.pdf', 'not-a-pdf.pdf', 'corrupt.pdf']) {
  await page.goto(`${BASE}/app/pdf-color-space/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('input[type=file]', `${CORPUS}/${f}`);
  await page.waitForTimeout(400);
  await page.click('.wb-run-btn');
  await page.waitForTimeout(2500);
  const error = await page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
  const status = await page.locator('[data-wb-status]').first().textContent().catch(() => '');
  const stamp = await page.locator('.wb-stamp-confirmation').innerText().catch(() => '');
  console.log(f, JSON.stringify({ error, status, stamp }));
  await page.screenshot({ path: `${OUT}/invalid-${f.replace(/\.pdf$/, '')}-desktop.png`, fullPage: true });
}
console.log('LOGS', JSON.stringify(logs));
await browser.close();
