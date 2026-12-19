import { launch, newPage, openTool, pickPdf, pickPdfBytes, openField, confirmField, clickProtect, waitForOutcome, tryReadPdf, summarizeProblems, screenshot, CORPUS, APP } from './helpers.mjs';
import { readFile } from 'node:fs/promises';

const DIR = new URL('.', import.meta.url).pathname;
const CASES = [
  { file: 'protected.pdf', note: 'already encrypted' },
  { file: 'corrupt.pdf', note: 'corrupt' },
  { file: 'zero-byte.pdf', note: 'empty file' },
  { file: 'not-a-pdf.pdf', note: 'text with .pdf extension' },
];

for (const c of CASES) {
  const bytes = await readFile(`${CORPUS}/${c.file}`);
  console.log(JSON.stringify({ file: c.file, note: c.note, pdfjsWithoutPassword: await tryReadPdf(bytes) }));
}

const browser = await launch();
const { context, page, problems } = await newPage(browser);
try {
  for (const c of CASES) {
    const marker = { c: problems.consoleErrors.length, p: problems.pageErrors.length, r: problems.requestFailed.length };
    await openTool(page);
    await pickPdf(page, `${CORPUS}/${c.file}`);
    await page.waitForTimeout(1000);
    const fileGroupError = await page.locator('#file-pdf-error').innerText().catch(() => '');
    const summaryVisible = await page.locator('[data-error-summary] [data-error]').isVisible().catch(() => false);
    const passwordVisible = await openField(page).isVisible().catch(() => false);
    let outcome = { kind: 'none' };
    if (passwordVisible) {
      await openField(page).fill('Audit-Pass-123');
      await confirmField(page).fill('Audit-Pass-123');
      await clickProtect(page);
      outcome = await waitForOutcome(page);
    } else {
      outcome = { kind: 'selection-rejected' };
    }
    const record = {
      file: c.file,
      fileGroupError,
      outcome,
      hasDownload: await page.getByRole('link', { name: /Download PDF/ }).count(),
      problems: summarizeProblems({
        consoleErrors: problems.consoleErrors.slice(marker.c),
        pageErrors: problems.pageErrors.slice(marker.p),
        requestFailed: problems.requestFailed.slice(marker.r),
      }),
    };
    if (summaryVisible) record.summary = (await page.locator('[data-error-summary] [data-error]').innerText()).trim();
    console.log(JSON.stringify(record));
    if (record.hasDownload || record.problems.pageErrors.length) {
      console.log('SHOT', await screenshot(page, DIR, `invalid-${c.file.replace(/\.pdf$/, '')}`));
    }
  }

  // App route: same workspace protects a valid file.
  await openTool(page, APP);
  await pickPdf(page, `${CORPUS}/one-page.pdf`);
  await openField(page).fill('App-Route-Pass');
  await confirmField(page).fill('App-Route-Pass');
  await clickProtect(page);
  const outcome = await waitForOutcome(page);
  console.log(JSON.stringify({ label: 'app-route-protect', outcome }));
  if (outcome.kind === 'download') {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: /Download PDF/ }).click();
    const download = await downloadPromise;
    const bytes = await readFile(await download.path());
    console.log(JSON.stringify({ label: 'app-route-download', filename: download.suggestedFilename(), noPassword: await tryReadPdf(bytes), withPassword: await tryReadPdf(bytes, 'App-Route-Pass') }));
  }
} finally {
  await context.close();
  await browser.close();
}
