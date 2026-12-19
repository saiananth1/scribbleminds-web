import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
console.log('viewport check:', await page.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth]));
await page.locator('input[type=file][data-picker]').setInputFiles(['rgb.jpg', 'scene.png', 'red-and-transparent.bmp', 'rgba.gif', 'rgba.webp', 'still.heic'].map((n) => path.join(FIX, n)));
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(OUT, 'm-top.png') });
await page.evaluate(() => window.scrollTo(0, 1400));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'm-mid.png') });
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'm-bottom-settings.png') });
console.log('viewports:', await page.evaluate(() => {
  const els = [...document.querySelectorAll('[data-list] > li')].slice(0, 6);
  return els.map((li) => { const r = li.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
}));
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 180000 });
await page.getByRole('link', { name: /Download PDF/ }).scrollIntoViewIfNeeded();
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'm-results.png') });

// preview drawer on mobile
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file][data-picker]').setInputFiles([path.join(FIX, 'scene.png')]);
await page.waitForTimeout(800);
await page.locator('[data-list] > li').first().getByRole('button', { name: /^Preview / }).click();
await page.waitForTimeout(800);
console.log('preview overflow:', await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth })));
await page.screenshot({ path: path.join(OUT, 'm-preview.png') });

// landing page mobile
await page.goto(`${BASE}/pdf-tools/images-to-pdf/`, { waitUntil: 'networkidle' });
await page.screenshot({ path: path.join(OUT, 'm-landing-top.png') });
await page.evaluate(() => window.scrollTo(0, 1200));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'm-landing-mid.png') });

console.log('LOGS:', JSON.stringify(logs));
await browser.close();
