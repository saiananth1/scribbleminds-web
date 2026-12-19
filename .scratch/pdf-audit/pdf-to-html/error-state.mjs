import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
// error first
await page.locator('input[type="file"]').setInputFiles(corpus + '/corrupt.pdf');
await page.getByRole('button', { name: /Convert to HTML/i }).first().waitFor({ state: 'visible', timeout: 15000 });
await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
await page.locator('[data-wb-error]').waitFor({ state: 'visible', timeout: 15000 });
console.log('error visible, text:', JSON.stringify((await page.locator('[data-wb-error]').innerText()).trim()));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-to-html/error-corrupt.png' });
// then good file
await page.locator('input[type="file"]').setInputFiles(corpus + '/one-page.pdf');
await page.waitForTimeout(1000);
await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 20000 });
await page.waitForTimeout(600);
const errState = await page.evaluate(() => {
  const e = document.querySelector('[data-wb-error]');
  const cs = e ? getComputedStyle(e) : null;
  return { hidden: e?.hidden ?? null, display: cs?.display ?? null, text: e?.textContent?.trim() ?? null };
});
console.log('after recovery error element:', JSON.stringify(errState));
console.log('main excerpt:', (await page.locator('main').innerText()).slice(0, 700).replace(/\n+/g, ' | '));
// result then corrupt
await page.locator('input[type="file"]').setInputFiles(corpus + '/corrupt.pdf');
await page.waitForTimeout(800);
const btns = await page.getByRole('button', { name: /Convert to HTML/i });
console.log('convert count after second upload:', await btns.count());
if (await btns.count()) {
  await btns.first().click();
  await page.waitForTimeout(1500);
  console.log('error after result-then-corrupt:', JSON.stringify(await page.locator('[data-wb-error]').innerText().catch(() => '')));
  console.log('output still there:', (await page.locator('[data-wb-output]').innerText().catch(() => '')).length);
}
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
