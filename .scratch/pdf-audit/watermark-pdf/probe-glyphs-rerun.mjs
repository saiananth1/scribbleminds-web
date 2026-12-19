// Edge probe: every preview-whitelisted special glyph must actually encode at
// run time, and a second run with different text must stamp the new text.
import { chromium } from 'playwright';
import path from 'node:path';
import { CORPUS, DL, launch, open, upload, waitForFileState, setText, run, downloadFirst, verifyWatermark } from './lib.mjs';

const browser = await launch();
const logs = [];
const page = await open(browser, { logs });
await upload(page, path.join(CORPUS, 'one-page.pdf'));
await waitForFileState(page);
const special = 'ÀÁÂÃÄÅ ÆÇÈÉÊËÌÍÎÏ ÐÑÒÓÔÕÖØÙÚÛÜÝÞß àáâãäåæçèéêëìíîï ðñòóôõöøùúûüýþÿ ¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿ ×÷ –—‘’“”•…€';
await setText(page, special);
await page.waitForTimeout(500);
const inline = await page.evaluate(() => document.querySelector('[data-option-error]')?.textContent?.trim() ?? '');
const first = await run(page);
console.log('SPECIAL GLYPHS:', first.outcome, JSON.stringify(first.error), 'inline:', JSON.stringify(inline));
if (first.outcome === 'result') {
  const saved = await downloadFirst(page, path.join(DL, 'edge-special-glyphs.pdf'));
  const verify = await verifyWatermark({ inputFile: path.join(CORPUS, 'one-page.pdf'), outputFile: saved.path, text: special });
  console.log('SPECIAL VERIFY:', verify.ok ? 'ok' : JSON.stringify(verify.problems));
}
// Second run with new text.
await setText(page, 'SECOND RUN');
await page.waitForTimeout(300);
const second = await run(page);
console.log('SECOND RUN:', second.outcome, JSON.stringify(second.error), 'downloads:', JSON.stringify(second.downloadNames), 'notes:', JSON.stringify(second.notes));
if (second.outcome === 'result') {
  const saved = await downloadFirst(page, path.join(DL, 'edge-second-run.pdf'));
  const verify = await verifyWatermark({ inputFile: path.join(CORPUS, 'one-page.pdf'), outputFile: saved.path, text: 'SECOND RUN' });
  console.log('SECOND VERIFY:', verify.ok ? 'ok' : JSON.stringify(verify.problems));
}
console.log('LOGS', JSON.stringify(logs));
await page.close();
await browser.close();
