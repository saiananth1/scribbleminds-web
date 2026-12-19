import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const fixture = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/blank-mixed.pdf';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
page.on('requestfailed', (r) => console.log('REQFAILED:', r.url(), r.failure()?.errorText));

await page.goto(`${base}/pdf-tools/pdf-delete-blank/`, { waitUntil: 'networkidle' });
console.log('title:', await page.title());
console.log('stage before:', await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage'));
await page.setInputFiles('input[type=file][data-wb-file]', fixture);
await page.waitForSelector('form[data-wb-stage="workspace"]');
console.log('stage after file:', await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage'));
console.log('fields:', await page.locator('.wb-fields select').count(), 'selects,', await page.locator('.wb-fields input[type=text]').count(), 'texts');
await page.click('button[data-wb-run]');
await page.waitForSelector('[data-wb-actions] a[download], [data-wb-error]:not([hidden])', { timeout: 30000 });
console.log('meta:', await page.locator('[data-wb-meta]').textContent());
console.log('error:', await page.locator('[data-wb-error]').textContent());
const link = page.locator('[data-wb-actions] a[download]');
console.log('download link:', await link.count() ? await link.getAttribute('download') : 'none');
const b64 = await page.evaluate(async () => {
  const a = document.querySelector('[data-wb-actions] a[download]');
  if (!a) return null;
  const blob = await (await fetch(a.href)).blob();
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
});
console.log('bytes:', b64 ? Buffer.from(b64, 'base64').length : 0);
await browser.close();
