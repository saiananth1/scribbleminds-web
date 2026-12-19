// Probe: break-button click after a run does not clear results -> run stays hidden.
import path from 'node:path';
import { CORPUS, open, loadFile, waitForWorkspace, waitForSplitReady, waitForResults, runButton } from './lib.mjs';

const session = await open();
const { page, browser } = session;
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await waitForWorkspace(page);
await waitForSplitReady(page);
await page.waitForTimeout(800);
await runButton(page).click();
await waitForResults(page, 12);
console.log('after run: runVisible', await runButton(page).isVisible(), 'resultsHidden', await page.locator('[data-results]').isHidden());
await page.getByRole('button', { name: 'Break after page 2', exact: true }).click();
console.log('after break click: mode', await page.locator('select[name=mode]').inputValue(), 'ranges', await page.locator('input[name=ranges]').inputValue());
console.log('preview:', await page.locator('[data-split-preview]').innerText());
console.log('runVisible', await runButton(page).isVisible(), 'resultsHidden', await page.locator('[data-results]').isHidden(), 'links', await page.locator('[data-result-list] a').count());
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/probe-break-after-run.png', fullPage: true });
// is there another way to run without changing a setting?
await page.keyboard.press('Enter');
await page.waitForTimeout(1000);
console.log('after Enter: resultsHidden', await page.locator('[data-results]').isHidden(), 'links', await page.locator('[data-result-list] a').count());
await browser.close();
