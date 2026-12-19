import { resolve } from 'node:path';
import { base, corpus, launch, openPage, pickPdf, waitForOutcome, waitForWorkspace, outDir } from './lib.mjs';
import { PDFDocument } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';

// Extra fixture: 31 pages, just over the export limit.
const doc = await PDFDocument.create();
for (let i = 0; i < 31; i += 1) doc.addPage([300, 400]);
await writeFile(resolve(outDir, 'thirty-one.pdf'), await doc.save());

const browser = await launch();
for (const route of ['/app/pdf-to-png/', '/pdf-tools/pdf-to-png/']) {
  for (const [file, value] of [
    ['sixty-pages.pdf', ''],
    ['sixty-pages.pdf', '1-30'],
    ['sixty-pages.pdf', '31-60'],
    ['thirty-one.pdf', '1-30'],
    ['twelve-pages.pdf', ''],
  ]) {
    const { context, page, logs } = await openPage(browser);
    const tag = `${route.includes('/app/') ? 'app' : 'landing'}-${file.replace('.pdf', '')}-${value.replace(/[^0-9a-z-]/gi, '_') || 'blank'}`;
    try {
      await page.goto(base + route, { waitUntil: 'networkidle' });
      await pickPdf(page, file === 'thirty-one.pdf' ? resolve(outDir, file) : resolve(corpus, file));
      await waitForWorkspace(page);
      const previewPages = await page.locator('[data-generic-preview] .preview-page').count();
      const previewCount = await page.locator('[data-generic-preview] .preview-pages').getAttribute('data-page-count');
      if (value) await page.getByLabel('Pages to export').fill(value);
      await page.getByRole('button', { name: 'Convert to PNG' }).click();
      await waitForOutcome(page);
      const error = (await page.locator('[data-error]').innerText()).trim();
      const links = await page.locator('[data-results] a[download]').count();
      console.log(JSON.stringify({ route, file, value: value || '(blank)', previewCount, previewPagesRendered: previewPages, error, resultLinks: links, logs }));
      await page.screenshot({ path: resolve(outDir, `repro-${tag}.png`) });
    } catch (cause) {
      console.log(JSON.stringify({ route, file, value, problem: cause.message }));
    } finally {
      await context.close();
    }
  }
}
await browser.close();
