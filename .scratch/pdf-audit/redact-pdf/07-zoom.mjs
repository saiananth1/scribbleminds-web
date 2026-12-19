// Drawing while zoomed: mark geometry must stay correct at 50% and 175%.
import { launch, openPdf, corpus, dragMark, applyAndDownload, waitCanvas, writeJson } from './lib/harness.mjs';
import { inspectText, inspectImages, blackBlocks, covers, fmtRect } from './lib/verify.mjs';

async function textBbox(page, pageIndex) {
  return page.evaluate((i) => {
    const canvas = document.querySelector(`[data-stage] [data-page-index="${i}"] canvas`);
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

const { browser, page, issues } = await launch();
const out = { marks: [], issues: [] };
try {
  await openPdf(page, corpus('rotated'));
  await waitCanvas(page, 0);
  // Zoom in to 175% on page 1.
  for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(800);
  out.zoomIn = (await page.locator('[data-zoom]').first().textContent())?.trim();
  {
    const bbox = await textBbox(page, 0);
    const rect = pad(bbox);
    await dragMark(page, 0, rect);
    out.marks.push({ page: 0, zoom: out.zoomIn, dragged: rect });
  }
  // Zoom out to 50% on page 2 (rotated 90).
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.waitForTimeout(800);
  out.zoomOut = (await page.locator('[data-zoom]').first().textContent())?.trim();
  {
    await waitCanvas(page, 1);
    const bbox = await textBbox(page, 1);
    const rect = pad(bbox);
    await dragMark(page, 1, rect);
    out.marks.push({ page: 1, zoom: out.zoomOut, dragged: rect });
  }
  const download = await applyAndDownload(page);
  const text = await inspectText(download.bytes);
  const images = await inspectImages(download.bytes);
  out.export = {
    summary: download.summary,
    pages: text.pageCount,
    textKept: text.pages.flatMap((p) => p.text),
    checks: out.marks.map(({ page, dragged }) => {
      const blocks = blackBlocks(images[page].images[0], 20, 25, 0.03);
      return { page, blocks: blocks.map(fmtRect), covered: blocks.some((b) => covers(b, dragged)) };
    }),
  };
  out.issues = [...issues];
  console.log(JSON.stringify(out));
} finally {
  await browser.close();
}
await writeJson('zoom.json', out);
