// Landing app-workspace link + a ZIP-magic but non-deck input (engine-level refusal).
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const OUT = new URL('./', import.meta.url).pathname;
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const INVALID_MSG = 'This file could not be converted. Choose a valid, unlocked .pptx file.';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [], pageErrors = [], failedRequests = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));

await page.goto(BASE + '/pdf-tools/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
const appLink = page.getByRole('link', { name: 'Open app workspace' }).first();
await appLink.click();
await page.waitForLoadState('networkidle');
console.log('Open app workspace ->', new URL(page.url()).pathname);

// ZIP magic but not a real deck: exercises the engine-level failure path.
await page.goto(BASE + '/app/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).click();
await (await picker).setFiles({ name: 'broken.pptx', mimeType: MIME, buffer: await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/mixed.zip') });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.getByRole('button', { name: 'Convert PowerPoint to PDF', exact: true }).click();
const outcome = await Promise.race([
  page.locator('[data-error]').waitFor({ state: 'visible', timeout: 240000 }).then(() => 'error'),
  page.getByRole('link', { name: /Download PDF/ }).waitFor({ state: 'visible', timeout: 240000 }).then(() => 'download'),
]).catch(() => 'timeout');
const errorText = outcome === 'error' ? (await page.locator('[data-error]').innerText()).replace(/\s+/g, ' ').trim() : '';
console.log('broken zip outcome:', outcome, '| error:', errorText, '| expected:', INVALID_MSG);
await page.screenshot({ path: `${OUT}shots/app-desktop-broken-zip.png`, fullPage: true });
console.log('consoleErrors:', consoleErrors.length, 'pageErrors:', JSON.stringify(pageErrors), 'failedRequests:', JSON.stringify(failedRequests));
await context.close();
await browser.close();
