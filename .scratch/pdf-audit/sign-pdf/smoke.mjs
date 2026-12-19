// Quick smoke probe for the sign-pdf audit interactions.
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { CORPUS, ROUTES, DESKTOP, launch, newPage, openTool, pickPdf, waitOpenOutcome, clickOverlay, currentSheetInfo, saveDownload, readPdfInfo, findText, tryReadPdf } from './helpers.mjs';

const browser = await launch('chromium');
const { context, page, problems } = await newPage(browser, DESKTOP);
try {
  await openTool(page, ROUTES.app);
  await pickPdf(page, path.join(CORPUS, 'simple-3p.pdf'));
  console.log('open:', JSON.stringify(await waitOpenOutcome(page)));
  await page.getByLabel('Full name', { exact: true }).fill('Smoke Tester');
  console.log('after fill:', JSON.stringify(await currentSheetInfo(page)));
  const after = await clickOverlay(page, 0.5, 0.5, 0);
  console.log('after click page1:', JSON.stringify(after));
  await page.locator('[data-add-signature]').click();
  console.log('list:', await page.locator('[data-placed-signatures] li').allInnerTexts());
  await page.locator('[data-sign]').click();
  await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 60000 });
  const dl = await saveDownload(page, page.locator('[data-download]'), 'smoke');
  console.log('download:', dl.suggested);
  const info = await readPdfInfo(await readFile(dl.path));
  console.log('pages:', info.numPages);
  console.log('hits:', JSON.stringify(findText(info, 'Smoke Tester')));
  const items = info.pages[0].items;
  console.log('page1 items:', JSON.stringify(items.slice(-6)));
  console.log('problems:', JSON.stringify(problems));
  await page.locator('[data-picker]').setInputFiles(dl.path);
  console.log('reopen:', JSON.stringify(await waitOpenOutcome(page)).slice(0, 200));
} finally {
  await context.close();
  await browser.close();
}
