import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/images-to-pdf';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

async function runOne(name) {
  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file][data-picker]').setInputFiles(path.join(FIX, name));
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  const t0 = Date.now();
  let last = '';
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(1500);
    const status = (await page.locator('[data-status]').textContent())?.trim() ?? '';
    const error = (await page.locator('[data-error]').textContent())?.trim() ?? '';
    const link = await page.getByRole('link', { name: /Download PDF/ }).count();
    if (`${status}|${error}` !== last) {
      console.log(`[${name} +${Math.round((Date.now() - t0) / 1000)}s] status=${JSON.stringify(status)} error=${JSON.stringify(error)} link=${link}`);
      last = `${status}|${error}`;
    }
    if (link) { console.log(`[${name}] DONE ${Math.round((Date.now() - t0) / 1000)}s`); break; }
    if (error) { console.log(`[${name}] ERROR ${Math.round((Date.now() - t0) / 1000)}s`); break; }
  }
  await page.screenshot({ path: path.join(OUT, `single-${name.replace(/[^a-z0-9.]/gi, '_')}.png`), fullPage: true });
}

for (const name of ['two-pages.tiff', 'gray.tiff', 'rgba.gif', 'rgba.webp', 'oriented.jpg', 'phone-size.heic']) await runOne(name);
console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
