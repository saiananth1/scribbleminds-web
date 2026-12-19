import { chromium } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const FIXTURES = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (!['debug', 'log', 'info'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

const listControls = async (label) => {
  console.log(`\n--- controls (${label}) ---`);
  const items = await page.evaluate(() => {
    const els = [...document.querySelectorAll('button, a, input, select, textarea, [role=button], [tabindex]')];
    return els.filter((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    }).map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type') || '',
      text: (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      cls: String(el.className).slice(0, 80),
      disabled: el.disabled || false,
      id: el.id || '',
    }));
  });
  for (const i of items) console.log(JSON.stringify(i));
};

await page.goto(`${BASE}/app/pdf-page-counter/`, { waitUntil: 'networkidle' });
await listControls('app empty');

await page.locator('input[type=file]').first().setInputFiles(path.join(FIXTURES, 'simple-3p.pdf'));
await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent?.trim());
await page.waitForTimeout(800);
await listControls('app workspace after simple-3p');
console.log('meta:', await page.locator('[data-wb-meta]').innerText());

console.log('\nlogs so far:', logs);
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/controls-app-workspace.png', fullPage: true });
await browser.close();
