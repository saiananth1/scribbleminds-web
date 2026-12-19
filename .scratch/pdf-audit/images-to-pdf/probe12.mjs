import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const picker = page.locator('input[type=file][data-picker]');

// animated variants through the pipeline
for (const name of ['motion.gif', 'motion-once.gif', 'motion.webp', 'motion-fractional.webp']) {
  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  await picker.setInputFiles(path.join(FIX, name));
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  const link = page.getByRole('link', { name: /Download PDF/ });
  const error = page.locator('[data-error]');
  const result = await Promise.race([
    link.waitFor({ timeout: 60000 }).then(() => 'OK'),
    error.waitFor({ timeout: 60000 }).then(async () => `ERROR: ${(await error.textContent())?.trim()}`),
  ]).catch(() => 'TIMEOUT');
  console.log(name, '->', result);
}

// combined size > 50MB with 6 x 9MB padded JPEGs
const bigBase = fs.readFileSync(path.join(FIX, 'rgb.jpg'));
const files = [];
for (let i = 0; i < 6; i++) {
  const p = path.join(OUT, `nine-mb-${i}.jpg`);
  fs.writeFileSync(p, Buffer.concat([bigBase, Buffer.alloc(9 * 1024 * 1024)]));
  files.push(p);
}
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles(files);
await page.waitForTimeout(1500);
console.log('50MB combined error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()), 'rows:', await page.locator('[data-list] > li').count());

// a valid 9MB image alone should be accepted
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([files[0]]);
await page.waitForTimeout(800);
console.log('single 9MB status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()), 'error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()));

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
