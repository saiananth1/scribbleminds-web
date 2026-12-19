import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
const html = await page.content();
console.log('--- controls ---');
console.log(await page.locator('input, select, button, [data-wb-run], [data-wb-meta], [data-wb-error], [data-wb-actions]').evaluateAll((els) =>
  els.map((e) => `${e.tagName.toLowerCase()} type=${e.getAttribute('type') || ''} name=${e.getAttribute('name') || ''} id=${e.id || ''} data=${JSON.stringify(Object.fromEntries([...e.attributes].filter(a => a.name.startsWith('data-')).map(a => [a.name, a.value])))} text=${(e.textContent || '').trim().slice(0, 60)} visible=${e.offsetParent !== null}`)
));
console.log('--- body text ---');
console.log((await page.locator('main').innerText().catch(() => '')).slice(0, 3000));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-extract-odd-even/app-initial.png', fullPage: true });
await browser.close();
