import fs from 'node:fs';
import path from 'node:path';
import { OUT, compress, launch, open, saveJson, selectFile, settle } from './harness.mjs';

const browser = await launch();
const { page, logs } = await open(browser);
const results = {};

await selectFile(page, '.scratch/pdf-edge-corpus/files/sixty-pages.pdf');
await settle(page, 120000);
const run = await compress(page, { level: 'basic', savePath: path.join(OUT, 'sixty-out.pdf'), timeout: 180000 });
results.compress = run.ui;

// Export As on a 60-page result should surface the 30-page cap.
await page.getByRole('button', { name: 'Export As' }).click();
await page.getByRole('menuitem', { name: 'Image (.jpg)' }).click();
await page.waitForTimeout(3000);
results.exportError = await page.locator('[data-error-summary] [data-error]').innerText().catch(() => '');
results.exportStatus = await page.locator('[data-status]').innerText().catch(() => '');
await page.screenshot({ path: path.join(OUT, 'sixty-export-error.png'), fullPage: true });

// Print icon on a 60-page result should surface the 30-page cap.
await page.getByRole('button', { name: /^Print result/ }).click();
await page.waitForTimeout(3000);
results.printError = await page.locator('[data-error-summary] [data-error]').innerText().catch(() => '');
await page.screenshot({ path: path.join(OUT, 'sixty-print-error.png'), fullPage: true });

// Keyboard behaviour of the download split menu.
await page.locator('[data-compress-download-split] button[aria-haspopup="menu"]').focus();
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
results.menuExpanded = await page.locator('[data-compress-download-split] button[aria-haspopup="menu"]').getAttribute('aria-expanded');
results.menuFocus = await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 40));
await page.keyboard.press('ArrowDown');
results.menuFocusAfterDown = await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 40));
await page.keyboard.press('Escape');
results.menuExpandedAfterEscape = await page.locator('[data-compress-download-split] button[aria-haspopup="menu"]').getAttribute('aria-expanded');
results.menuFocusAfterEscape = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));

// Uppercase extension and emoji/RTL filename variants.
for (const [label, file] of [
  ['uppercase .PDF', '.scratch/pdf-audit/compress-pdf/fixtures/UPPER.PDF'],
  ['emoji-rtl name', '.scratch/pdf-audit/compress-pdf/fixtures/תסמך-😀-résumé-名前.pdf'],
]) {
  const { page: p2 } = await open(browser);
  await selectFile(p2, path.join(OUT, 'fixtures', path.basename(file)));
  await settle(p2, 60000);
  const r = await compress(p2, { level: 'basic', savePath: path.join(OUT, `weird-${label.replace(/\W+/g, '-')}.pdf`) });
  results[label] = { summary: r.ui.summary, groupError: r.ui.groupError, dl: r.download?.suggestedFilename };
  await p2.screenshot({ path: path.join(OUT, `weird-${label.replace(/\W+/g, '-')}.png`), fullPage: true });
  await p2.close();
}

results.logs = logs;
await browser.close();
saveJson('actions-edge-results.json', results);
console.log(JSON.stringify(results, null, 2));
