import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFNumber, rgb } from 'pdf-lib';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';
const fixDir = `${outDir}/fixtures`;
await mkdir(fixDir, { recursive: true });

// CropBox smaller than MediaBox
{
  const doc = await PDFDocument.create();
  const p = doc.addPage([612, 792]);
  p.drawRectangle({ x: 50, y: 50, width: 100, height: 100, color: rgb(1, 0, 0) });
  p.setCropBox(50, 50, 100, 100);
  await writeFile(`${fixDir}/cropbox.pdf`, await doc.save());
}
// UserUnit = 2 on a 100x100 page
{
  const doc = await PDFDocument.create();
  const p = doc.addPage([100, 100]);
  p.node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
  p.drawRectangle({ x: 0, y: 0, width: 50, height: 50, color: rgb(0, 0, 1) });
  await writeFile(`${fixDir}/userunit.pdf`, await doc.save());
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
  }, { timeout: 60000 });
  const err = await page.$eval('[data-wb-error]', (e) => (e.hidden ? '' : e.textContent.trim()));
  const meta = await page.$eval('[data-wb-meta]', (e) => (e.hidden ? '' : e.textContent.trim()));
  let png = null;
  const link = page.locator('[data-wb-actions] a[download]').first();
  if (await link.count()) {
    const dp = page.waitForEvent('download', { timeout: 60000 });
    await link.click();
    const dl = await dp;
    const p = `${outDir}/geom-${seq}-${dl.suggestedFilename()}`;
    await dl.saveAs(p);
    png = pngSize(await readFile(p));
  }
  console.log(`${label}: error="${err}" meta="${meta}" png=${png ? `${png.width}x${png.height}` : '-'}`);
}

await run('cropbox-full', `${fixDir}/cropbox.pdf`);
await run('cropbox-region', `${fixDir}/cropbox.pdf`, { x: 10, y: 10, width: 50, height: 50 });
await run('userunit-full', `${fixDir}/userunit.pdf`, { scale: 1 });
console.log('logs:', logs);
await browser.close();
