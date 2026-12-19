// Build an encrypted fixture that actually has content, using the repo's protect-pdf tool.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(HERE, '../../pdf-edge-corpus/files');
const BASE = 'http://127.0.0.1:4361';
const OUT = path.join(HERE, 'fixtures/protected-with-content.pdf');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text()); });
await page.goto(`${BASE}/app/protect-pdf/`, { waitUntil: 'domcontentloaded' });
const input = page.locator('input[type=file]').first();
await input.waitFor({ state: 'attached' });
await input.setInputFiles([path.join(CORPUS, 'simple-3p.pdf')]);
await page.getByLabel('Open password', { exact: true }).fill('audit-secret-1');
await page.getByLabel('Confirm password', { exact: true }).fill('audit-secret-1');
await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
const link = page.locator('a[download]').first();
await link.waitFor({ state: 'visible', timeout: 120000 });
const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
await writeFile(OUT, await readFile(await dl.path()));
console.log('wrote', OUT, dl.suggestedFilename());
await page.screenshot({ path: path.join(HERE, 'shots/protect-fixture-built.png'), fullPage: true });
await browser.close();
