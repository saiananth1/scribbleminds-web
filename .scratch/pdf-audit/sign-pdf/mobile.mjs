// sign-pdf mobile pass (390x844, WebKit with touch): core signing flow end to end.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CORPUS, OUT, ROUTES, MOBILE,
  launch, newPage, marker, since, openTool, pickPdf, waitOpenOutcome, currentSheetInfo,
  saveDownload, readPdfInfo, findText, screenshot,
} from './helpers.mjs';

const results = [];
const browser = await launch('webkit');
const { context, page, problems } = await newPage(browser, MOBILE, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
const marks = marker(problems);
const record = { name: 'mobile-core-flow', checks: {}, notes: [] };
const check = (key, value, expected = true) => {
  record.checks[key] = { value, expected, pass: JSON.stringify(value) === JSON.stringify(expected) };
};

try {
  await openTool(page, ROUTES.app);
  await pickPdf(page, path.join(CORPUS, 'simple-3p.pdf'));
  const outcome = await waitOpenOutcome(page);
  check('opens', outcome.kind, 'open');
  check('sheets', outcome.sheets, 3);

  const info = await currentSheetInfo(page);
  const box = info.overlayBox;
  await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.waitForTimeout(250);
  const afterTap = await currentSheetInfo(page);
  record.notes.push(`after tap: ${afterTap.position}`);
  check('tapPlaced', /middle centre/.test(afterTap.position), true);

  await page.getByLabel('Full name', { exact: true }).fill('Mobile Signer');
  await page.getByRole('button', { name: 'Add signature to page' }).tap();
  check('pinned', await page.locator('[data-placed-signatures] li').count(), 1);

  // Second signature then remove it.
  await page.getByLabel('Full name', { exact: true }).fill('Remove Me');
  const sheet2 = await page.locator('[data-stage] [data-page-index="1"]').boundingBox();
  await page.touchscreen.tap(sheet2.x + sheet2.width * 0.5, sheet2.y + sheet2.height * 0.4);
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: 'Add signature to page' }).tap();
  check('twoPinned', await page.locator('[data-placed-signatures] li').count(), 2);
  const remove = page.locator('[data-placed-signatures] button').filter({ hasText: 'Remove' }).nth(1);
  const removeLabel = await remove.getAttribute('aria-label');
  record.notes.push(`remove target: ${removeLabel}`);
  await remove.tap();
  check('oneAfterRemove', await page.locator('[data-placed-signatures] li').count(), 1);

  // Zoom controls on mobile.
  await page.getByRole('button', { name: 'Zoom in' }).tap();
  check('zoom125', await page.locator('[data-zoom]').innerText(), '125%');
  await page.getByRole('button', { name: 'Zoom out' }).tap();
  check('zoom100', await page.locator('[data-zoom]').innerText(), '100%');
  await page.getByRole('button', { name: 'Fit width' }).tap();

  await page.getByRole('button', { name: 'Sign PDF' }).tap();
  await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
  check('resultVisible', await page.locator('[data-result]').isVisible());
  try {
    const dl = await saveDownload(page, page.locator('[data-download]'), 'mobile');
    check('downloadName', /-signed\.pdf$/.test(dl.suggested), true);
    const pdf = await readPdfInfo(await readFile(dl.path));
    check('pagesKept', pdf.numPages, 3);
    check('signatureText', findText(pdf, 'Mobile Signer').length > 0);
    check('removedTextAbsent', findText(pdf, 'Remove Me').length, 0);
  } catch (error) {
    record.notes.push(`download failed: ${String(error).split('\n')[0]}`);
    check('downloadEvent', false);
  }
  record.shot = await screenshot(page, 'mobile-result');

  await page.getByRole('button', { name: 'Start over' }).tap();
  check('startOverHidesWorkspace', await page.locator('[data-workspace]').isHidden());
} catch (error) {
  record.thrown = String(error).split('\n')[0];
  try { record.shot = await screenshot(page, 'mobile-error'); } catch { /* ignore */ }
} finally {
  record.telemetry = since(problems, marks);
  record.pass = !record.thrown && Object.values(record.checks).every((entry) => entry.pass);
  results.push(record);
  await writeFile(path.join(OUT, 'mobile-results.json'), JSON.stringify(results, null, 2));
  await context.close();
  await browser.close();
  console.log(`${record.pass ? 'PASS' : 'FAIL'} mobile-core-flow`, JSON.stringify({ checks: record.checks, notes: record.notes, thrown: record.thrown, telemetry: record.telemetry }).slice(0, 1200));
}
