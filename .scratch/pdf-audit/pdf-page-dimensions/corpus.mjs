import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const files = ['simple-3p.pdf','mixed-sizes.pdf','rotated.pdf','images.pdf','tables.pdf','acroform.pdf','attachment.pdf','scanned.pdf','one-page.pdf','twelve-pages.pdf','sixty-pages.pdf','blank-mixed.pdf','corrupt.pdf','zero-byte.pdf','not-a-pdf.pdf','protected.pdf'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

async function runRoute(path) {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  console.log('\n########## ROUTE ' + path + ' ##########');
  for (const name of files) {
    const before = logs.length;
    await page.locator('[data-wb-file]').setInputFiles(corpus + '/' + name);
    await page.waitForTimeout(name === 'sixty-pages.pdf' ? 4000 : 1800);
    const mainText = await page.locator('main').innerText();
    const tables = await page.locator('main table').evaluateAll((tables) => tables.map((t) => [...t.rows].map((r) => [...r.cells].map((c) => c.textContent.trim()))));
    const errText = await page.locator('[role="alert"], .wb-error, .error, [data-wb-error]').allInnerTexts().catch(() => []);
    console.log(`\n--- ${name} ---`);
    console.log('tables:', JSON.stringify(tables));
    console.log('alerts:', JSON.stringify(errText.filter(Boolean)));
    if (!tables.length) console.log('main excerpt:', mainText.replace(/\n+/g, ' | ').slice(0, 500));
    if (logs.length > before) console.log('NEW LOGS:', logs.slice(before).join(' || '));
    // reset using Upload again if present
    const again = page.getByRole('button', { name: 'Upload again' });
    if (await again.count()) {
      await again.click();
      await page.waitForTimeout(400);
    }
  }
}

await runRoute('/app/pdf-page-dimensions/');
await runRoute('/pdf-tools/pdf-page-dimensions/');
console.log('\nALL LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
