import fs from 'node:fs';
import path from 'node:path';
import { open, selectFile, readUi, convert, verifyPdf, launch, shot, FIXTURES, saveJson } from './harness.mjs';

const browser = await launch();
const { page, logs, context } = await open(browser);

const initial = await readUi(page);
console.log('INITIAL', JSON.stringify(initial, null, 2));
console.log('EDITORS', await page.evaluate(() => ({
  textareas: document.querySelectorAll('textarea').length,
  contentEditable: document.querySelectorAll('[contenteditable]').length,
  textInputs: [...document.querySelectorAll('input')].map((i) => `${i.type}:${i.id || i.name || i.dataset.file !== undefined ? 'data-file' : ''}`),
})));
await shot(page, 'explore-initial-desktop.png');

await selectFile(page, path.join(FIXTURES, 'rich-western.html'));
await page.waitForTimeout(1200);
const selected = await readUi(page);
console.log('SELECTED', JSON.stringify(selected, null, 2));
await shot(page, 'explore-selected-desktop.png');

const result = await convert(page, { savePath: path.join('.', 'explore-rich-western.pdf') });
console.log('RESULT', JSON.stringify(result.ui, null, 2));
console.log('DOWNLOAD', JSON.stringify(result.download));
if (result.download) console.log('VERIFIED', JSON.stringify(await verifyPdf(result.download.path), null, 2));
console.log('LOGS', logs);

saveJson('explore-results.json', { initial, selected, result, logs });
await context.close();
await browser.close();
