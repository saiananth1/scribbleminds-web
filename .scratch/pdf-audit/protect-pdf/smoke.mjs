import { launch, newPage, openTool, pickPdf, openField, confirmField, clickProtect, waitForOutcome, saveDownload, tryReadPdf, summarizeProblems, CORPUS } from './helpers.mjs';
import { readFile } from 'node:fs/promises';

const browser = await launch();
const { context, page, problems } = await newPage(browser);
try {
  await openTool(page);
  await pickPdf(page, `${CORPUS}/one-page.pdf`);
  await openField(page).fill('Audit-Pass-123');
  await confirmField(page).fill('Audit-Pass-123');
  await clickProtect(page);
  const outcome = await waitForOutcome(page);
  console.log('outcome', outcome);
  if (outcome.kind === 'download') {
    const { path, suggestedFilename } = await saveDownload(page);
    const bytes = await readFile(path);
    console.log('filename', suggestedFilename, 'bytes', bytes.length);
    console.log('no password:', await tryReadPdf(bytes));
    console.log('wrong password:', await tryReadPdf(bytes, 'nope'));
    console.log('right password:', await tryReadPdf(bytes, 'Audit-Pass-123'));
  }
  console.log('problems', summarizeProblems(problems));
} finally {
  await context.close();
  await browser.close();
}
