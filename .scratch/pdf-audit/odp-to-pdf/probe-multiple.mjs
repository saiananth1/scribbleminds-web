// Reproduce the multi-select picker + "Choose at most 1 file." error with evidence.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const BASE = 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(`${BASE}/app/odp-to-pdf/`, { waitUntil: 'networkidle' });
const odp = await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/slides.odp');
const inputAttrs = await page.evaluate(() => {
  const el = document.querySelector('input[type=file]');
  return { outer: el.outerHTML, multipleProperty: el.multiple };
});
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose ODP', exact: true }).click();
const chooser = await picker;
const chooserMultiple = chooser.isMultiple();
await chooser.setFiles([
  { name: 'slides.odp', mimeType: 'application/vnd.oasis.opendocument.presentation', buffer: odp },
  { name: 'slides-copy.odp', mimeType: 'application/vnd.oasis.opendocument.presentation', buffer: odp },
]);
const groupError = (await page.locator('[data-group-error]').innerText()).trim();
await page.screenshot({ path: `${ROOT}shots/two-files-error.png`, fullPage: false });
console.log(JSON.stringify({ inputAttrs, chooserMultiple, groupError }, null, 2));
await browser.close();
