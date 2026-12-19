// Extension edge cases for odp-to-pdf: uppercase .ODP and no-extension with ODP MIME.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const BASE = 'http://127.0.0.1:4361';
const ODP_MIME = 'application/vnd.oasis.opendocument.presentation';
const odp = await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/slides.odp');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })).newPage();
page.setDefaultTimeout(60000);
await page.goto(`${BASE}/app/odp-to-pdf/`, { waitUntil: 'networkidle' });

// uppercase .ODP
await page.locator('input[type=file]').first().setInputFiles({ name: 'SLIDES.ODP', mimeType: ODP_MIME, buffer: odp });
console.log('uppercase group error:', JSON.stringify(await page.locator('[data-group-error]').innerText()), 'workspace:', await page.locator('[data-generic-workspace]').isVisible());
await page.locator('[data-run]').click();
const link = page.getByRole('link', { name: 'Download PDF SLIDES.pdf', exact: true });
await link.waitFor({ timeout: 300000 });
const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
console.log('uppercase download:', dl.suggestedFilename());
await page.locator('[data-app-reset]').click();
await page.locator('[data-generic-workspace]').waitFor({ state: 'hidden' });

// no extension, ODP MIME
await page.locator('input[type=file]').first().setInputFiles({ name: 'presentation', mimeType: ODP_MIME, buffer: odp });
console.log('no-ext group error:', JSON.stringify(await page.locator('[data-group-error]').innerText()), 'workspace:', await page.locator('[data-generic-workspace]').isVisible());
await page.locator('[data-run]').click();
await page.locator('[data-error]').filter({ hasText: /./ }).waitFor({ timeout: 60000 });
console.log('no-ext convert error:', JSON.stringify(await page.locator('[data-error]').innerText()));
await browser.close();
