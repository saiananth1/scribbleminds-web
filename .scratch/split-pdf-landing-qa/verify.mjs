import { chromium } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.BASE ?? 'http://127.0.0.1:4818';
const dir = path.dirname(new URL(import.meta.url).pathname);

async function sourcePdf() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 6; i++) pdf.addPage([240, 360]).drawText(`P${i}`, { x: 60, y: 240, font });
  return Buffer.from(await pdf.save());
}

async function textsOf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const out = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const c = await page.getTextContent();
      out.push(c.items.flatMap((it) => ('str' in it && it.str ? [it.str] : [])).join(''));
    }
    return out;
  } finally { await task.destroy(); }
}

const evidence = { base, checks: [] };
const browser = await chromium.launch();
try {
  // Landing checks at 320px and desktop
  for (const [name, viewport] of [['320px', { width: 320, height: 800 }], ['desktop', { width: 1280, height: 900 }]]) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${base}/pdf-tools/split-pdf/`);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const visualRow = await page.getByRole('table').getByRole('row', { name: /Visual breaks/ }).isVisible().catch(() => false);
    const twelve = page.getByRole('region', { name: 'Split a 12-page packet into three files' });
    const twelveVisible = await twelve.isVisible().catch(() => false);
    const twelveLastPre = twelveVisible ? await twelve.locator('pre').last().innerText() : '';
    await page.getByRole('heading', { name: 'Route the same six pages four ways' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(dir, `landing-${name}.png`) });
    evidence.checks.push({ viewport: name, scrollWidth, visualRowVisible: visualRow, twelveRegionVisible: twelveVisible, twelveLastPreHasPart3: twelveLastPre.includes('q3-board-packet-part-3.pdf') });
    await page.close();
  }

  // Real tool run: six-page synthetic PDF, visual breaks then custom ranges output
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const uploads = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && r.url().startsWith(base)) uploads.push(`${r.method()} ${r.url()}`); });
  await page.goto(`${base}/pdf-tools/split-pdf/`);
  const srcPath = path.join(dir, 'meeting-notes.pdf');
  await writeFile(srcPath, await sourcePdf());
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
  await chooser.setFiles([srcPath]);

  // Visual breaks: after page 2 and 4 -> ranges field 1–2; 3–4; 5–6
  await page.getByRole('button', { name: 'Break after page 2' }).click();
  await page.getByRole('button', { name: 'Break after page 4' }).click();
  const rangesAfterVisual = await page.getByLabel('Page ranges').inputValue();
  const previewAfterVisual = await page.locator('[data-split-preview]').innerText();
  evidence.checks.push({ visualBreaksRanges: rangesAfterVisual, preview: previewAfterVisual });

  // Custom ranges example from the page: 1, 3–4; 6 -> part-1 = P1,P3,P4
  await page.getByLabel('Split by').selectOption('ranges');
  await page.getByLabel('Page ranges').fill('1, 3–4; 6');
  const previewCustom = await page.locator('[data-split-preview]').innerText();
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const links = page.getByRole('link', { name: /Download PDF/ });
  await links.first().waitFor();
  const count = await links.count();
  const [dl] = await Promise.all([page.waitForEvent('download'), links.nth(0).click()]);
  const filename = dl.suggestedFilename();
  const outPath = path.join(dir, filename);
  await dl.saveAs(outPath);
  const texts = await textsOf(await readFile(outPath));
  evidence.checks.push({ previewCustom, downloadCount: count, firstFilename: filename, firstOutputTexts: texts, uploadsDuringRun: uploads });
  await page.screenshot({ path: path.join(dir, 'result-desktop.png') });
  await page.close();

  evidence.pass =
    evidence.checks[0].scrollWidth <= 320 &&
    evidence.checks[0].visualRowVisible &&
    evidence.checks[0].twelveRegionVisible &&
    evidence.checks[0].twelveLastPreHasPart3 &&
    evidence.checks[2].visualBreaksRanges === '1–2; 3–4; 5–6' &&
    evidence.checks[3].firstFilename === 'meeting-notes-part-1.pdf' &&
    JSON.stringify(evidence.checks[3].firstOutputTexts) === JSON.stringify(['P1', 'P3', 'P4']) &&
    evidence.checks[3].uploadsDuringRun.length === 0;
} finally {
  await browser.close();
}
await writeFile(path.join(dir, 'evidence.json'), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
process.exit(evidence.pass ? 0 : 1);
