import path from 'node:path';
import { OUT, compress, launch, open, readUi, selectFile, settle } from './harness.mjs';

const browser = await launch();
for (const mb of [1, 5, 9]) {
  const { page } = await open(browser);
  await selectFile(page, path.join(OUT, `fixtures/padded-${mb}mb.pdf`));
  await settle(page, 60000);
  const run = await compress(page, { level: 'basic', savePath: path.join(OUT, `padded-${mb}mb-out.pdf`) });
  console.log(mb, 'MB →', JSON.stringify({ summary: run.ui.summary, ready: run.ui.readyText, dl: run.download?.suggestedFilename }));
  await page.close();
}
await browser.close();
