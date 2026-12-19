// Probe images.pdf split downloads.
import path from 'node:path';
import { CORPUS, open, loadFile, waitForWorkspace, waitForResults } from './lib.mjs';

const session = await open();
const { page, browser } = session;
page.on('download', (d) => console.log('DOWNLOAD', d.suggestedFilename()));
page.on('popup', (p) => console.log('POPUP', p.url()));
await loadFile(page, path.resolve(`${CORPUS}/images.pdf`));
await waitForWorkspace(page);
await page.locator('[data-split-breaks] button').first().waitFor();
console.log('preview', await page.locator('[data-split-preview]').innerText());
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 2);
const links = page.locator('[data-result-list] a');
console.log('links', await links.count());
for (let i = 0; i < await links.count(); i++) {
  console.log(i, await links.nth(i).getAttribute('download'), await links.nth(i).getAttribute('href'), await links.nth(i).innerText());
}
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch((e) => { console.log('no download 1:', String(e).slice(0, 200)); }), links.nth(0).click()]);
if (dl) { await dl.saveAs('.scratch/pdf-audit/split-pdf/downloads/probe-images-1.pdf'); console.log('saved 1'); }
const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch((e) => { console.log('no download 2:', String(e).slice(0, 200)); }), links.nth(1).click()]);
if (dl2) { await dl2.saveAs('.scratch/pdf-audit/split-pdf/downloads/probe-images-2.pdf'); console.log('saved 2'); }
console.log('url now', page.url());
await browser.close();
