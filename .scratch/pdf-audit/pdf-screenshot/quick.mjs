import { chromium } from 'playwright';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(base + '/app/pdf-screenshot/', { waitUntil: 'networkidle' });
await page.setInputFiles('#wb-pdf-screenshot-file', `${corpus}/simple-3p.pdf`);
await page.click('[data-wb-run]');
try {
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const err = document.querySelector('[data-wb-error]');
    return (meta && !meta.hidden) || (err && !err.hidden);
  }, { timeout: 30000 });
} catch { console.log('timeout waiting for result'); }
console.log('meta', await page.textContent('[data-wb-meta]'));
console.log('meta hidden?', await page.$eval('[data-wb-meta]', e => e.hidden));
console.log('error', await page.textContent('[data-wb-error]'));
console.log('status', await page.textContent('[data-wb-status]'));
console.log('actions html', (await page.innerHTML('[data-wb-actions]')).slice(0, 500));
console.log('output html', (await page.innerHTML('[data-wb-output]')).slice(0, 500));
console.log('logs', logs);
const link = page.locator('[data-wb-actions] a[download]');
console.log('download links', await link.count());
if (await link.count()) {
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
  await link.first().click();
  const dl = await downloadPromise;
  console.log('download', dl.suggestedFilename());
  await dl.saveAs(`${outDir}/quick-${dl.suggestedFilename()}`);
}
await page.screenshot({ path: `${outDir}/quick.png`, fullPage: true });
await browser.close();
