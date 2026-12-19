import { chromium } from 'playwright';
import { copyFile, mkdir } from 'node:fs/promises';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
await mkdir(`${root}/fixtures`, { recursive: true });
await copyFile(`${corpus}/images.pdf`, `${root}/fixtures/IMAGES.PDF`);

const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });
async function newPage() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  return { page, consoleErrors };
}

// A) Landing route extraction works the same as the app route.
{
  const { page, consoleErrors } = await newPage();
  await page.goto(`${BASE}/pdf-tools/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').first().setInputFiles(`${corpus}/images.pdf`);
  const run = page.getByRole('button', { name: 'Extract JPEGs' });
  await run.waitFor({ state: 'visible', timeout: 30000 });
  await run.click();
  const link = page.getByRole('link', { name: /Download JPG/ });
  await link.first().waitFor({ state: 'visible', timeout: 45000 });
  const [d] = await Promise.all([page.waitForEvent('download'), link.first().click()]);
  console.log('A) landing route: downloads =', await link.count(), '| file:', d.suggestedFilename(), '| consoleErrors:', consoleErrors);
  await page.close();
}

// B) Uppercase .PDF extension accepted.
{
  const { page } = await newPage();
  await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').setInputFiles(`${root}/fixtures/IMAGES.PDF`);
  await page.waitForTimeout(800);
  const error = await page.locator('[data-error]').first().innerText().catch(() => '');
  console.log('B) uppercase .PDF: run button =', await page.getByRole('button', { name: 'Extract JPEGs' }).count(), '| error:', error || '(none)');
  await page.close();
}

// C) not-a-pdf run error + protected.pdf error screenshot.
for (const [name, path] of [['not-a-pdf', `${corpus}/not-a-pdf.pdf`], ['protected', `${corpus}/protected.pdf`], ['corrupt', `${corpus}/corrupt.pdf`]]) {
  const { page, consoleErrors } = await newPage();
  await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').setInputFiles(path);
  const run = page.getByRole('button', { name: 'Extract JPEGs' });
  await run.waitFor({ state: 'visible', timeout: 20000 });
  await run.click();
  const errorLoc = page.locator('[data-error]').first();
  await errorLoc.waitFor({ state: 'visible', timeout: 30000 });
  console.log(`C) ${name}: error = "${(await errorLoc.innerText()).replace(/\s+/g, ' ')}" | consoleErrors:`, consoleErrors);
  await page.screenshot({ path: `${root}/shots/error-${name}.png`, fullPage: true });
  await page.close();
}

// D) Clear selection control (visible before a file is picked? after picking via app)
{
  const { page } = await newPage();
  await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  const clear = page.getByRole('button', { name: 'Clear selection' });
  console.log('D) clear selection visible before pick:', await clear.isVisible().catch(() => false));
  await page.close();
}
await browser.close();
