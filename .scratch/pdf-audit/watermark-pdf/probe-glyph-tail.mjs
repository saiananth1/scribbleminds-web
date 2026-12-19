// Edge probe: remaining whitelisted glyphs (tail beyond maxlength) encode and extract.
import { chromium } from 'playwright';
import path from 'node:path';
import { CORPUS, DL, launch, open, upload, waitForFileState, setText, run, downloadFirst, verifyWatermark } from './lib.mjs';

const browser = await launch();
const logs = [];
const page = await open(browser, { logs });
await upload(page, path.join(CORPUS, 'one-page.pdf'));
await waitForFileState(page);
const tail = '¯°±²³´µ¶·¸¹º»¼½¾¿ ×÷ –—‘’“”•…€';
console.log('tail length', tail.length);
await setText(page, tail);
await page.waitForTimeout(400);
const value = await page.locator('input[name=text]').inputValue();
const inline = await page.evaluate(() => document.querySelector('[data-option-error]')?.textContent?.trim() ?? '');
const outcome = await run(page);
console.log('TAIL:', outcome.outcome, JSON.stringify(outcome.error), 'inline:', JSON.stringify(inline), 'valueLen:', value.length);
if (outcome.outcome === 'result') {
  const saved = await downloadFirst(page, path.join(DL, 'edge-glyph-tail.pdf'));
  const verify = await verifyWatermark({ inputFile: path.join(CORPUS, 'one-page.pdf'), outputFile: saved.path, text: tail });
  console.log('TAIL VERIFY:', verify.ok ? 'ok' : JSON.stringify(verify.problems));
}
console.log('LOGS', JSON.stringify(logs));
await page.close();
await browser.close();
