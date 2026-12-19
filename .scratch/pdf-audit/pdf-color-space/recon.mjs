import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-color-space';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
await page.goto(`${BASE}/app/pdf-color-space/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

const controls = await page.evaluate(() => {
  const out = [];
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    return { tag: el.tagName, id: el.id, cls: el.className?.toString?.().slice(0, 120), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120), type: el.getAttribute('type'), name: el.getAttribute('name'), hidden: el.hidden, visible: r.width > 0 && r.height > 0 };
  };
  document.querySelectorAll('button, input, select, textarea, a[download], [role=button]').forEach((el) => out.push(seen(el)));
  return out;
});
console.log('CONTROLS', JSON.stringify(controls, null, 2));
console.log('BODY', JSON.stringify((await page.locator('main').innerText()).slice(0, 1500)));
console.log('LOGS', JSON.stringify(logs));
console.log('OVERFLOW', JSON.stringify(await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))));
await page.screenshot({ path: `${OUT}/recon-app-desktop.png`, fullPage: true });

const landing = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await landing.goto(`${BASE}/pdf-tools/pdf-color-space/`, { waitUntil: 'networkidle' });
console.log('LANDING TITLE', JSON.stringify(await landing.title()));
console.log('LANDING H1', JSON.stringify(await landing.locator('h1').first().textContent()));
console.log('LANDING OVERFLOW', JSON.stringify(await landing.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))));
await landing.screenshot({ path: `${OUT}/recon-landing-desktop.png`, fullPage: true });

await browser.close();
