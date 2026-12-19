import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  launch,
  newPage,
  pick,
  waitReady,
  sheetReady,
  placeNote,
  saveAndDownload,
  readPdf,
  here,
  corpus,
  BASE,
} from './sub-lib.mjs';

const MARK = 'SUBAUDITMARK';
const files = (await readdir(corpus)).filter((name) => name.endsWith('.pdf')).sort();
const browser = await launch();
const results = {};
try {
  for (const name of files) {
    const { context, page, issues } = await newPage(browser);
    const entry = {
      name,
      accepted: false,
      state: '',
      error: '',
      sheets: 0,
      ready: false,
      place: null,
      save: null,
      verify: null,
      reopen: null,
      crash: null,
    };
    const slow = name === 'sixty-pages.pdf' || name === 'twelve-pages.pdf';
    try {
      await page.goto(BASE + '/pdf-tools/pdf-annotator/', { waitUntil: 'domcontentloaded' });
      await pick(page, path.join(corpus, name));
      const opened = await waitReady(page, slow ? 90000 : 60000);
      entry.state = opened.state;
      entry.error = opened.error;
      if (opened.state === 'workspace') {
        entry.accepted = true;
        entry.ready = await sheetReady(page, slow ? 60000 : 30000);
        entry.sheets = await page.locator('[data-stage] [data-page-index]').count();
        if (entry.ready) {
          await placeNote(page, MARK);
          entry.place = await page.locator('[data-annotation]').count();
          const dl = await saveAndDownload(page, slow ? 240000 : 120000);
          entry.save = { ok: dl.ok, error: dl.error, suggested: dl.suggested };
          if (dl.ok) {
            const bytes = await readFile(dl.path);
            const parsed = await readPdf(bytes);
            const flat = parsed.pages.join(' ').replace(/\s+/g, '');
            entry.verify = {
              pageCount: parsed.pageCount,
              pagesMatchSheets: parsed.pageCount === entry.sheets,
              markerPresent: flat.includes(MARK),
              page1Text: parsed.pages[0].slice(0, 100),
            };
            await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
            await pick(page, dl.path);
            const again = await waitReady(page, 60000);
            entry.reopen = {
              state: again.state,
              error: again.error,
              sheets:
                again.state === 'workspace'
                  ? await page.locator('[data-stage] [data-page-index]').count()
                  : 0,
            };
          }
        }
      }
    } catch (err) {
      entry.crash = String(err).slice(0, 500);
      await page
        .screenshot({ path: path.join(here, 'shots', 'sub-corpus-' + name + '.png') })
        .catch(() => {});
    }
    entry.issues = issues;
    results[name] = entry;
    console.log(
      name,
      JSON.stringify({
        accepted: entry.accepted,
        state: entry.state,
        error: entry.error?.slice(0, 90),
        sheets: entry.sheets,
        ready: entry.ready,
        place: entry.place,
        save: entry.save,
        verify: entry.verify,
        reopen: entry.reopen,
        crash: entry.crash,
        issues: {
          c: issues.consoleErrors.length,
          p: issues.pageErrors.length,
          r: issues.failedRequests.length,
        },
      }),
    );
    await context.close();
  }
} finally {
  await browser.close();
}
await writeFile(path.join(here, 'sub-corpus-results.json'), JSON.stringify(results, null, 2));
