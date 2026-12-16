import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const base = 'http://127.0.0.1:49995';
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 200)));
await page.goto(`${base}/image-tools/add-text-to-image/`);
const fixture = fileURLToPath(new URL('../tests/fixtures/examples/add-text-to-image/scene.png', import.meta.url));
await page.locator('input[type=file]').setInputFiles(fixture);
await page.waitForTimeout(1500);
const dump = async (label) => {
  const info = await page.evaluate(() => ({
    runButtons: [...document.querySelectorAll('[data-wb-run], button')].slice(0, 12).map((b) => ({
      text: b.textContent?.trim().slice(0, 40), dwb: b.hasAttribute('data-wb-run'), vis: !!b.offsetParent,
    })),
    fields: [...document.querySelectorAll('[name="text"],[name="size"],[name="color"],[name="position"],[name="outline"]')].map((f) => ({
      name: f.getAttribute('name'), vis: !!f.offsetParent, val: f.value ?? f.checked,
    })),
    meta: document.querySelector('[data-wb-meta]')?.textContent ?? '',
    downloads: [...document.querySelectorAll('a[download]')].map((a) => a.textContent?.trim()).slice(0, 4),
  }));
  console.log(label, JSON.stringify(info, null, 1).slice(0, 1500));
};
await dump('after-upload');
await page.locator('[name="text"]').fill('Harbour');
await page.waitForTimeout(1500);
await dump('after-fill');
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(4000);
await dump('after-run1');
await page.waitForTimeout(6000);
await dump('after-run2');
await browser.close();
