import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const SHOTS = '.scratch/pdf-audit/extract-pdf-pages/screenshots';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
await page.goto(`${BASE}/app/extract-pdf-pages/`);
async function load() {
  const hero = page.getByRole('button', { name: 'Choose PDF', exact: true });
  const trigger = (await hero.isVisible()) ? hero : page.locator('[data-pdf-reupload]');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
  await chooser.setFiles(path.resolve(`${CORPUS}/simple-3p.pdf`));
  await page.locator('[data-status]').filter({ hasText: 'simple-3p.pdf · 3 pages' }).waitFor({ timeout: 60000 });
}
await load();
await page.getByRole('button', { name: 'Select all', exact: true }).click();
await page.getByRole('radio', { name: /Separate PDF/ }).check();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').first().waitFor();
await page.getByRole('button', { name: 'Reset tool' }).click();
await page.waitForTimeout(300);
const afterReset = {
  controlsHidden: await page.locator('[data-controls]').isHidden(),
  status: await page.locator('[data-status]').innerText(),
};
await load();
const separateChecked = await page.getByRole('radio', { name: /Separate PDF/ }).isChecked();
await page.screenshot({ path: `${SHOTS}/reset-keeps-separate-mode-1440.png` });
console.log(JSON.stringify({ afterReset, separateCheckedAfterResetAndReload: separateChecked }));
await context.close();
await browser.close();
