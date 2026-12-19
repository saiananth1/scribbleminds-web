import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { launch, newPage, pick, waitReady, sheetReady, saveAndDownload, here, corpus, BASE, CORPUS_PDFS } from './lib.mjs';

async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const content = await pg.getTextContent();
      pages.push(content.items.flatMap((it) => ('str' in it ? [it.str] : [])).join(' '));
    }
    return { pageCount: doc.numPages, pages };
  } finally {
    await task.destroy();
  }
}

const browser = await launch();
const results = {};
try {
  for (const name of CORPUS_PDFS) {
    const file = path.join(corpus, name);
    const { context, page, issues } = await newPage(browser);
    const entry = { name, accepted: false, error: '', sheets: 0, ready: false, save: null, verify: null, issues };
    try {
      await page.goto(BASE + '/pdf-tools/pdf-annotator/', { waitUntil: 'domcontentloaded' });
      await pick(page, file);
      const opened = await waitReady(page);
      entry.state = opened.state;
      entry.error = opened.error;
      if (opened.state === 'workspace') {
        entry.accepted = true;
        entry.ready = await sheetReady(page, name === 'sixty-pages.pdf' ? 40000 : 25000);
        entry.sheets = await page.locator('[data-stage] [data-page-index]').count();
        if (entry.ready) {
          const box = await page.locator('[data-overlay]').boundingBox();
          await page.locator('[data-overlay]').click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
          entry.annotationsAfterPlace = await page.locator('[data-annotation]').count();
          const dl = await saveAndDownload(page);
          entry.save = { ok: dl.ok, error: dl.error, suggested: dl.suggested };
          if (dl.ok) {
            const { readFile } = await import('node:fs/promises');
            const bytes = await readFile(dl.path);
            const parsed = await readPdf(bytes);
            entry.verify = {
              pageCount: parsed.pageCount,
              annotationInContent: parsed.pages[0].includes('Page 1'),
              firstPageText: parsed.pages[0].slice(0, 80),
              totalPagesPreserved: parsed.pageCount === entry.sheets,
            };
          }
        }
      }
    } catch (err) {
      entry.crash = String(err).slice(0, 500);
      await page.screenshot({ path: path.join(here, 'shots', `corpus-${name}.png`) }).catch(() => {});
    }
    results[name] = entry;
    await context.close();
    console.log(JSON.stringify({ name, accepted: entry.accepted, state: entry.state, error: entry.error?.slice(0, 120), sheets: entry.sheets, ready: entry.ready, save: entry.save, verify: entry.verify, crash: entry.crash, issues: { c: issues.consoleErrors.length, p: issues.pageErrors.length, r: issues.failedRequests.length } }));
  }
} finally {
  await browser.close();
}
await writeFile(path.join(here, 'corpus-results.json'), JSON.stringify(results, null, 2));
