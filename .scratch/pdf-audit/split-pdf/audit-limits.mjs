// split-pdf: invalid ranges, 30-file limit, sixty-pages modes.
import path from 'node:path';
import {
  CORPUS, issue, open, checkEnvironment, loadFile, waitForWorkspace, waitForSplitReady,
  waitForResults, waitForError, downloadLinks, verifyOutputs, writeReport,
  setMode, setPer, setRanges, modeSelect, perInput, rangesInput, runButton,
} from './lib.mjs';

const session = await open();
const { page, browser } = session;
const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500)); };

const clickRun = () => runButton(page).click();

// ---------- invalid ranges on twelve-pages ----------
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await waitForWorkspace(page);
await waitForSplitReady(page);
await setMode(page, 'ranges');
const expectedRangeError = 'Use page numbers from 1 to 12 and ascending ranges, such as 1 or 2–4.';
for (const value of ['5-2', '0', '999', 'abc']) {
  await setRanges(page, value);
  await page.waitForTimeout(150);
  const state = {
    value,
    preview: await page.locator('[data-split-preview]').innerText(),
    isError: (await page.locator('[data-split-preview]').getAttribute('data-error')) !== null,
    ariaInvalid: await rangesInput(page).getAttribute('aria-invalid'),
    inline: await page.locator('[data-option-error]').filter({ hasText: 'Use page numbers' }).innerText().catch(() => ''),
  };
  await clickRun();
  await page.waitForTimeout(400);
  state.runBlocked = {
    resultsHidden: await page.locator('[data-results]').isHidden(),
    busy: await page.locator('form[data-browser-tool]').getAttribute('aria-busy'),
    focused: await page.evaluate(() => document.activeElement?.getAttribute('name')),
  };
  step(`invalid range ${value}`, state);
  if (!state.isError || state.preview !== expectedRangeError) issue(`invalid range ${value}: preview`, { preview: state.preview, expected: expectedRangeError });
  if (!state.runBlocked.resultsHidden) issue(`invalid range ${value}: run was not blocked`, state.runBlocked);
}

// recovery
await setRanges(page, '1-2');
await clickRun();
await waitForResults(page, 1);
let saved = await downloadLinks(page, 'twelve-recovery');
await verifyOutputs('twelve recovery 1-2', 'twelve-pages.pdf', saved, [[1, 2]]);

// ---------- 30-file limit boundary ----------
const thirty = Array.from({ length: 30 }, () => '1').join(';');
await setRanges(page, thirty);
await page.waitForTimeout(150);
step('30 groups preview', { preview: await page.locator('[data-split-preview]').innerText() });
await clickRun();
await waitForResults(page, 30);
saved = await downloadLinks(page, 'twelve-thirty');
await verifyOutputs('30 groups allowed', 'twelve-pages.pdf', saved, Array.from({ length: 30 }, () => [1]));

const thirtyOne = Array.from({ length: 31 }, () => '1').join(';');
await setRanges(page, thirtyOne);
await page.waitForTimeout(150);
step('31 groups preview', {
  preview: await page.locator('[data-split-preview]').innerText(),
  isError: (await page.locator('[data-split-preview]').getAttribute('data-error')) !== null,
});
await clickRun();
const capError = await waitForError(page);
step('31 groups run', {
  error: capError,
  resultsHidden: await page.locator('[data-results]').isHidden(),
  links: await page.locator('[data-result-list] a').count(),
});

// ---------- sixty-pages ----------
await loadFile(page, path.resolve(`${CORPUS}/sixty-pages.pdf`));
await waitForWorkspace(page);
await waitForSplitReady(page);
step('sixty loaded', {
  breaks: await page.locator('[data-split-breaks] button').count(),
  note: await page.locator('[data-split-breaks-note]').innerText(),
  preview: (await page.locator('[data-split-preview]').innerText()).slice(0, 200),
});

// ranges: whole document in one file
await setMode(page, 'ranges');
await setRanges(page, '1-60');
await clickRun();
await waitForResults(page, 1);
saved = await downloadLinks(page, 'sixty-range-all');
await verifyOutputs('sixty range 1-60', 'sixty-pages.pdf', saved, [Array.from({ length: 60 }, (_, i) => i + 1)]);

// every-n: 10 pages per file
await setMode(page, 'every-n');
await setPer(page, 10);
await clickRun();
await waitForResults(page, 6);
saved = await downloadLinks(page, 'sixty-per10');
await verifyOutputs('sixty per-10', 'sixty-pages.pdf', saved, [1, 11, 21, 31, 41, 51].map((start) => Array.from({ length: 10 }, (_, i) => start + i)));

// every-n: 2 pages per file = exactly 30 outputs (limit boundary)
await setPer(page, 2);
await clickRun();
await waitForResults(page, 30);
saved = await downloadLinks(page, 'sixty-per2');
await verifyOutputs('sixty per-2 (30 files)', 'sixty-pages.pdf', saved, Array.from({ length: 30 }, (_, g) => [g * 2 + 1, g * 2 + 2]));

// every-n: 1 page per file = 60 outputs, over the cap
await setPer(page, 1);
await page.waitForTimeout(200);
step('sixty per-1 preview', { preview: (await page.locator('[data-split-preview]').innerText()).slice(0, 160) });
await clickRun();
let error = await waitForError(page);
step('sixty per-1 run', { error, mode: await modeSelect(page).inputValue() });

// every page mode: 60 outputs, over the cap
await setMode(page, 'pages');
await page.waitForTimeout(200);
step('sixty pages-mode preview', { preview: (await page.locator('[data-split-preview]').innerText()).slice(0, 160) });
await clickRun();
error = await waitForError(page);
step('sixty pages-mode run', { error, mode: await modeSelect(page).inputValue() });

// per=2.5 fraction
await setMode(page, 'every-n');
await setPer(page, 2.5);
await page.waitForTimeout(150);
step('per=2.5 preview', {
  preview: await page.locator('[data-split-preview]').innerText(),
  isError: (await page.locator('[data-split-preview]').getAttribute('data-error')) !== null,
});
await clickRun();
await page.waitForTimeout(500);
step('per=2.5 run', {
  resultsHidden: await page.locator('[data-results]').isHidden(),
  inline: await perInput(page).locator('xpath=ancestor::*[@data-option]').locator('[data-option-error]').innerText().catch(() => ''),
  error: await page.locator('[data-error]').innerText().catch(() => ''),
});

// negative and huge per
await setPer(page, -1);
await page.waitForTimeout(150);
step('per=-1 preview', {
  preview: await page.locator('[data-split-preview]').innerText(),
  isError: (await page.locator('[data-split-preview]').getAttribute('data-error')) !== null,
});
await setPer(page, 999);
await page.waitForTimeout(150);
step('per=999 preview', { preview: await page.locator('[data-split-preview]').innerText() });
await clickRun();
await waitForResults(page, 1);
saved = await downloadLinks(page, 'sixty-per999');
await verifyOutputs('sixty per-999', 'sixty-pages.pdf', saved, [Array.from({ length: 60 }, (_, i) => i + 1)]);

await checkEnvironment(session, 'limits');
writeReport('report-limits.json', { log });
await browser.close();
