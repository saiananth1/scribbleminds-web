// Quick structural probe of /app/delete-pdf-pages/.
import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => logs.push(`console.${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:4361/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
console.log('TITLE', await page.title());
const controls = await page.evaluate(() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const describe = (el) => ({
    tag: el.tagName.toLowerCase(),
    text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
    attrs: Object.fromEntries([...el.attributes].filter((a) => ['type', 'data-run', 'data-select-all', 'data-select-none', 'data-choose', 'data-clear', 'aria-label', 'role', 'disabled', 'hidden'].includes(a.name)).map((a) => [a.name, a.value])),
    visible: visible(el),
  });
  return {
    buttons: [...document.querySelectorAll('button')].map(describe),
    inputs: [...document.querySelectorAll('input')].map(describe),
    selects: [...document.querySelectorAll('select')].map(describe),
    links: [...document.querySelectorAll('a')].filter(visible).map(describe).slice(0, 20),
    workspace: !!document.querySelector('[data-pdf-workspace]'),
    appShell: document.body.className,
    status: document.querySelector('[data-status]')?.textContent,
    errorText: document.querySelector('[data-error]')?.textContent,
  };
});
console.log(JSON.stringify(controls, null, 1));
console.log('LOGS', logs);
await browser.close();
