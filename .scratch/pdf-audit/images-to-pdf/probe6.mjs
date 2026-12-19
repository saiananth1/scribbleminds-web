import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');
const browser = await chromium.launch();
const logs = [];

async function overflow(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 1) offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 80), right: Math.round(r.right), w: Math.round(r.width) });
    }
    return { scrollWidth: de.scrollWidth, innerWidth: window.innerWidth, scrollHeight: de.scrollHeight, offenders: offenders.slice(0, 12) };
  });
}

async function shot(page, name, fullPage = true) {
  await page.screenshot({ path: path.join(OUT, name), fullPage });
}

async function scenario(viewport, label, isMobile) {
  const page = await browser.newPage({ viewport, isMobile, hasTouch: isMobile, acceptDownloads: true });
  page.on('pageerror', (e) => logs.push(`[${label} pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`[${label} console.error] ${m.text()}`); });

  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  console.log(`[${label}] app empty overflow:`, JSON.stringify(await overflow(page)));
  await shot(page, `layout-${label}-app-empty.png`);

  const picker = page.locator('input[type=file][data-picker]');
  const names = ['rgb.jpg', 'scene.png', 'red-and-transparent.bmp', 'rgba.gif', 'rgba.webp', 'still.heic', 'phone-size.heic', 'rgba.tiff', 'two-pages.tiff', 'oriented.jpg'];
  await picker.setInputFiles(names.map((n) => path.join(FIX, n)));
  await page.waitForTimeout(1200);
  console.log(`[${label}] app with 10 images overflow:`, JSON.stringify(await overflow(page)));
  const controls = await page.evaluate(() => {
    const out = {};
    for (const sel of ['[data-paper]', '[data-orientation]', '[data-fit-margin]', '[data-run]']) {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      out[sel] = { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), visible: r.width > 0 && r.height > 0 };
    }
    return out;
  });
  console.log(`[${label}] controls:`, JSON.stringify(controls));
  await shot(page, `layout-${label}-app-files.png`);

  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 180000 });
  await page.waitForTimeout(300);
  console.log(`[${label}] app results overflow:`, JSON.stringify(await overflow(page)));
  await shot(page, `layout-${label}-app-results.png`);

  await page.goto(`${BASE}/pdf-tools/images-to-pdf/`, { waitUntil: 'networkidle' });
  console.log(`[${label}] landing overflow:`, JSON.stringify(await overflow(page)));
  await shot(page, `layout-${label}-landing.png`);
  await page.close();
}

await scenario({ width: 1440, height: 1000 }, 'desktop', false);
await scenario({ width: 390, height: 844 }, 'mobile', true);
console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
