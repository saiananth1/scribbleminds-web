// Quick exploration of the pdf-add-date app UI.
import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
page.on('console', (m) => console.log('console', m.type(), m.text()));
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('requestfailed', (r) => console.log('requestfailed', r.url(), r.failure()?.errorText));
await page.goto(`${BASE}/app/pdf-add-date/`, { waitUntil: 'networkidle' });
console.log('title', await page.title());
const inputs = await page.evaluate(() => [...document.querySelectorAll('form [data-wb-field], form button, form input[type=file]')].map((el) => ({
  tag: el.tagName, type: el.getAttribute('type'), name: el.getAttribute('name'), id: el.id,
  label: el.closest('.wb-field')?.querySelector('label')?.textContent?.trim(), text: (el.textContent || '').trim().slice(0, 40), disabled: el.disabled, hidden: el.hidden,
})));
console.log(JSON.stringify(inputs, null, 1));
await page.locator('input[type=file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await page.waitForTimeout(4000);
console.log('preview papers', await page.locator('.preview-paper').count());
console.log('preview svgs', await page.evaluate(() => [...document.querySelectorAll('[data-date-stamp-preview]')].map((s) => s.textContent)));
console.log('file label', await page.locator('[data-wb-file-label]').innerText());
console.log('run disabled', await page.locator('[data-wb-run]').isDisabled());
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(3000);
console.log('error', await page.locator('[data-wb-error]').innerText().catch(() => '-'), 'hidden', await page.locator('[data-wb-error]').isHidden().catch(() => '?'));
console.log('meta', await page.locator('[data-wb-meta]').innerText().catch(() => '-'));
console.log('actions', await page.locator('[data-wb-actions]').innerHTML());
await page.screenshot({ path: path.join('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-add-date', 'explore.png'), fullPage: true });
await browser.close();
