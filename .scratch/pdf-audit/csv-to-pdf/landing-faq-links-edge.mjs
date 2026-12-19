import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.goto(`${base}/pdf-tools/csv-to-pdf/`, { waitUntil: 'networkidle' });
// FAQ details
const details = page.locator('main details');
const n = await details.count();
for (let i = 0; i < n; i++) {
  const d = details.nth(i);
  if (!(await d.isVisible().catch(() => false))) continue;
  const summary = (await d.locator('summary').first().innerText()).trim().slice(0, 60);
  const before = await d.getAttribute('open');
  await d.locator('summary').first().click();
  await page.waitForTimeout(120);
  const after = await d.getAttribute('open');
  await d.locator('summary').first().click();
  await page.waitForTimeout(100);
  const closed = await d.getAttribute('open');
  console.log(`faq "${summary}": open ${before !== null} -> ${after !== null} -> ${closed !== null}`);
}
// link status
const hrefs = [...new Set(await page.evaluate(() => [...document.querySelectorAll('main a[href^="/"]')].map((a) => a.getAttribute('href'))))];
for (const href of hrefs) {
  const res = await page.request.get(base + href);
  const status = res.status();
  const finalUrl = res.url();
  console.log(`link ${href} -> ${status}${finalUrl.includes('404') ? ' FINAL ' + finalUrl : ''}`);
}
// edge files on app
await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
await writeFile(`${scratch}/fixtures/whitespace.csv`, '   \n\n\t\n');
await writeFile(`${scratch}/fixtures/UPPER.CSV`, 'a,b\n1,2\n');
async function choose(name, path, mime = 'text/csv') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Choose CSV|Upload again/ }).first().click();
  await (await picker).setFiles({ name, mimeType: mime, buffer: await (await import('node:fs/promises')).readFile(path) });
  await page.waitForTimeout(800);
}
await choose('UPPER.CSV', `${scratch}/fixtures/UPPER.CSV`);
console.log('UPPER.CSV accepted:', JSON.stringify((await page.evaluate(() => document.querySelector('main')?.innerText))?.split('\n').filter(Boolean).slice(0, 12)));
await choose('whitespace.csv', `${scratch}/fixtures/whitespace.csv`);
const convert = page.getByRole('button', { name: 'Convert CSV to PDF', exact: true });
console.log('whitespace convert visible:', await convert.isVisible().catch(() => false));
if (await convert.isVisible().catch(() => false)) {
  await convert.click();
  await page.waitForTimeout(2000);
  console.log('whitespace result:', JSON.stringify((await page.evaluate(() => document.querySelector('main')?.innerText))?.split('\n').filter(Boolean).slice(0, 14)));
}
console.log('ERRORS:', errors.length ? errors.join(' | ') : 'none');
await context.close();
await browser.close();
