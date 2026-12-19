import path from 'node:path';
import { OUT, compress, launch, open, readUi, selectFile, settle } from './harness.mjs';

const browser = await launch();
const results = {};
// 100-page boundary.
{
  const { PDFDocument } = await import('pdf-lib');
  const fs = await import('node:fs');
  const doc = await PDFDocument.create();
  for (let i = 0; i < 100; i++) doc.addPage([612, 792]).drawText(`Page ${i + 1}`, { x: 40, y: 700 });
  fs.writeFileSync(path.join(OUT, 'fixtures/pages-100.pdf'), await doc.save());
  const { page } = await open(browser);
  await selectFile(page, path.join(OUT, 'fixtures/pages-100.pdf'));
  await settle(page, 120000);
  const run = await compress(page, { level: 'basic', savePath: path.join(OUT, 'pages-100-out.pdf'), timeout: 180000 });
  results.pages100 = { summary: run.ui.summary, ready: run.ui.readyText, dl: run.download?.suggestedFilename };
  await page.close();
}
// Long unicode filename at mobile: overflow / clipping.
{
  const { page } = await open(browser, { viewport: { width: 390, height: 844 } });
  await selectFile(page, path.join(OUT, 'fixtures/日本語のとても長いファイル名_書類_圧縮テスト_2026年12月19日_abcdefghijklmnopqrstuvwxyz_0123456789_さらに長い名前.pdf'));
  await settle(page, 60000);
  await page.waitForTimeout(500);
  results.mobileLongName = await page.evaluate(() => {
    const meta = document.querySelector('[data-generic-meta]');
    const vw = document.documentElement.clientWidth;
    const r = meta?.getBoundingClientRect();
    return {
      metaText: meta?.textContent,
      metaRect: r && { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) },
      metaOverflow: meta ? { scrollWidth: meta.scrollWidth, clientWidth: meta.clientWidth, overflowX: getComputedStyle(meta).overflowX, textOverflow: getComputedStyle(meta).textOverflow, whiteSpace: getComputedStyle(meta).whiteSpace } : null,
      docOverflowX: document.documentElement.scrollWidth - vw,
    };
  });
  await page.screenshot({ path: path.join(OUT, 'mobile-long-name.png'), fullPage: true });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
