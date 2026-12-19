// Probe Clear selection visibility after a run.
import path from 'node:path';
import { CORPUS, open, loadFile, waitForWorkspace, waitForSplitReady, waitForResults, runButton } from './lib.mjs';

const session = await open();
const { page, browser } = session;
await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
await waitForWorkspace(page);
await waitForSplitReady(page);
await page.waitForTimeout(800);
const dump = () => page.evaluate(() => [...document.querySelectorAll('button')]
  .filter((b) => b.textContent.trim() === 'Clear selection')
  .map((b) => {
    const r = b.getBoundingClientRect();
    const chain = [];
    for (let el = b; el; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') { chain.push(`${el.tagName}.${el.className} display:none`); break; }
    }
    return { visible: !!b.offsetParent && r.width > 0, rect: { left: Math.round(r.left), top: Math.round(r.top) }, chain };
  }));
console.log('before run:', JSON.stringify(await dump()));
await runButton(page).click();
await waitForResults(page, 12);
console.log('after run:', JSON.stringify(await dump()));
const visible = page.getByRole('button', { name: 'Clear selection', exact: true });
console.log('role visible:', await visible.isVisible(), 'count', await visible.count());
if (await visible.isVisible()) {
  await visible.click();
  await page.waitForTimeout(500);
  console.log('after click: workspaceHidden', await page.locator('[data-generic-workspace]').isHidden(), 'chooseVisible', await page.getByRole('button', { name: 'Choose PDF', exact: true }).isVisible());
}
await browser.close();
