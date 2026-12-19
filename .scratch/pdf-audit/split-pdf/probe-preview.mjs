// Probe generic preview toolbar controls.
import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(`${BASE}/app/split-pdf/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles(path.resolve(`${CORPUS}/twelve-pages.pdf`));
await page.locator('[data-split-breaks] button').first().waitFor();
const buttons = await page.evaluate(() => [...document.querySelectorAll('[data-generic-preview] button')].map((b) => ({ text: b.innerText.trim(), aria: b.getAttribute('aria-label'), cls: b.className })));
console.log(JSON.stringify(buttons, null, 2));
console.log('meta:', await page.locator('[data-generic-meta]').innerText());
console.log('zoom label:', await page.locator('[data-generic-preview] [data-zoom]').first().innerText().catch(() => 'n/a'));
console.log('page labels:', (await page.locator('[data-generic-preview]').innerText()).slice(0, 300));
// zoom interactions
await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
console.log('after zoom in:', await page.locator('[data-generic-preview] [data-zoom]').first().innerText().catch(() => 'n/a'));
await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
await page.getByRole('button', { name: 'Fit width', exact: true }).click();
console.log('after fit:', await page.locator('[data-generic-preview] [data-zoom]').first().innerText().catch(() => 'n/a'));
await browser.close();
