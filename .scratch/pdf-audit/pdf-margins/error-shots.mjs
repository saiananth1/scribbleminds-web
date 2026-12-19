import { chromium } from 'playwright';
const OUT = '.scratch/pdf-audit/pdf-margins/out';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function shot(file, name) {
  await page.goto('http://127.0.0.1:4361/app/pdf-margins/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.locator('input[name=margin]').fill('10');
  await page.locator('[data-wb-run]:visible').first().click();
  await page.waitForFunction(() => (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden && document.querySelector('[data-wb-error]').textContent.trim()) || document.querySelector('a[download]'), { timeout: 120000 });
  await page.waitForTimeout(300);
  console.log(name, '=>', JSON.stringify(await page.locator('[data-wb-error]:visible').innerText().catch(() => '')), JSON.stringify(await page.locator('[data-wb-meta]').first().innerText().catch(() => '')));
  await page.screenshot({ path: `${OUT}/${name}.png` });
}
await shot('.scratch/pdf-edge-corpus/files/blank-mixed.pdf', 'bug-blank-pages');
await shot('.scratch/pdf-edge-corpus/files/protected.pdf', 'bug-protected');
await shot(`${OUT}/simple-3p-restricted.pdf`, 'bug-restricted');
await browser.close();
