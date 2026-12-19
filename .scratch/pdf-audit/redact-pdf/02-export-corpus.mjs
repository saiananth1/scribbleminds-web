// Full redact+download pass over every accepted corpus PDF, verified with pdfjs/pdf-lib.
import { readFile } from 'node:fs/promises';
import { launch, openPdf, corpus, addCoordinates, applyAndDownload, waitCanvas, writeJson, shot, layoutOverflow } from './lib/harness.mjs';
import { inspectText, inspectImages, blackBlocks, blackFraction, inkFraction, rectClose, fmtRect } from './lib/verify.mjs';

const names = ['simple-3p', 'mixed-sizes', 'rotated', 'images', 'tables', 'acroform', 'attachment',
  'scanned', 'one-page', 'twelve-pages', 'blank-mixed'];
const MARK = { left: 0.05, top: 0.05, width: 0.2, height: 0.1 };

const { browser, page, issues } = await launch();
const results = [];
try {
  for (const name of names) {
    issues.length = 0;
    const entry = { name };
    try {
      const original = new Uint8Array(await readFile(corpus(name)));
      const source = await inspectText(original);
      entry.sourcePages = source.pageCount;
      entry.sourceSizes = source.pages.map((p) => `${p.width}x${p.height}@${p.rotate}`);

      const opened = await openPdf(page, corpus(name));
      if (!opened.accepted) throw new Error(`rejected: ${opened.error}`);
      await waitCanvas(page, 0);
      await addCoordinates(page, { left: 5, top: 5, width: 20, height: 10 });
      entry.markCount = (await page.locator('[data-marks] li').count());
      entry.saveEnabled = await page.getByRole('button', { name: 'Apply redactions' }).isEnabled();
      const download = await applyAndDownload(page);
      entry.filename = download.filename;
      entry.summary = download.summary;

      const text = await inspectText(download.bytes);
      entry.exportPages = text.pageCount;
      entry.pageCountKept = text.pageCount === source.pageCount;
      entry.textKept = text.pages.flatMap((p) => p.text);
      entry.exportSizes = text.pages.map((p) => `${p.width}x${p.height}@${p.rotate}`);
      entry.sizesKept = text.pages.every((p, i) => Math.abs(p.width - source.pages[i].width) < 1.5 && Math.abs(p.height - source.pages[i].height) < 1.5);

      const images = await inspectImages(download.bytes);
      entry.imagePerPage = images.every((p) => p.images.length === 1);
      entry.page1Size = `${images[0].width}x${images[0].height}`;
      const page1 = images[0].images[0];
      const blocks = blackBlocks(page1);
      entry.page1Blocks = blocks.map(fmtRect);
      const near = blocks.find((b) => rectClose(b, MARK, 0.04));
      entry.markLands = Boolean(near);
      entry.markBlackFraction = +blackFraction(page1, MARK).toFixed(3);
      entry.unmarkedInk = images.slice(1).map((p) => p.images[0] ? +inkFraction(p.images[0], { left: 0, top: 0, width: 1, height: 1 }).toFixed(3) : null);
      entry.laterPagesClean = images.slice(1).every((p) => p.images[0] && blackBlocks(p.images[0]).length === 0);
      entry.overflow = await layoutOverflow(page);
    } catch (error) {
      entry.error = String(error?.stack ?? error).slice(0, 800);
      await shot(page, `export-failure-${name}`);
    }
    entry.issues = [...issues];
    results.push(entry);
    console.log(JSON.stringify(entry));
    await page.goto('http://127.0.0.1:4361/app/redact-pdf/', { waitUntil: 'networkidle' });
  }
} finally {
  await browser.close();
}
await writeJson('export-corpus.json', results);
