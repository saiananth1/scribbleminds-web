import { webkit } from 'playwright';
import { readFile } from 'node:fs/promises';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const browser = await webkit.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => { const t = r.failure()?.errorText; if (t !== 'net::ERR_ABORTED' && !/cancelled/i.test(t ?? '')) logs.push(`requestfailed: ${r.url()} ${t}`); });

await page.goto(base + '/app/pdf-screenshot/', { waitUntil: 'networkidle' });
let seq = 0;
async function run(file, values) {
  seq += 1;
  await page.setInputFiles('#wb-pdf-screenshot-file', `${corpus}/${file}`);
  const all = { page: 1, scale: 2, x: 0, y: 0, width: 100, height: 100, ...values };
  for (const [k, v] of Object.entries(all)) await page.fill(`#wb-pdf-screenshot-${k}`, String(v));
  await page.click('[data-wb-run]');
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const err = document.querySelector('[data-wb-error]');
    return (meta && !meta.hidden) || (err && !err.hidden);
  }, { timeout: 90000 });
  const err = await page.$eval('[data-wb-error]', (e) => (e.hidden ? '' : e.textContent.trim()));
  const meta = await page.$eval('[data-wb-meta]', (e) => (e.hidden ? '' : e.textContent.trim()));
  let png = null;
  const link = page.locator('[data-wb-actions] a[download]').first();
  if (await link.count()) {
    const dp = page.waitForEvent('download', { timeout: 60000 });
    await link.click();
    const dl = await dp;
    const p = `${outDir}/webkit-${seq}-${dl.suggestedFilename()}`;
    await dl.saveAs(p);
    png = { ...pngSize(await readFile(p)), path: p };
  }
  return { file, all, err, meta, png };
}

const out = [];
out.push(await run('rotated.pdf', { page: 2, x: 10, y: 20, width: 40, height: 30 }));
out.push(await run('one-page.pdf', { scale: 4 }));
out.push(await run('scanned.pdf', {}));
out.push(await run('simple-3p.pdf', { page: 3, x: 25, y: 25, width: 25, height: 25, scale: 3 }));
for (const r of out) console.log(JSON.stringify(r));
console.log('logs:', logs);
await browser.close();
