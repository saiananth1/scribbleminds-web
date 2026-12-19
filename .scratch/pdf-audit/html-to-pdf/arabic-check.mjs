import path from 'node:path';
import sharp from 'sharp';
import { launch, open, selectFile, convert, FIXTURES, OUT } from './harness.mjs';

const browser = await launch();
const { context, page, logs } = await open(browser);
await selectFile(page, path.join(FIXTURES, 'unicode-mix.html'));
await page.waitForTimeout(700);
const result = await convert(page, { savePath: path.join(OUT, 'arabic-check.pdf') });
await page.getByRole('button', { name: 'Export As' }).click();
const item = page.locator('[data-compress-export-menu] button', { hasText: 'Image (.png)' });
const [download] = await Promise.all([page.waitForEvent('download'), item.first().click()]);
const pngPath = path.join(OUT, 'arabic-check.png');
await download.saveAs(pngPath);
// Crop the first text line region (y ~120-160 in a 1224x1584 letter render) and upscale 4x.
await sharp(pngPath).extract({ left: 60, top: 100, width: 760, height: 70 }).resize({ width: 3040, kernel: 'nearest' }).toFile(path.join(OUT, 'arabic-check-zoom.png'));
console.log(JSON.stringify({ error: result.ui.error, logs }));
await context.close();
await browser.close();
