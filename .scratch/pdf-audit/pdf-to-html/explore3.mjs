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
await page.locator('input[type="file"]').setInputFiles(corpus + '/simple-3p.pdf');
await page.waitForTimeout(1200);
console.log('AFTER UPLOAD MAIN:\n' + (await page.locator('main').innerText()).slice(0, 1500));
console.log('\nBUTTONS:', JSON.stringify(await page.locator('main button').allInnerTexts()));
console.log('data attrs:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-wb-output],[data-wb-error],[data-wb-file],[data-wb-result],[data-wb-download]')].map((el) => el.tagName + ' ' + [...el.attributes].map((a) => a.name + '=' + a.value).join(' ').slice(0, 200)))));
const primary = page.getByRole('button', { name: /PDF To HTML/i });
console.log('primary count:', await primary.count(), await primary.allInnerTexts());
if (await primary.count()) {
  await primary.first().click();
  await page.waitForTimeout(2500);
  console.log('\nAFTER RUN MAIN:\n' + (await page.locator('main').innerText()).slice(0, 2000));
  console.log('\nOUTPUT text:', (await page.locator('[data-wb-output]').innerText().catch((e) => 'ERR ' + e.message)).slice(0, 500));
  console.log('\nbuttons after:', JSON.stringify(await page.locator('main button').allInnerTexts()));
  console.log('anchors download:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('a[download], a[href^="blob:"]')].map((a) => ({ text: a.innerText.trim().slice(0, 60), download: a.getAttribute('download'), href: a.getAttribute('href').slice(0, 30) })))));
}
console.log('\nLOGS:', logs.length ? logs.join('\n') : '(none)');
await page.screenshot({ path: '.scratch/pdf-audit/pdf-to-html/after-run.png', fullPage: true });
await browser.close();
