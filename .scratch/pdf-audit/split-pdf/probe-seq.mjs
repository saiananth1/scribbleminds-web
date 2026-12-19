// Reproduce the final audit-modes sequence.
import path from 'node:path';
import { CORPUS, open, loadFile, waitForWorkspace, waitForResults, setMode, setPer, setRanges } from './lib.mjs';

const session = await open();
const { page, browser } = session;
await loadFile(page, path.resolve(`${CORPUS}/simple-3p.pdf`));
await waitForWorkspace(page);
await page.locator('[data-split-breaks] button').first().waitFor();
await page.waitForTimeout(1200);
// range/break activity like the audit
await setMode(page, 'ranges');
await setRanges(page, '1');
await page.getByRole('button', { name: 'Break after page 2', exact: true }).click();
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 2);
console.log('after break run: mode', await page.locator('select[name=mode]').inputValue(), 'ranges', await page.locator('input[name=ranges]').inputValue());
await page.getByRole('button', { name: /Break after page 1/ }).click();
console.log('after break1 on: ranges', await page.locator('input[name=ranges]').inputValue());
await page.getByRole('button', { name: /Break after page 1/ }).click();
console.log('after break1 off: ranges', await page.locator('input[name=ranges]').inputValue());
await setMode(page, 'every-n');
console.log('after setMode every-n: mode', await page.locator('select[name=mode]').inputValue(), 'per', await page.locator('input[name=per]').inputValue(), 'runVisible', await page.getByRole('button', { name: 'Split PDF', exact: true }).isVisible());
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await page.locator('[data-split-breaks] button').nth(10).waitFor();
console.log('after load twelve: mode', await page.locator('select[name=mode]').inputValue(), 'per', await page.locator('input[name=per]').inputValue(), 'ranges', await page.locator('input[name=ranges]').inputValue());
console.log('preview:', await page.locator('[data-split-preview]').innerText());
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await page.waitForTimeout(3000);
console.log('error:', await page.locator('[data-error]').innerText().catch(() => '(none)'));
console.log('links:', await page.locator('[data-result-list] a').count(), 'hidden', await page.locator('[data-results]').isHidden());
console.log('preview now:', await page.locator('[data-split-preview]').innerText());
await browser.close();
