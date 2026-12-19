// Probe after loading simple-3p.pdf: controls, rows, status.
import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() !== 'debug') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:4361/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await page.waitForTimeout(800);

const state = await page.evaluate(() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const describe = (el) => ({
    tag: el.tagName.toLowerCase(),
    text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60),
    attrs: Object.fromEntries([...el.attributes].filter((a) => ['type', 'data-run', 'data-select-all', 'data-select-none', 'data-choose', 'data-clear', 'aria-label', 'role', 'disabled', 'hidden', 'checked', 'aria-current'].includes(a.name)).map((a) => [a.name, a.value])),
    visible: visible(el),
  });
  return {
    buttons: [...document.querySelectorAll('button')].filter(visible).map(describe),
    checkboxes: [...document.querySelectorAll('input[type=checkbox]')].map(describe),
    rows: [...document.querySelectorAll('[data-list] li')].map((li) => li.textContent.trim().replace(/\s+/g, ' ')),
    previewDrawerHidden: document.querySelector('[data-preview-drawer]')?.hidden,
    status: document.querySelector('[data-status]')?.textContent,
    errorText: document.querySelector('[data-error]')?.textContent,
    resultsHidden: document.querySelector('[data-results]')?.hidden,
  };
});
console.log(JSON.stringify(state, null, 1));
console.log('LOGS', logs);
await browser.close();
