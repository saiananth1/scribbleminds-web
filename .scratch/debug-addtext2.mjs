import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = 'http://127.0.0.1:49995';
const fixture = fileURLToPath(new URL('../tests/fixtures/examples/add-text-to-image/scene.png', import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });

const t0 = Date.now();
const lap = (label) => console.log(`+${Math.round((Date.now() - t0) / 1000)}s ${label}`);

async function runAtDefaults(text = 'Harbour') {
  await page.goto(`${base}/image-tools/add-text-to-image/`);
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.locator('[name="text"]').fill(text);
  lap(`filled (${text})`);
}
async function addText(label) {
  await page.locator('[data-wb-run]').click();
  lap(`${label} clicked`);
  const link = page.getByRole('link', { name: 'Download scene-text.png', exact: true });
  await link.waitFor({ state: 'visible', timeout: 120000 });
  lap(`${label} link visible`);
  const meta = await page.locator('[data-wb-meta]').textContent();
  console.log(` ${label} meta:`, meta);
}

await runAtDefaults();
await addText('bottom');
await runAtDefaults();
await page.locator('[name="outline"]').uncheck();
await addText('plain');
await runAtDefaults();
await page.locator('[name="position"]').selectOption('top-center');
await addText('top');
await runAtDefaults();
await page.locator('[name="size"]').fill('30');
await addText('big');
await runAtDefaults('Harbour lights at dawn over the quiet bay');
await addText('long');
await browser.close();
console.log('ALL DONE', Math.round((Date.now() - t0) / 1000));
