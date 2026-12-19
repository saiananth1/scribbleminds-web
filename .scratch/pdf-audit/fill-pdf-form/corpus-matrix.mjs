import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const corpus = path.join(root, '.scratch/pdf-edge-corpus/files');
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const route = process.argv[2] === 'app' ? '/app/fill-pdf-form/' : '/pdf-tools/fill-pdf-form/';

// oversized fixture: valid PDF padded past 10 MB
const oversized = path.join(scratch, 'oversized.pdf');
if (!fs.existsSync(oversized)) {
  const baseBytes = fs.readFileSync(path.join(corpus, 'acroform.pdf'));
  fs.writeFileSync(oversized, Buffer.concat([baseBytes, Buffer.alloc(10 * 1024 * 1024 + 1, 0x20)]));
}

const files = [...fs.readdirSync(corpus).sort(), 'oversized.pdf'];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(route + ' console: ' + m.text()); });
page.on('pageerror', (e) => logs.push(route + ' pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push(route + ' requestfailed: ' + r.url() + ' ' + r.failure()?.errorText));

const results = [];
for (const name of files) {
  const filePath = name === 'oversized.pdf' ? oversized : path.join(corpus, name);
  await page.goto(base + route, { waitUntil: 'networkidle' });
  const chooser = page.locator('[data-picker]');
  await chooser.setInputFiles(filePath);
  let outcome;
  try {
    await page.waitForFunction(() => {
      const ws = document.querySelector('[data-workspace]');
      const err = document.querySelector('[data-pick-error], [data-error]');
      return (ws && !ws.hidden) || (err && err.textContent.trim());
    }, null, { timeout: 20000 });
    const visible = await page.locator('[data-workspace]').isVisible();
    const err = (await page.locator('[data-pick-error]').textContent()).trim() || (await page.locator('[data-error]').textContent()).trim();
    const fieldCount = visible ? await page.locator('[data-fields] .fill-control').count() : 0;
    const skipped = visible ? (await page.locator('[data-skipped]').textContent()).trim() : '';
    outcome = visible ? { accepted: true, fieldCount, skipped } : { accepted: false, error: err };
  } catch {
    outcome = { accepted: false, error: 'TIMEOUT waiting for outcome' };
  }
  results.push({ file: name, ...outcome });
  console.log(name, '->', JSON.stringify(outcome));
}
fs.writeFileSync(path.join(scratch, `corpus-matrix${route.includes('/app/') ? '-app' : ''}.json`), JSON.stringify({ results, logs }, null, 2));
console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
