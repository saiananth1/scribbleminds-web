import { chromium } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (!['debug', 'log', 'info'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

const run = async (fixture, shot) => {
  await page.goto('http://127.0.0.1:4361/app/pdf-page-counter/', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(fixture);
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() || document.querySelector('[data-wb-error]')?.textContent?.trim());
  await page.waitForTimeout(1200);
  const state = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const meta = q('[data-wb-meta]');
    const err = q('[data-wb-error]');
    const table = q('.wb-table');
    return {
      meta: meta && !meta.hidden ? meta.textContent.trim() : '',
      error: err && !err.hidden ? err.textContent.trim() : '',
      rows: table ? [...table.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())) : [],
      previewPages: [...document.querySelectorAll('.preview-pages canvas')].length,
    };
  });
  console.log(shot, JSON.stringify(state));
  await page.screenshot({ path: `/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/${shot}.png`, fullPage: true });
};

await run('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/rotated.pdf', 'rotated-result');
await run('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/multi-feature.pdf', 'multi-feature-result');
console.log('logs:', logs);
await browser.close();
