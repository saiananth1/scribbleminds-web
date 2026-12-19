// Probe every-n on twelve-pages after prior ranges/breaks activity.
import path from 'node:path';
import { CORPUS, open, loadFile, waitForWorkspace, setMode, setPer } from './lib.mjs';

const session = await open();
const { page, browser } = session;
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await waitForWorkspace(page);
await page.locator('[data-split-breaks] button').nth(10).waitFor();
console.log('mode', await page.locator('select[name=mode]').inputValue(), 'per', await page.locator('input[name=per]').inputValue(), 'ranges', await page.locator('input[name=ranges]').inputValue());
console.log('preview', await page.locator('[data-split-preview]').innerText());
await setMode(page, 'every-n');
await setPer(page, 2);
console.log('preview2', await page.locator('[data-split-preview]').innerText());
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await page.waitForTimeout(4000);
console.log('error:', await page.locator('[data-error]').innerText().catch(() => '(none)'));
console.log('busy:', await page.locator('form[data-browser-tool]').getAttribute('aria-busy'));
console.log('links:', await page.locator('[data-result-list] a').count());
console.log('results hidden:', await page.locator('[data-results]').isHidden());
console.log('status:', await page.locator('[data-status]').innerText());
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/probe-twelve-everyn.png', fullPage: true });
await browser.close();
