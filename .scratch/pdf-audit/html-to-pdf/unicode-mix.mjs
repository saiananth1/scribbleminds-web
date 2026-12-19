import fs from 'node:fs';
import path from 'node:path';
import { launch, open, selectFile, convert, verifyPdf, FIXTURES, OUT } from './harness.mjs';

const browser = await launch();
const { context, page, logs } = await open(browser);
const tokens = ['Привет', 'Москва', 'مرحبا', 'สวัสดี', 'Tiếng Việt', 'Café', '₹1,250', '₺420'];
await selectFile(page, path.join(FIXTURES, 'unicode-mix.html'));
await page.waitForTimeout(800);
const result = await convert(page, { savePath: path.join(OUT, 'unicode-mix.pdf') });
const entry = { error: result.ui.error, download: result.download?.suggestedFilename, logs };
if (result.download) {
  const verified = await verifyPdf(result.download.path);
  entry.pageCount = verified.pageCount;
  entry.text = verified.text;
  entry.missingTokens = tokens.filter((t) => !verified.text.includes(t));
  entry.replacementOrControl = /[\u0000-\u001f\ufffd]/.test(verified.text);
  fs.writeFileSync(path.join(OUT, 'unicode-mix-extraction.txt'), verified.text);

  // Rendered page via the tool's own Export As > Image (.png) control.
  await page.getByRole('button', { name: 'Export As' }).click();
  const item = page.locator('[data-compress-export-menu] button', { hasText: 'Image (.png)' });
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), item.first().click()]);
  await download.saveAs(path.join(OUT, 'unicode-mix-export.png'));
  entry.rendered = path.join(OUT, 'unicode-mix-export.png');
}
console.log(JSON.stringify(entry, null, 2));
await context.close();
await browser.close();
