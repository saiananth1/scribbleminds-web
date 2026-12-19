// Probe zoom label timing and clear-selection visibility.
import path from 'node:path';
import { CORPUS, open, loadFile, waitForWorkspace } from './lib.mjs';

const session = await open();
const { page, browser } = session;
await loadFile(page, path.resolve(`${CORPUS}/simple-3p.pdf`));
await waitForWorkspace(page);
await page.locator('[data-split-breaks] button').first().waitFor();
const label = () => page.locator('[data-zoom-label]').innerText();
console.log('label start', await label());
for (let i = 0; i < 3; i++) {
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  for (const ms of [100, 500, 1500]) {
    await page.waitForTimeout(ms);
    console.log(`after + click ${i + 1}, waited ${ms}`, await label());
  }
}
// why is Clear selection hidden?
const why = await page.evaluate(() => {
  const clear = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear selection');
  const chain = [];
  for (let el = clear; el; el = el.parentElement) {
    const cs = getComputedStyle(el);
    chain.push({ tag: el.tagName, cls: el.className, hidden: el.hidden, display: cs.display, visibility: cs.visibility });
  }
  return chain;
});
console.log(JSON.stringify(why, null, 2));
await browser.close();
