import { launch, newPage, openTool, pickPdf, openField, confirmField, clickProtect, waitForOutcome, saveDownload, tryReadPdf, summarizeProblems, screenshot, CORPUS } from './helpers.mjs';
import { readFile } from 'node:fs/promises';

const FILES = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf',
];
const PASSWORD = 'Audit-Pass-123';
const DIR = new URL('.', import.meta.url).pathname;
const results = [];
const browser = await launch();
const { context, page, problems } = await newPage(browser);
try {
  for (const file of FILES) {
    const marker = { c: problems.consoleErrors.length, p: problems.pageErrors.length, r: problems.requestFailed.length };
    const record = { file, outcome: null, checks: {}, problems: null, shot: null };
    try {
      await openTool(page);
      await pickPdf(page, `${CORPUS}/${file}`);
      await openField(page).fill(PASSWORD);
      await confirmField(page).fill(PASSWORD);
      await clickProtect(page);
      const outcome = await waitForOutcome(page);
      record.outcome = outcome.kind === 'error' ? `error: ${outcome.message}` : outcome.kind;
      if (outcome.kind === 'download') {
        const { path, suggestedFilename } = await saveDownload(page);
        const bytes = await readFile(path);
        const source = await readFile(`${CORPUS}/${file}`);
        record.checks.filename = suggestedFilename;
        record.checks.protectedSuffix = /-protected\.pdf$/.test(suggestedFilename);
        record.checks.notEmpty = bytes.length > 0;
        const sourceRead = await tryReadPdf(source);
        const noPassword = await tryReadPdf(bytes);
        const wrongPassword = await tryReadPdf(bytes, 'definitely-wrong');
        const rightPassword = await tryReadPdf(bytes, PASSWORD);
        record.checks.sourcePages = sourceRead.ok ? sourceRead.pages : sourceRead;
        record.checks.opensWithoutPassword = noPassword.ok;
        record.checks.opensWithWrongPassword = wrongPassword.ok;
        record.checks.opensWithPassword = rightPassword.ok ? rightPassword.pages : rightPassword;
        record.checks.pagesPreserved = sourceRead.ok && rightPassword.ok && sourceRead.pages === rightPassword.pages;
      } else {
        record.shot = await screenshot(page, DIR, `corpus-${file.replace(/\.pdf$/, '')}-${record.outcome.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`);
      }
    } catch (error) {
      record.outcome = 'exception';
      record.exception = String(error).split('\n')[0];
      try { record.shot = await screenshot(page, DIR, `corpus-${file.replace(/\.pdf$/, '')}-exception`); } catch {}
    }
    record.problems = summarizeProblems({
      consoleErrors: problems.consoleErrors.slice(marker.c),
      pageErrors: problems.pageErrors.slice(marker.p),
      requestFailed: problems.requestFailed.slice(marker.r),
    });
    results.push(record);
    const flag = record.outcome === 'download' && record.checks.protectedSuffix && record.checks.notEmpty
      && !record.checks.opensWithoutPassword && !record.checks.opensWithWrongPassword
      && record.checks.opensWithPassword === record.checks.sourcePages
      ? 'OK'
      : 'FAIL';
    console.log(flag, JSON.stringify(record));
  }
} finally {
  await context.close();
  await browser.close();
}
