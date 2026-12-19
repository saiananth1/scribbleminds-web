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

async function runWith(names, label) {
  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file][data-picker]').setInputFiles(names.map((n) => path.join(FIX, n)));
  await page.waitForTimeout(800);
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  let last = '';
  for (let i = 0; i < 90; i++) {
    await page.waitForTimeout(2000);
    const status = (await page.locator('[data-status]').textContent())?.trim() ?? '';
    const error = (await page.locator('[data-error]').textContent())?.trim() ?? '';
    const link = await page.getByRole('link', { name: /Download PDF/ }).count();
    if (`${status}|${error}` !== last) {
      console.log(`[${label} +${Math.round((Date.now() - t0) / 1000)}s] status=${JSON.stringify(status)} error=${JSON.stringify(error)} link=${link}`);
      last = `${status}|${error}`;
    }
    if (link) { console.log(`[${label}] DONE in ${Math.round((Date.now() - t0) / 1000)}s`); break; }
    if (error) { console.log(`[${label}] ERRORED in ${Math.round((Date.now() - t0) / 1000)}s`); break; }
  }
  await page.screenshot({ path: path.join(OUT, `run-${label}.png`), fullPage: true });
}

await runWith(['rgb.jpg', 'scene.png'], 'jpg-png');
await runWith(['still.heic'], 'heic');
await runWith(['rgba.tiff'], 'tiff');
await runWith(['red-and-transparent.bmp'], 'bmp');
console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
