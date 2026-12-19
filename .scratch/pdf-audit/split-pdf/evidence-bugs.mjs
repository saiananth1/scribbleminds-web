// Reproduce the three reported bugs with screenshots.
import path from 'node:path';
import {
  CORPUS, open, checkEnvironment, loadFile, waitForWorkspace, waitForSplitReady,
  waitForResults, waitForError, writeReport, setMode, setPer, runButton,
} from './lib.mjs';

const session = await open();
const { page, browser } = session;
const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, JSON.stringify(detail).slice(0, 500)); };

// Bug 1: break button after a run leaves results and hides Split.
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await waitForWorkspace(page);
await waitForSplitReady(page);
await page.waitForTimeout(800);
await runButton(page).click();
await waitForResults(page, 12);
await page.getByRole('button', { name: 'Break after page 2', exact: true }).click();
await page.waitForTimeout(300);
const bug1 = {
  preview: await page.locator('[data-split-preview]').innerText(),
  runVisible: await runButton(page).isVisible(),
  resultsHidden: await page.locator('[data-results]').isHidden(),
  staleLinks: await page.locator('[data-result-list] a').count(),
};
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/bug1-break-after-run.png', fullPage: true });
step('bug1', bug1);

// Bug 2: 30-file cap error guidance outside Custom ranges.
await loadFile(page, path.resolve(`${CORPUS}/sixty-pages.pdf`));
await waitForWorkspace(page);
await page.waitForTimeout(1500);
await setMode(page, 'pages');
await runButton(page).click();
const bug2pages = await waitForError(page);
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/bug2-cap-error-every-page.png', fullPage: true });
await setMode(page, 'every-n');
await setPer(page, 1);
await runButton(page).click();
const bug2per = await waitForError(page);
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/bug2-cap-error-every-n.png', fullPage: true });
step('bug2', { everyPage: bug2pages, everyN: bug2per });

// Bug 3: fractional pages per file previews a plan but cannot run.
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await waitForWorkspace(page);
await waitForSplitReady(page);
await page.waitForTimeout(800);
await setMode(page, 'every-n');
await setPer(page, 2.5);
await page.waitForTimeout(200);
const preview3 = await page.locator('[data-split-preview]').innerText();
await runButton(page).click();
await page.waitForTimeout(600);
const bug3 = {
  preview: preview3,
  errorSummary: (await page.locator('[data-error]').innerText()).trim(),
  inline: (await page.locator('[data-option-error]').filter({ hasText: 'valid value' }).innerText().catch(() => '')).trim(),
  resultsHidden: await page.locator('[data-results]').isHidden(),
};
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/bug3-fractional-per.png', fullPage: true });
step('bug3', bug3);

await checkEnvironment(session, 'evidence');
writeReport('report-evidence.json', { log });
await browser.close();
