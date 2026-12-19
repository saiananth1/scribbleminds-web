import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, rgb } from 'pdf-lib';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';
const fixDir = `${outDir}/fixtures`;
await mkdir(fixDir, { recursive: true });

// 101-page PDF
{
  const doc = await PDFDocument.create();
  for (let i = 0; i < 101; i += 1) doc.addPage([300, 400]).drawText(`Page ${i + 1}`, { x: 20, y: 380, size: 12 });
  await writeFile(`${fixDir}/hundred-one-pages.pdf`, await doc.save());
}
// zero-size page
{
  const doc = await PDFDocument.create();
  const p = doc.addPage([1, 1]);
  p.setMediaBox(0, 0, 0, 0);
  await writeFile(`${fixDir}/zero-size-page.pdf`, await doc.save());
}
// huge page 20000x20000
{
  const doc = await PDFDocument.create();
  const p = doc.addPage([20000, 20000]);
  p.drawRectangle({ x: 0, y: 0, width: 10000, height: 10000, color: rgb(0.9, 0.2, 0.2) });
  await writeFile(`${fixDir}/huge-page.pdf`, await doc.save());
}

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
await page.goto(base + '/app/pdf-screenshot/', { waitUntil: 'networkidle' });

let seq = 0;
async function run(label, filePath, values = {}) {
  seq += 1;
  await page.setInputFiles('#wb-pdf-screenshot-file', filePath);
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
    const p = `${outDir}/edge-${seq}-${dl.suggestedFilename()}`;
    await dl.saveAs(p);
    png = pngSize(await readFile(p));
  }
  console.log(`${label}: values=${JSON.stringify(all)} error="${err}" meta="${meta}" png=${png ? `${png.width}x${png.height}` : '-'}`);
  return { label, err, meta, png, logs: [...logs] };
}

const out = [];
out.push(await run('101-pages', `${fixDir}/hundred-one-pages.pdf`));
out.push(await run('zero-size-page', `${fixDir}/zero-size-page.pdf`));
out.push(await run('huge-page-scale4', `${fixDir}/huge-page.pdf`, { scale: 4 }));
out.push(await run('huge-page-region', `${fixDir}/huge-page.pdf`, { scale: 1, x: 40, y: 40, width: 20, height: 20 }));
out.push(await run('simple-3p-page999', `${corpus}/simple-3p.pdf`, { page: 999 }));
out.push(await run('simple-3p-page0', `${corpus}/simple-3p.pdf`, { page: 0 }));
out.push(await run('simple-3p-page2.6', `${corpus}/simple-3p.pdf`, { page: 2.6 }));
out.push(await run('simple-3p-pagehalf', `${corpus}/simple-3p.pdf`, { page: 1.5 }));
console.log('logs:', logs);
await writeFile(`${outDir}/edge-results.json`, JSON.stringify(out, null, 2));
await browser.close();
