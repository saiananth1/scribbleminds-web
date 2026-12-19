// Edge probe: CropBox-offset page placement + mobile touch target sizes.
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/watermark-pdf';
const FIX = path.join(OUT, 'fixtures');
await mkdir(FIX, { recursive: true });
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([612, 792]);
  p1.drawText('Offset crop page', { x: 60, y: 400, size: 18, font, color: rgb(0.2, 0.2, 0.2) });
  p1.setCropBox(50, 100, 300, 500);
  const p2 = doc.addPage([612, 792]);
  p2.drawText('Plain second page', { x: 40, y: 700, size: 18, font });
  await writeFile(path.join(FIX, 'cropbox-offset.pdf'), await doc.save());
}

const browser = await chromium.launch();
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push(e.message));
  await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(FIX, 'cropbox-offset.pdf'));
  await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 25000 });
  await page.locator('input[name=text]').fill('CROPBOX');
  await page.waitForTimeout(400);
  const preview = await page.evaluate(() => [...document.querySelectorAll('[data-generic-preview] .preview-paper')].map((paper) => {
    const label = paper.querySelector('[data-watermark-preview] text, [data-watermark-preview] g');
    const pr = paper.getBoundingClientRect();
    const lr = label?.getBoundingClientRect();
    return { page: paper.dataset.pageNumber, size: [paper.dataset.width, paper.dataset.height], inside: lr ? lr.left >= pr.left - 1 && lr.right <= pr.right + 1 && lr.top >= pr.top - 1 && lr.bottom <= pr.bottom + 1 : null };
  }));
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => !document.querySelector('[data-results]')?.hidden || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-result-list] a[download]').first().click()]);
  const saved = path.join(OUT, 'downloads', 'cropbox-offset-watermarked.pdf');
  await download.saveAs(saved);
  console.log('PREVIEW', JSON.stringify(preview), 'LOGS', JSON.stringify(logs), 'SAVED', saved);
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
  await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 25000 });
  await page.locator('input[name=text]').fill('DRAFT');
  await page.waitForTimeout(500);
  const targets = await page.evaluate(() => [...document.querySelectorAll('button, input, select, a[href]')].filter((el) => {
    const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  }).map((el) => ({
    label: (el.getAttribute('aria-label') || el.textContent || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 40),
    size: [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)],
    tag: el.tagName.toLowerCase(),
  })).filter((t) => t.size[0] < 44 || t.size[1] < 44));
  console.log('SMALL TARGETS', JSON.stringify(targets, null, 1));
  await page.close();
}
await browser.close();
