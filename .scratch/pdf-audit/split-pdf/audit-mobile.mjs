// split-pdf: functional smoke on a 390x844 mobile viewport.
import path from 'node:path';
import {
  CORPUS, issue, open, checkEnvironment, loadFile, waitForWorkspace, waitForSplitReady,
  waitForResults, downloadLinks, verifyOutputs, writeReport, setMode, setRanges, runButton,
} from './lib.mjs';

const session = await open({ viewport: { width: 390, height: 844 } });
const { page, browser } = session;
const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)); };

await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await waitForWorkspace(page);
await waitForSplitReady(page);
await page.waitForTimeout(800);

step('mobile loaded', {
  meta: await page.locator('[data-generic-meta]').innerText(),
  breakButtons: await page.locator('[data-split-breaks] button').count(),
  breakBoxes: await page.locator('[data-split-breaks] button').evaluateAll((els) => els.slice(0, 3).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: el.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) };
  })),
  runBox: await runButton(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), width: Math.round(r.width) };
  }),
});

// break button works on mobile
await page.getByRole('button', { name: 'Break after page 2', exact: true }).click();
step('mobile break after 2', {
  mode: await page.locator('select[name=mode]').inputValue(),
  ranges: await page.locator('input[name=ranges]').inputValue(),
});

// ranges mode input + run + downloads
await setMode(page, 'ranges');
await setRanges(page, '1-2; 5');
await runButton(page).click();
await waitForResults(page, 2, 120000);
const saved = await downloadLinks(page, 'mobile');
await verifyOutputs('mobile ranges 1-2;5', 'twelve-pages.pdf', saved, [[1, 2], [5]]);

step('mobile results', {
  links: await page.locator('[data-result-list] a').count(),
  zipVisible: await page.getByRole('button', { name: 'Download all (.zip)' }).isVisible(),
  startOverVisible: await page.getByRole('button', { name: 'Start over' }).isVisible(),
});
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/mobile-results.png', fullPage: true });

// start over on mobile
await page.getByRole('button', { name: 'Start over' }).click();
step('mobile start over', {
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
  chooseVisible: await page.getByRole('button', { name: 'Choose PDF', exact: true }).isVisible(),
});

await checkEnvironment(session, 'mobile');
writeReport('report-mobile.json', { log });
await browser.close();
