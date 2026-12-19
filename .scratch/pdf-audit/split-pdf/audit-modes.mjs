// split-pdf: mode matrix and control walk on simple-3p.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  BASE, CORPUS, OUT, issue, open, checkEnvironment, loadFile, setMode, setPer, setRanges,
  waitForWorkspace, waitForResults, downloadLinks, verifyOutputs, writeReport,
  modeSelect, perInput, rangesInput,
} from './lib.mjs';

const session = await open();
const { page, browser } = session;
const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)); };

step('initial', {
  chooseVisible: await page.getByRole('button', { name: 'Choose PDF', exact: true }).isVisible(),
  assistHidden: await page.locator('[data-split-assist]').isHidden(),
  controlsHidden: await page.locator('[data-controls]').isHidden(),
});

await loadFile(page, path.resolve(`${CORPUS}/simple-3p.pdf`));
await waitForWorkspace(page);
await page.locator('[data-split-breaks] button').first().waitFor();
step('loaded', {
  meta: await page.locator('[data-generic-meta]').innerText(),
  mode: await modeSelect(page).inputValue(),
  breaks: await page.locator('[data-split-breaks] button').count(),
  perHidden: await perInput(page).isHidden(),
  rangesHidden: await rangesInput(page).isHidden(),
  preview: await page.locator('[data-split-preview]').innerText(),
  zoom: await page.locator('[data-zoom-label]').innerText(),
});

// zoom controls (PDF preview paints asynchronously, so wait before clicking)
await page.waitForTimeout(1500);
const zoomLabel = async (prev) => {
  await page.waitForFunction((before) => document.querySelector('[data-zoom-label]')?.textContent !== before, prev, { timeout: 15000 }).catch(() => {});
  return page.locator('[data-zoom-label]').innerText();
};
let zoomPrev = await page.locator('[data-zoom-label]').innerText();
await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
const zoomIn = await zoomLabel(zoomPrev);
await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
const zoomOut = await zoomLabel(zoomIn);
await page.getByRole('button', { name: 'Fit to width', exact: true }).click();
const zoomFit = await zoomLabel(zoomOut);
step('zoom controls', { zoomIn, zoomOut, zoomFit });
if (zoomIn === zoomPrev || zoomOut !== zoomPrev) issue('PDF preview zoom controls do not update the label', { zoomPrev, zoomIn, zoomOut, zoomFit });

// ---------- every page ----------
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 3);
const pagesSaved = await downloadLinks(page, 'simple3-pages');
await verifyOutputs('simple-3p every page', 'simple-3p.pdf', pagesSaved, [[1], [2], [3]]);
step('every page', { suggested: pagesSaved.map((s) => s.suggested) });

// zip download
const [zipDownload] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: 'Download all (.zip)' }).click(),
]);
const zipFile = path.join(OUT, 'downloads', `simple3-${zipDownload.suggestedFilename()}`);
await zipDownload.saveAs(zipFile);
const zipList = execFileSync('unzip', ['-l', zipFile], { encoding: 'utf8' });
const zipDir = path.join(OUT, 'downloads', 'unzip-simple3');
fs.rmSync(zipDir, { recursive: true, force: true });
execFileSync('unzip', ['-o', '-q', zipFile, '-d', zipDir]);
const zipEntries = fs.readdirSync(zipDir).sort();
step('zip', { suggested: zipDownload.suggestedFilename(), entries: zipEntries, list: zipList.split('\n').slice(0, 8) });
if (JSON.stringify(zipEntries) !== JSON.stringify(['simple-3p-page-1.pdf', 'simple-3p-page-2.pdf', 'simple-3p-page-3.pdf'])) {
  issue('simple-3p zip entries mismatch', zipEntries);
}
for (const entry of zipEntries) {
  const bytes = fs.readFileSync(path.join(zipDir, entry));
  const n = entry.match(/page-(\d+)/)[1];
  const savedOne = pagesSaved.find((s) => s.suggested === entry);
  if (savedOne && !bytes.equals(fs.readFileSync(savedOne.file))) issue(`zip entry ${entry} differs from individually downloaded file`, { entry });
}

// after results the run button is intentionally hidden until an input changes
step('run hidden while results ready', {
  runVisible: await page.getByRole('button', { name: 'Split PDF', exact: true }).isVisible(),
  startOverVisible: await page.getByRole('button', { name: 'Start over' }).isVisible(),
});

// ---------- every N pages ----------
await setMode(page, 'every-n');
step('mode every-n', {
  perHidden: await perInput(page).isHidden(),
  rangesHidden: await rangesInput(page).isHidden(),
});
await setPer(page, 2);
step('per=2 preview', { preview: await page.locator('[data-split-preview]').innerText() });
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 2);
const per2Saved = await downloadLinks(page, 'simple3-per2');
await verifyOutputs('simple-3p every-2', 'simple-3p.pdf', per2Saved, [[1, 2], [3]]);

