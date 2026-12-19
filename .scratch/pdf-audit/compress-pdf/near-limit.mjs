import path from 'node:path';
import { OUT, compress, launch, open, readUi, selectFile, settle } from './harness.mjs';

const browser = await launch();
const { page, logs } = await open(browser);
await selectFile(page, path.join(OUT, 'fixtures/near-limit-9.9mb.pdf'));
const settled = await settle(page, 90000);
const run = await compress(page, { level: 'basic', savePath: path.join(OUT, 'near-limit-out.pdf') });
console.log(JSON.stringify({ settled, ui: run.ui, dl: run.download, logs }, null, 2));
await page.screenshot({ path: path.join(OUT, 'near-limit.png'), fullPage: true });
await browser.close();
