import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const log = (...a) => console.log(...a);
await page.goto('https://cloudconvert.com/gif-to-avif', { waitUntil: 'networkidle', timeout: 45000 }).catch(e => log('GOTO:', String(e).slice(0,150)));
await page.locator('input[type="file"]').first().setInputFiles('tests/fixtures/image-tools/rgba.gif');
await page.waitForTimeout(3000);
await page.evaluate(() => {
  const b = [...document.querySelectorAll('#app button')].find(x => x.textContent.trim() === 'Options');
  if (b) b.click();
});
await page.waitForTimeout(2000);
// dump all inputs/selects/buttons visible now with labels
const dump = await page.evaluate(() => {
  const out = [];
  document.querySelectorAll('[role="dialog"], [data-state="open"], .popover, #app form').forEach(root => {
    root.querySelectorAll('label, input, select, button').forEach(e => {
      const t = (e.textContent || e.getAttribute?.('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 100);
      out.push(`${e.tagName.toLowerCase()}[type=${e.type || '-'} name=${e.name || '-'} value=${(e.value ?? '').toString().slice(0,40)}] ${JSON.stringify(t)}`);
    });
  });
  return [...new Set(out)].slice(0, 60);
});
log('OPTIONS DUMP:\n' + dump.join('\n'));
await browser.close();
log('DONE');
