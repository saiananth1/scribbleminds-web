import path from 'node:path';
import { OUT, launch, open, readUi, selectFile, settle } from './harness.mjs';
const browser = await launch();
const { page, logs } = await open(browser);
await selectFile(page, path.join(OUT, 'fixtures/zero-page.pdf'));
await settle(page, 30000).catch(() => {});
const before = await readUi(page);
let after = null;
if (await page.locator('[data-run]').isVisible().catch(() => false)) {
  await page.click('[data-run]');
  await page.waitForTimeout(3000);
  after = await readUi(page);
}
console.log(JSON.stringify({ before, after, logs }, null, 2));
await page.screenshot({ path: path.join(OUT, 'zero-page.png'), fullPage: true });
await browser.close();
