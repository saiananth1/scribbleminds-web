import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const log = (...a) => console.log(...a);
await page.goto('https://cloudconvert.com/gif-to-avif', { waitUntil: 'networkidle', timeout: 45000 }).catch(e => log('GOTO:', String(e).slice(0,150)));
await page.locator('input[type="file"]').first().setInputFiles('tests/fixtures/image-tools/rgba.gif');
await page.waitForTimeout(3000);
await page.evaluate(() => { [...document.querySelectorAll('#app button')].find(x => x.textContent.trim() === 'Options')?.click(); });
await page.waitForTimeout(2000);
await page.screenshot({ path: '.scratch/workflow-audits/gif-to-avif/cc-03-options.png' });
// click Image tab
await page.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Image')?.click(); });
await page.waitForTimeout(1500);
await page.screenshot({ path: '.scratch/workflow-audits/gif-to-avif/cc-03b-options-image-tab.png' });
const dump = await page.evaluate(() => {
  const out = [];
  document.querySelectorAll('body label, body input, body select, [role="dialog"] button').forEach(e => {
    if (e.closest('#app') && !e.closest('[role="dialog"]')) return;
    const t = (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    out.push(`${e.tagName.toLowerCase()}[type=${e.type || '-'} value=${(e.value ?? '').toString().slice(0,40)}] ${JSON.stringify(t)}`);
  });
  return [...new Set(out)].slice(0, 60);
});
log('IMAGE TAB DUMP:\n' + dump.join('\n'));
await browser.close();
log('DONE');
