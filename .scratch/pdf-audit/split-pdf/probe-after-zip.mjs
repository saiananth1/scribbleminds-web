// Probe state after zip download.
import path from 'node:path';
import { CORPUS, open, loadFile, waitForWorkspace, waitForResults, downloadLinks } from './lib.mjs';

const session = await open();
const { page, browser } = session;
await loadFile(page, path.resolve(`${CORPUS}/simple-3p.pdf`));
await waitForWorkspace(page);
await page.locator('[data-split-breaks] button').first().waitFor();
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 3);
await downloadLinks(page, 'probe2');
const [zipDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all (.zip)' }).click()]);
await zipDownload.saveAs('.scratch/pdf-audit/split-pdf/downloads/probe2.zip');
console.log('url after zip:', page.url());
const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => ({ text: b.innerText.trim().slice(0, 40), visible: !!b.offsetParent, disabled: b.disabled })));
console.log(JSON.stringify(buttons, null, 2));
const run = page.getByRole('button', { name: 'Split PDF', exact: true });
console.log('run count:', await run.count(), 'visible:', await run.isVisible().catch((e) => String(e)));
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/probe-after-zip.png', fullPage: true });
await browser.close();
