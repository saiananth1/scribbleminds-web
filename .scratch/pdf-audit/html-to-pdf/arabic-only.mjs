import path from 'node:path';
import sharp from 'sharp';
import { launch, open, convert, verifyPdf, OUT } from './harness.mjs';

const browser = await launch();
const { context, page, logs } = await open(browser);
const html = '<!doctype html><html><head><title>Arabic</title></head><body><p>مرحبا بالعالم</p><p>Hello world</p></body></html>';
await page.setInputFiles('input[data-file]', { name: 'arabic.html', mimeType: 'text/html', buffer: Buffer.from(html) });
await page.waitForTimeout(700);
const result = await convert(page, { savePath: path.join(OUT, 'arabic-only.pdf') });
const verified = await verifyPdf(result.download.path);
await page.getByRole('button', { name: 'Export As' }).click();
const item = page.locator('[data-compress-export-menu] button', { hasText: 'Image (.png)' });
const [download] = await Promise.all([page.waitForEvent('download'), item.first().click()]);
await download.saveAs(path.join(OUT, 'arabic-only.png'));
await sharp(path.join(OUT, 'arabic-only.png')).extract({ left: 60, top: 90, width: 500, height: 120 }).resize({ width: 2000, kernel: 'nearest' }).toFile(path.join(OUT, 'arabic-only-zoom.png'));
console.log(JSON.stringify({ error: result.ui.error, pageCount: verified.pageCount, text: verified.text, logs }, null, 2));
await context.close();
await browser.close();
