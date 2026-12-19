import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { jpegInfo } from './helpers.mjs';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const files = (process.argv[2] ?? 'thirty-jpegs.pdf,thirty-one-jpegs.pdf,nested-form.pdf,masked-jpeg.pdf').split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });

for (const name of files) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').setInputFiles(`${root}/fixtures/${name}`);
  const run = page.getByRole('button', { name: 'Extract JPEGs' });
  let state = 'run-appeared';
  try {
    await run.waitFor({ state: 'visible', timeout: 20000 });
  } catch {
    state = 'run-missing';
  }
  console.log(`\n=== ${name}: ${state}, disabled=${state === 'run-appeared' ? await run.isDisabled() : 'n/a'}`);
  if (state === 'run-appeared') {
    await run.click();
    const errorLoc = page.locator('[data-error]').first();
    const link = page.getByRole('link', { name: /Download JPG/ });
    await Promise.race([
      errorLoc.waitFor({ state: 'visible', timeout: 60000 }).catch(() => {}),
      link.first().waitFor({ state: 'visible', timeout: 60000 }).catch(() => {}),
    ]);
    await page.waitForTimeout(300);
    const errorVisible = await errorLoc.isVisible().catch(() => false);
    const count = await link.count();
    console.log(`outcome: ${errorVisible ? 'error' : count ? 'results' : 'stuck'} count=${count}`);
    if (errorVisible) console.log('error:', (await errorLoc.innerText()).replace(/\s+/g, ' '));
    for (let i = 0; i < count; i++) {
      const [d] = await Promise.all([page.waitForEvent('download'), link.nth(i).click()]);
      const p = `${root}/downloads/rerun-${name}-${d.suggestedFilename()}`;
      await d.saveAs(p);
      const bytes = await readFile(p);
      console.log('download:', d.suggestedFilename(), bytes.length, JSON.stringify(jpegInfo(bytes)));
    }
    if (await page.getByRole('button', { name: 'Download all (.zip)' }).isVisible().catch(() => false)) {
      const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all (.zip)' }).click()]);
      await d.saveAs(`${root}/downloads/rerun-${name}-${d.suggestedFilename()}`);
      console.log('zip:', d.suggestedFilename());
    }
  } else {
    console.log('MAIN TEXT:', (await page.locator('main').innerText()).slice(0, 600).replace(/\n+/g, ' | '));
  }
  console.log('consoleErrors:', consoleErrors);
  console.log('pageErrors:', pageErrors);
  await page.screenshot({ path: `${root}/shots/rerun-${name.replace(/\.pdf$/, '')}.png`, fullPage: true });
  await page.close();
}
await browser.close();
