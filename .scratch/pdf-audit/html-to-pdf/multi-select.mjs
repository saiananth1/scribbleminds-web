import path from 'node:path';
import { launch, open, readUi, FIXTURES, OUT, shot, saveJson } from './harness.mjs';
const browser = await launch();
const { page, logs, context } = await open(browser);
await page.setInputFiles('input[data-file]', [path.join(FIXTURES, 'rich-western.html'), path.join(FIXTURES, 'title-only.html')]);
await page.waitForTimeout(600);
const ui = await readUi(page);
await shot(page, 'multi-select-rejected.png');
// whitespace-only html via file chooser
await page.setInputFiles('input[data-file]', { name: 'blank.html', mimeType: 'text/html', buffer: Buffer.from('   \n\t  ') });
await page.waitForTimeout(600);
const blank = await readUi(page);
console.log(JSON.stringify({ multiSelect: { groupError: ui.groupError, selectedFiles: ui.selectedFiles, workspaceVisible: ui.workspaceVisible }, whitespaceOnly: { groupError: blank.groupError, selectedFiles: blank.selectedFiles }, logs }, null, 2));
saveJson('multi-select-results.json', { ui, blank, logs });
await context.close();
await browser.close();
