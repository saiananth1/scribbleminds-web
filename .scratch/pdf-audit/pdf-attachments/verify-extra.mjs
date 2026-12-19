import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const APP = `${BASE}/app/pdf-attachments/`;
const OUT = '.scratch/pdf-audit/pdf-attachments';
const browser = await chromium.launch();

async function run(file, viewport, label) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.setInputFiles('input[type=file]', file);
  await page.waitForTimeout(250);
  await page.click('.wb-run-btn');
  await page.waitForTimeout(2500);
  const error = await page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim()));
  const rows = await page.locator('[data-wb-output] table tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
  const links = await page.locator('a[download]').evaluateAll((as) => as.map((a) => ({ text: a.textContent.trim(), download: a.getAttribute('download'), title: a.title })));
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, body: document.body.scrollWidth }));
  const downloads = [];
  for (let i = 0; i < links.length; i += 1) {
    const link = page.locator('a[download]').nth(i);
    const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const target = `${OUT}/${label}-${i}-${dl.suggestedFilename()}`;
    await dl.saveAs(target);
    downloads.push({ suggested: dl.suggestedFilename(), target, size: (await fs.stat(target)).size, head: (await fs.readFile(target)).subarray(0, 10).toString('latin1') });
  }
  const shot = `${OUT}/${label}.png`;
  await page.screenshot({ path: shot, fullPage: true });
  console.log(label, JSON.stringify({ error, rows, links, downloads, logs, overflow, shot }, null, 1));
  await page.close();
}

await run(`${OUT}/simple-attachment.pdf`, { width: 1440, height: 1000 }, 'simple-desktop');
await run(`${OUT}/simple-attachment.pdf`, { width: 390, height: 844 }, 'simple-mobile');
await run(`${OUT}/long-name-attachment.pdf`, { width: 390, height: 844 }, 'longname-mobile');
await run(`${OUT}/long-name-attachment.pdf`, { width: 1440, height: 1000 }, 'longname-desktop');
await run('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/rich.html', { width: 1440, height: 1000 }, 'rich-html');

// app-reset-btn inspection
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(APP, { waitUntil: 'networkidle' });
const reset = page.locator('.app-reset-btn').first();
console.log('reset HTML:', await reset.evaluate((el) => el.outerHTML.slice(0, 500)));
console.log('reset visible:', await reset.isVisible(), 'name:', await reset.getAttribute('aria-label'), await reset.textContent());
await page.setInputFiles('input[type=file]', `${OUT}/simple-attachment.pdf`);
await page.waitForTimeout(2500);
await reset.click().catch((e) => console.log('reset click failed', e.message.split('\n')[0]));
await page.waitForTimeout(800);
console.log('after reset main:', JSON.stringify((await page.locator('main').innerText()).slice(0, 400)));
await page.close();
await browser.close();
