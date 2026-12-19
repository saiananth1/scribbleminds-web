import { webkit } from 'playwright';
import { writeFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-delete-blank';

const b = await webkit.launch();
const page = await b.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const consoleErrors = [];
const pageErrors = [];
const failed = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') failed.push(`${r.url()} ${r.failure()?.errorText}`); });

async function overflow(label) {
  const m = await page.evaluate(() => {
    const vw = innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 1) {
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden' || s.display === 'none' || s.position === 'fixed') continue;
        offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')} right=${Math.round(r.right)}`);
      }
    }
    return { overflow: document.documentElement.scrollWidth - vw, offenders: offenders.slice(0, 6) };
  });
  console.log(label, JSON.stringify(m));
  if (m.overflow > 1 || m.offenders.length) await page.screenshot({ path: `${OUT}/webkit-overflow-${label}.png` });
}

await page.goto(`${BASE}/pdf-tools/pdf-delete-blank/`, { waitUntil: 'networkidle' });
await overflow('landing');
await page.setInputFiles('input[type=file][data-wb-file]', `${CORPUS}/blank-mixed.pdf`);
await page.waitForSelector('form[data-wb-stage="workspace"]');
await page.click('button[data-wb-run]');
await page.waitForSelector('[data-wb-actions] a[download], [data-wb-error]:not([hidden])', { timeout: 60000 });
console.log('meta:', JSON.stringify(await page.locator('[data-wb-meta]').textContent()));
console.log('error:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));
await overflow('workspace-result');
const b64 = await page.evaluate(async () => {
  const a = document.querySelector('[data-wb-actions] a[download]');
  if (!a) return null;
  const blob = await (await fetch(a.href)).blob();
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return String(dataUrl).split(',')[1];
});
if (b64) await writeFile(`${OUT}/webkit-blank-mixed.pdf`, Buffer.from(b64, 'base64'));
await page.screenshot({ path: `${OUT}/webkit-mobile-result.png`, fullPage: true });

await page.goto(`${BASE}/app/pdf-delete-blank/`, { waitUntil: 'networkidle' });
await overflow('app-empty');
await page.setInputFiles('input[type=file][data-wb-file]', `${CORPUS}/twelve-pages.pdf`);
await page.selectOption('select[name="mode"]', 'ranges');
await page.fill('input[name="pages"]', '2,4-5');
await page.click('button[data-wb-run]');
await page.waitForSelector('[data-wb-actions] a[download], [data-wb-error]:not([hidden])', { timeout: 60000 });
console.log('app meta:', JSON.stringify(await page.locator('[data-wb-meta]').textContent()));
await overflow('app-result');

console.log('console errors:', JSON.stringify(consoleErrors));
console.log('page errors:', JSON.stringify(pageErrors));
console.log('failed requests:', JSON.stringify(failed));
await b.close();
