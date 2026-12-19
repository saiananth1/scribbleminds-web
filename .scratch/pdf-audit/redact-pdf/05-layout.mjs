// Layout overflow + mobile flow for both routes.
import { launch, openPdf, corpus, layoutOverflow, shot, writeJson, dragMark, applyAndDownload, waitCanvas } from './lib/harness.mjs';
import { inspectText } from './lib/verify.mjs';

const out = {};
for (const viewport of [{ width: 1440, height: 1000, tag: 'desktop' }, { width: 390, height: 844, tag: 'mobile' }]) {
  const { browser, page, issues } = await launch({ width: viewport.width, height: viewport.height });
  try {
    for (const route of ['/pdf-tools/redact-pdf/', '/app/redact-pdf/']) {
      const key = `${route.replaceAll('/', '_')}-${viewport.tag}`;
      const entry = {};
      issues.length = 0;
      await page.goto(`http://127.0.0.1:4361${route}`, { waitUntil: 'networkidle' });
      entry.empty = await layoutOverflow(page);
      await shot(page, `layout-${key}-empty`);

      const opened = await openPdf(page, corpus('simple-3p'), { route });
      entry.opened = opened;
      if (opened.accepted) {
        await waitCanvas(page, 0);
        entry.workspace = await layoutOverflow(page);
        entry.panelsOverlap = await page.evaluate(() => {
          const preview = document.querySelector('.converter-preview')?.getBoundingClientRect();
          const panel = document.querySelector('.converter-panel')?.getBoundingClientRect();
          if (!preview || !panel) return null;
          return !(preview.bottom <= panel.top + 1 || panel.bottom <= preview.top + 1
            || preview.right <= panel.left + 1 || panel.right <= preview.left + 1);
        });
        await shot(page, `layout-${key}-open`);

        // Draw one mark and export at this viewport.
        const rect = { left: 0.1, top: 0.05, width: 0.5, height: 0.1 };
        await dragMark(page, 0, rect);
        entry.marks = await page.locator('[data-marks] li').count();
        const download = await applyAndDownload(page, `.scratch/pdf-audit/redact-pdf/downloads/${viewport.tag}`);
        const text = await inspectText(download.bytes);
        entry.export = { summary: download.summary, pages: text.pageCount, textKept: text.pages.flatMap((p) => p.text) };
      }
      entry.issues = [...issues];
      out[key] = entry;
      console.log(JSON.stringify({ key, ...entry }));
    }
  } finally {
    await browser.close();
  }
}
await writeJson('layout.json', out);
