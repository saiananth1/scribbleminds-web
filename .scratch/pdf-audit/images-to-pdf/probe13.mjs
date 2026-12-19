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

// weird filenames
const names = ['<img src=x onerror=alert(1)>.png', 'a'.repeat(180) + '.png', 'photo #1 – final (copy) 你好.png'];
for (const n of names) {
  const p = path.join(OUT, n);
  fs.copyFileSync(path.join(FIX, 'scene.png'), p);
  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  await picker.setInputFiles(p);
  await page.waitForTimeout(700);
  const cap = await page.locator('[data-list] > li span').evaluateAll((els) => els.map((e) => e.textContent).filter((t) => /^\d+\. /.test(t ?? '')));
  console.log('name', JSON.stringify(n.slice(0, 40)), '-> caption', JSON.stringify(cap.map((c) => c.slice(0, 40))), 'overflow', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
}
await page.screenshot({ path: path.join(OUT, 'long-filename-desktop.png'), fullPage: true });

// preview of animated png and corrupt jpg
for (const [label, file] of [['apng', path.join(FIX, 'motion-apng.png')], ['corrupt-jpg', path.join(OUT, 'corrupt.jpg')]]) {
  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  await picker.setInputFiles(file);
  await page.waitForTimeout(600);
  await page.locator('[data-list] > li').first().getByRole('button', { name: /^Preview / }).click();
  await page.waitForTimeout(1500);
  console.log(`preview ${label}: drawer hidden`, await page.locator('[data-preview-drawer]').isHidden(),
    'preview-status', JSON.stringify((await page.locator('[data-preview-status]').textContent())?.trim()),
    'error', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()));
  await page.screenshot({ path: path.join(OUT, `preview-${label}.png`) });
}
console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
