import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/flatten-pdf';
const FIX = path.join(OUT, 'fixtures');
const DL = path.join(OUT, 'downloads');
const results = [];
const rec = (r) => { results.push(r); console.log(JSON.stringify(r)); };

// 30-page fixture
const thirty = await PDFDocument.create();
const font = await thirty.embedFont(StandardFonts.Helvetica);
for (let i = 0; i < 30; i++) {
  const p = thirty.addPage([300, 400]);
  p.drawText(`Page ${i + 1}`, { x: 20, y: 360, size: 14, font });
}
fs.writeFileSync(path.join(FIX, 'thirty-pages.pdf'), await thirty.save());

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const issues = [];
page.on('pageerror', (e) => issues.push({ kind: 'pageerror', text: String(e) }));
page.on('console', (m) => { if (m.type() === 'error') issues.push({ kind: 'console', text: m.text() }); });
page.on('requestfailed', (r) => issues.push({ kind: 'requestfailed', text: `${r.url()} ${r.failure()?.errorText}` }));

// 30 pages accepted in image mode
await page.goto(BASE + '/app/flatten-pdf/');
await page.setInputFiles('input[data-file]', path.join(FIX, 'thirty-pages.pdf'));
await page.locator('input[name=mode][value=image]').check({ force: true });
await page.locator('button[data-run]').click();
await page.locator('[data-results]').waitFor({ state: 'visible', timeout: 120000 });
rec({ check: '30-pages-image', note: (await page.locator('.result-note').first().textContent())?.trim(), issues });

// 31 pages rejected
const thirtyOne = await PDFDocument.create();
for (let i = 0; i < 31; i++) thirtyOne.addPage([300, 400]);
fs.writeFileSync(path.join(FIX, 'thirty-one-pages.pdf'), await thirtyOne.save());
await page.goto(BASE + '/app/flatten-pdf/');
await page.setInputFiles('input[data-file]', path.join(FIX, 'thirty-one-pages.pdf'));
await page.locator('input[name=mode][value=image]').check({ force: true });
await page.locator('button[data-run]').click();
await page.locator('[data-error]').waitFor({ state: 'visible', timeout: 60000 });
rec({ check: '31-pages-image', error: (await page.locator('[data-error]').first().textContent())?.trim(), issues });

// unicode + long filenames through the picker
for (const name of ['フォーム テスト-ü.pdf', 'a'.repeat(160) + '.pdf']) {
  fs.copyFileSync(path.join(FIX, 'filled-form.pdf'), path.join(FIX, name));
  await page.goto(BASE + '/app/flatten-pdf/');
  await page.setInputFiles('input[data-file]', path.join(FIX, name));
  await page.locator('button[data-run]').click();
  await page.locator('[data-results]').waitFor({ state: 'visible', timeout: 60000 });
  const link = page.getByRole('link', { name: /Download PDF/ }).first();
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  rec({ check: 'filename', input: name.slice(0, 40) + (name.length > 40 ? `…(${name.length})` : ''), output: dl.suggestedFilename().slice(0, 60), outLen: dl.suggestedFilename().length, issues });
}

// drop two files at once
await page.goto(BASE + '/app/flatten-pdf/');
const bytes = [...fs.readFileSync(path.join(FIX, 'filled-form.pdf'))];
await page.evaluate(async (data) => {
  const zone = document.querySelector('[data-drop-zone]');
  const dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array(data)], 'a.pdf', { type: 'application/pdf' }));
  dt.items.add(new File([new Uint8Array(data)], 'b.pdf', { type: 'application/pdf' }));
  for (const type of ['dragenter', 'dragover', 'drop']) zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  await new Promise((r) => setTimeout(r, 500));
}, bytes);
await page.waitForTimeout(500);
rec({ check: 'drop-two-files', groupError: (await page.locator('[data-group-error]').first().textContent())?.trim(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(), issues });

await browser.close();

// image-mode outputs contain an embedded image on every page
const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
for (const f of fs.readdirSync(DL).filter((x) => x.includes('_image__') && x.endsWith('.pdf'))) {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(path.join(DL, f))), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const perPage = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const ops = await p.getOperatorList();
      const imageOps = new Set([OPS.paintImageXObject, OPS.paintJpegXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintImageXObjectRepeat]);
      const images = ops.fnArray.filter((fn) => imageOps.has(fn)).length;
      perPage.push(images);
    }
    const ok = perPage.every((n) => n >= 1);
    rec({ check: 'image-content', file: f, perPage, ok });
  } finally { await task.destroy(); }
}
fs.writeFileSync(path.join(OUT, 'boundary-results.json'), JSON.stringify(results, null, 2));
