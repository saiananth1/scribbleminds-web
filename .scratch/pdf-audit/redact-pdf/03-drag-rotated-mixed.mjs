// Drag marks on rotated and mixed-size pages; verify where the black lands in the export.
import { launch, openPdf, corpus, dragMark, applyAndDownload, waitCanvas, writeJson, shot } from './lib/harness.mjs';
import { inspectText, inspectImages, blackBlocks, covers, fmtRect } from './lib/verify.mjs';

async function textBbox(page, pageIndex) {
  return page.evaluate((i) => {
    const sheet = document.querySelector(`[data-stage] [data-page-index="${i}"]`);
    const canvas = sheet?.querySelector('canvas');
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const k = (y * width + x) * 4;
        if (data[k] < 128 && data[k + 1] < 128 && data[k + 2] < 128) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    return { left: minX / width, top: minY / height, width: (maxX - minX + 1) / width, height: (maxY - minY + 1) / height };
  }, pageIndex);
}

function pad(rect, amount = 0.02) {
  const left = Math.max(0, rect.left - amount);
  const top = Math.max(0, rect.top - amount);
  return { left, top, width: Math.min(1 - left, rect.width + amount * 2), height: Math.min(1 - top, rect.height + amount * 2) };
}

async function markStyles(page, pageIndex) {
  return page.evaluate((i) => {
    const mark = document.querySelector(`[data-stage] [data-page-index="${i}"] .redact-mark`);
    if (!mark) return null;
    return { left: parseFloat(mark.style.left) / 100, top: parseFloat(mark.style.top) / 100, width: parseFloat(mark.style.width) / 100, height: parseFloat(mark.style.height) / 100 };
  }, pageIndex);
}

const { browser, page, issues } = await launch();
const results = {};
try {
  // --- rotated.pdf: draw over the marker text on all four rotations. ---
  {
    const opened = await openPdf(page, corpus('rotated'));
    const entry = { opened, marks: [] };
    issues.length = 0;
    if (opened.accepted) {
      for (let i = 0; i < 4; i += 1) {
        await waitCanvas(page, i);
        const bbox = await textBbox(page, i);
        const rect = bbox ? pad(bbox, 0.02) : { left: 0.1, top: 0.1, width: 0.3, height: 0.15 };
        await dragMark(page, i, rect);
        const style = await markStyles(page, i);
        entry.marks.push({ page: i, textBbox: bbox, dragged: rect, style });
      }
      entry.markCount = await page.locator('[data-marks] li').count();
      entry.overlayCounts = await page.evaluate(() => [...document.querySelectorAll('[data-stage] [data-page-index]')].map((s) => s.querySelectorAll('.redact-mark').length));
      const download = await applyAndDownload(page);
      entry.summary = download.summary;
      const text = await inspectText(download.bytes);
      entry.exportPages = text.pageCount;
      entry.textKept = text.pages.flatMap((p) => p.text);
      const images = await inspectImages(download.bytes);
      entry.pages = images.map((img, i) => {
        const blocks = blackBlocks(img.images[0], 20, 25, 0.03);
        const expected = entry.marks[i]?.dragged;
        return { page: i, size: `${img.width}x${img.height}`, blocks: blocks.map(fmtRect), covered: expected ? blocks.some((b) => covers(b, expected)) : false };
      });
    }
    entry.issues = [...issues];
    results.rotatedDrag = entry;
    console.log(JSON.stringify(entry));
    await shot(page, 'rotated-drag');
    await page.goto('http://127.0.0.1:4361/app/redact-pdf/', { waitUntil: 'networkidle' });
  }

  // --- mixed-sizes.pdf: draw on the differently shaped pages. ---
  {
    const opened = await openPdf(page, corpus('mixed-sizes'));
    const entry = { opened, marks: [] };
    issues.length = 0;
    if (opened.accepted) {
      for (const i of [1, 2, 3, 4]) {
        await waitCanvas(page, i);
        const bbox = await textBbox(page, i);
        const rect = bbox ? pad(bbox, 0.02) : { left: 0.2, top: 0.2, width: 0.3, height: 0.15 };
        await dragMark(page, i, rect);
        const style = await markStyles(page, i);
        entry.marks.push({ page: i, textBbox: bbox, dragged: rect, style });
      }
      entry.markCount = await page.locator('[data-marks] li').count();
      const download = await applyAndDownload(page);
      entry.summary = download.summary;
      const text = await inspectText(download.bytes);
      entry.exportPages = text.pageCount;
      entry.textKept = text.pages.flatMap((p) => p.text);
      const images = await inspectImages(download.bytes);
      entry.pages = images.map((img, i) => {
        const blocks = blackBlocks(img.images[0], 20, 25, 0.03);
        const expected = entry.marks.find((m) => m.page === i)?.dragged;
        return { page: i, size: `${img.width}x${img.height}`, blocks: blocks.map(fmtRect), covered: expected ? blocks.some((b) => covers(b, expected)) : blocks.length === 0 };
      });
    }
    entry.issues = [...issues];
    results.mixedDrag = entry;
    console.log(JSON.stringify(entry));
    await shot(page, 'mixed-drag');
  }
} finally {
  await browser.close();
}
await writeJson('drag-rotated-mixed.json', results);
