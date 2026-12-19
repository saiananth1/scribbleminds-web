import { webkit, devices } from 'playwright';
const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
page.on('console', m => { if (/SET|ZOOM/.test(m.text())) console.log(m.text().slice(0, 300)); });
await page.addInitScript(() => {
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (String(key).includes('preview-zoom')) console.log('SET ' + key + '=' + value + ' :: ' + new Error().stack?.split('\n').slice(2, 6).join(' | '));
    return set.call(this, key, value);
  };
  try { sessionStorage.removeItem('preview-zoom:pdf-header-footer'); } catch {}
});
await page.goto('http://127.0.0.1:4361/app/pdf-header-footer/');
await page.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(4000);
console.log('label:', await page.locator('[data-zoom-label]').innerText(), 'stored:', await page.evaluate(() => sessionStorage.getItem('preview-zoom:pdf-header-footer')));
await browser.close();