await setPer(page, 3);
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 1);
const per3Saved = await downloadLinks(page, 'simple3-per3');
await verifyOutputs('simple-3p every-3', 'simple-3p.pdf', per3Saved, [[1, 2, 3]]);

await setPer(page, 5);
step('per=5 (> pages) preview', { preview: await page.locator('[data-split-preview]').innerText() });
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 1);
const per5Saved = await downloadLinks(page, 'simple3-per5');
await verifyOutputs('simple-3p every-5', 'simple-3p.pdf', per5Saved, [[1, 2, 3]]);

await setPer(page, 0);
step('per=0 preview', {
  preview: await page.locator('[data-split-preview]').innerText(),
  isError: (await page.locator('[data-split-preview]').getAttribute('data-error')) !== null,
  inline: await page.locator('[data-option-error]').filter({ hasText: 'Enter pages per file' }).innerText().catch(() => ''),
});
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await page.waitForTimeout(500);
step('per=0 run blocked', {
  resultsHidden: await page.locator('[data-results]').isHidden(),
  runDisabled: await page.getByRole('button', { name: 'Split PDF', exact: true }).isDisabled(),
  focused: await page.evaluate(() => document.activeElement?.getAttribute('name')),
});
await setPer(page, 2);

// ---------- custom ranges ----------
await setMode(page, 'ranges');
step('mode ranges', {
  rangesHidden: await rangesInput(page).isHidden(),
  perHidden: await perInput(page).isHidden(),
});
await setRanges(page, '1; 2-3');
step('ranges 1;2-3 preview', { preview: await page.locator('[data-split-preview]').innerText() });
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 2);
const rangeSaved = await downloadLinks(page, 'simple3-range');
await verifyOutputs('simple-3p ranges 1;2-3', 'simple-3p.pdf', rangeSaved, [[1], [2, 3]]);

await setRanges(page, '3, 1');
step('ranges 3,1 preview', { preview: await page.locator('[data-split-preview]').innerText() });
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 1);
const rangeOrderSaved = await downloadLinks(page, 'simple3-range-order');
await verifyOutputs('simple-3p ranges 3,1 order', 'simple-3p.pdf', rangeOrderSaved, [[3, 1]]);

await setRanges(page, '');
step('ranges empty preview', { preview: await page.locator('[data-split-preview]').innerText() });
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
const emptyError = await page.locator('[data-error]').filter({ hasText: 'Enter at least one page or range' }).innerText().catch(() => '');
step('ranges empty run', { error: emptyError });

// ---------- visual breaks ----------
await setRanges(page, '1');
await page.getByRole('button', { name: 'Break after page 2', exact: true }).click();
step('break after 2', {
  mode: await modeSelect(page).inputValue(),
  ranges: await rangesInput(page).inputValue(),
  preview: await page.locator('[data-split-preview]').innerText(),
  pressed: await page.getByRole('button', { name: /Break after page 2/ }).getAttribute('aria-pressed'),
});
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 2);
const breakSaved = await downloadLinks(page, 'simple3-breaks');
await verifyOutputs('simple-3p break after 2', 'simple-3p.pdf', breakSaved, [[1, 2], [3]]);

await page.getByRole('button', { name: /Break after page 1/ }).click();
step('break after 1+2', {
  ranges: await rangesInput(page).inputValue(),
  preview: await page.locator('[data-split-preview]').innerText(),
});
await page.getByRole('button', { name: /Break after page 1/ }).click();
step('break after 1 toggled off', {
  ranges: await rangesInput(page).inputValue(),
  pressed1: await page.getByRole('button', { name: /Break after page 1/ }).getAttribute('aria-pressed'),
});

await setMode(page, 'every-n');
step('mode switch resets breaks', {
  pressed: await page.locator('[data-split-breaks] button[aria-pressed="true"]').count(),
});

// ---------- upload again / clear / start over ----------
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await page.locator('[data-split-breaks] button').nth(10).waitFor();
step('upload again twelve', {
  meta: await page.locator('[data-generic-meta]').innerText(),
  breaks: await page.locator('[data-split-breaks] button').count(),
  clearSelectionReachable: await page.getByRole('button', { name: 'Clear selection', exact: true }).isVisible(),
});

await loadFile(page, path.resolve(`${CORPUS}/simple-3p.pdf`));
await page.locator('[data-split-breaks] button').first().waitFor();
await setMode(page, 'pages');
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 3);
await page.getByRole('button', { name: 'Start over' }).click();
step('start over', {
  status: await page.locator('[data-status]').innerText(),
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
  mode: await modeSelect(page).inputValue(),
  per: await perInput(page).inputValue(),
  ranges: await rangesInput(page).inputValue(),
  chooseVisible: await page.getByRole('button', { name: 'Choose PDF', exact: true }).isVisible(),
});

await checkEnvironment(session, 'modes');
writeReport('report-modes.json', { log });
await browser.close();
