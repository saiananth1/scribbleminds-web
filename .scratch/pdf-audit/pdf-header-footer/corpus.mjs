// Corpus sweep: every PDF the tool accepts is stamped and verified; refusals are recorded.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BASE, CORPUS, CORPUS_PDFS, ROOT, ensureDirs, launch, newPage, gotoApp, upload, runTool,
  readPdf, stampsOnPage, screenshot, summarizeLog,
} from './lib.mjs';

const results = [];
const browser = await launch();
await ensureDirs();
try {
  for (const name of CORPUS_PDFS) {
    const { context, page } = await newPage(browser);
    const entry = { fixture: name };
    const started = Date.now();
    try {
      await gotoApp(page);
      const preview = await upload(page, path.join(CORPUS, name));
      entry.preview = preview;
      if (!preview.ok) {
        entry.outcome = 'refused';
        entry.refusal = preview.error;
        entry.namesFile = preview.error.includes(name);
      } else {
        const run = await runTool(page);
        if (!run.ok) {
          entry.outcome = 'run-error';
          entry.error = run.error;
        } else {
          entry.outcome = 'downloaded';
          entry.meta = run.meta;
          entry.download = run.name;
          try {
            const pdf = await readPdf(run.bytes);
            entry.outputPages = pdf.numPages;
            entry.pageCountKept = preview.pageCount > 0 ? pdf.numPages === preview.pageCount : 'n/a (no preview)';
            entry.stampedPages = pdf.pages.map((p, i) => (stampsOnPage(p, 'CONFIDENTIAL').length ? i + 1 : 0)).filter(Boolean);
            entry.allPagesStamped = entry.stampedPages.length === pdf.numPages;
            entry.outOfBounds = pdf.pages.flatMap((p, i) =>
              stampsOnPage(p, 'CONFIDENTIAL').filter((s) => s.x < -0.5 || s.y < -0.5 || s.x + s.width > p.width + 0.5 || s.y + s.height > p.height + 0.5)
                .map((s) => ({ page: i + 1, x: s.x, y: s.y, w: s.width, h: s.height, pw: p.width, ph: p.height })),
            );
            entry.pageSizes = pdf.pages.map((p) => `${Math.round(p.width)}x${Math.round(p.height)}`);
          } catch (error) {
            entry.reopenError = String(error);
          }
        }
      }
    } catch (error) {
      entry.outcome = 'harness-error';
      entry.error = String(error);
      entry.screenshot = await screenshot(page, `corpus-${name.replace(/\W+/g, '_')}`).catch(() => '');
    }
    entry.log = summarizeLog(page.__log);
    entry.seconds = Math.round((Date.now() - started) / 100) / 10;
    results.push(entry);
    console.log(JSON.stringify(entry));
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(path.join(ROOT, 'corpus-results.json'), JSON.stringify(results, null, 2));
}
