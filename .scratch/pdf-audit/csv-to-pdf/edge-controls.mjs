import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });

// preview scroll container after wide file
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'wide-200.csv', mimeType: 'text/csv', buffer: await readFile(`${corpus}/wide-200.csv`) });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
const scroll = await page.evaluate(() => {
  const table = document.querySelector('.csv-preview');
  if (!table) return 'no table';
  let el = table.parentElement;
  const chain = [];
  for (let i = 0; i < 5 && el; i++, el = el.parentElement) {
    const s = getComputedStyle(el);
    chain.push({ tag: el.tagName, cls: el.className, overflowX: s.overflowX, clientWidth: el.clientWidth, scrollWidth: el.scrollWidth });
  }
  return chain;
});
console.log('preview chain', JSON.stringify(scroll, null, 1));

// invalid drop: png
const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c626001000000ffff03000006000557bfabd40000000049454e44ae426082', 'hex');
const drop = async (files) => {
  const dt = await page.evaluateHandle(async ({ items }) => {
    const dt = new DataTransfer();
    for (const { b64, name, type } of items) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      dt.items.add(new File([bytes], name, { type }));
    }
    return dt;
  }, { items: files.map((f) => ({ b64: f.buffer.toString('base64'), name: f.name, type: f.type })) });
  await page.dispatchEvent('.drop-zone', 'dragenter', { dataTransfer: dt });
  await page.dispatchEvent('.drop-zone', 'drop', { dataTransfer: dt });
  await page.waitForTimeout(1200);
  console.log(await page.evaluate(() => document.querySelector('main')?.innerText.split('\n').filter(Boolean).slice(0, 14).join(' | ')));
};
// first clear current selection via start over
const so = page.getByRole('button', { name: 'Start over', exact: true });
if (await so.isVisible().catch(() => false)) await so.click();
await page.waitForTimeout(500);
console.log('--- drop png');
await drop([{ name: 'image.png', type: 'image/png', buffer: png }]);
console.log('--- drop two csv');
await drop([
  { name: 'ragged.csv', type: 'text/csv', buffer: await readFile(`${corpus}/ragged.csv`) },
  { name: 'bom.csv', type: 'text/csv', buffer: await readFile(`${corpus}/bom.csv`) },
]);
console.log('--- drop txt');
await drop([{ name: 'unicode.txt', type: 'text/plain', buffer: await readFile(`${corpus}/unicode.txt`) }]);
console.log('errors so far:', JSON.stringify(errors));

// trash control on fresh conversion
await page.reload({ waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
const picker2 = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker2).setFiles({ name: 'ragged.csv', mimeType: 'text/csv', buffer: await readFile(`${corpus}/ragged.csv`) });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
await page.locator('a[download$=".pdf"]').first().waitFor({ state: 'visible', timeout: 60000 });
const trash = page.locator('main button').filter({ has: page.locator('svg') }).last();
console.log('buttons before trash:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button')].filter((b) => b.getBoundingClientRect().width).map((b) => (b.innerText || b.getAttribute('aria-label') || '?').trim()))));
const trashBtn = page.getByRole('button', { name: /Delete|Remove|Trash/i }).first();
if (await trashBtn.count()) { await trashBtn.click(); } else { await trash.click({ force: true }); }
await page.waitForTimeout(800);
console.log('after trash main:', JSON.stringify((await page.evaluate(() => document.querySelector('main')?.innerText))?.slice(0, 300)));
console.log('errors:', JSON.stringify(errors));
await context.close();
await browser.close();
