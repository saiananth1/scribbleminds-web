import { webkit } from 'playwright';
import { newPage, openTool, pickPdf, openField, confirmField, clickProtect, waitForOutcome, saveDownload, tryReadPdf, summarizeProblems, screenshot, CORPUS, APP } from './helpers.mjs';
import { readFile } from 'node:fs/promises';

const DIR = new URL('.', import.meta.url).pathname;
const browser = await webkit.launch();
const { context, page, problems } = await newPage(browser, { width: 390, height: 844 });
try {
  await openTool(page, APP);
  await pickPdf(page, `${CORPUS}/one-page.pdf`);
  await openField(page).fill('Mobile-Pass-1');
  await confirmField(page).fill('Mobile-Pass-1');
  await clickProtect(page);
  const outcome = await waitForOutcome(page);
  console.log(JSON.stringify({ label: 'webkit-mobile', outcome }));
  if (outcome.kind === 'download') {
    const { path, suggestedFilename } = await saveDownload(page);
    const bytes = await readFile(path);
    console.log(JSON.stringify({ filename: suggestedFilename, noPassword: await tryReadPdf(bytes), withPassword: await tryReadPdf(bytes, 'Mobile-Pass-1') }));
  }
  const overflow = await page.evaluate(() => ({ innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }));
  console.log(JSON.stringify({ overflow }));
  console.log('SHOT', await screenshot(page, DIR, 'webkit-mobile-app-result'));
} catch (error) {
  console.log(JSON.stringify({ exception: String(error).split('\n')[0] }));
  await screenshot(page, DIR, 'webkit-mobile-exception').catch(() => {});
} finally {
  console.log('problems', JSON.stringify(summarizeProblems(problems)));
  await context.close();
  await browser.close();
}
