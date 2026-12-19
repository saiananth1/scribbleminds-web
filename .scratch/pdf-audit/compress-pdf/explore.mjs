import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => logs.push(`console.${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/compress-pdf/`, { waitUntil: 'networkidle' });

async function dump(label) {
  console.log(`\n===== ${label} =====`);
  const data = await page.evaluate(() => {
    const visible = (el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0;
    };
    const controls = [...document.querySelectorAll('button, a, input, select, textarea, [role="radio"], [role="menuitem"]')]
      .filter(visible)
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || el.getAttribute('role') || '',
        name: el.getAttribute('name') || '',
        value: el.value ?? '',
        text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90),
        disabled: el.disabled ?? false,
        checked: el.checked,
      }));
    const status = [...document.querySelectorAll('[role="status"], [role="alert"], [data-group-error], [data-option-error]')]
      .filter(visible)
      .map((el) => `${el.getAttribute('role') || el.className}: ${el.textContent.replace(/\s+/g, ' ').trim().slice(0, 300)}`);
    const estimate = document.querySelector('[data-compress-estimate]');
    return {
      controls,
      status,
      estimate: estimate ? { hidden: estimate.hidden, text: estimate.textContent.replace(/\s+/g, ' ').trim(), busy: estimate.getAttribute('aria-busy') } : null,
      bodyText: document.body.innerText.replace(/\n{2,}/g, '\n').slice(0, 2500),
    };
  });
  console.log(JSON.stringify(data, null, 2));
}

await dump('initial');
await page.setInputFiles('input[data-file]', '.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(4000);
await dump('after simple-3p selected');
await page.screenshot({ path: '.scratch/pdf-audit/compress-pdf/explore-simple3p.png', fullPage: true });

console.log('\n===== logs =====');
console.log(logs.join('\n') || '(none)');
await browser.close();
