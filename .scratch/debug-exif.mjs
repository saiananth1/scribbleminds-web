import { chromium, webkit } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const base = 'http://127.0.0.1:49995';
const fixture = fileURLToPath(new URL('../tests/fixtures/examples/batch-rotate/oriented.jpg', import.meta.url));
for (const [name, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch();
  const page = await browser.newPage();
  await page.goto(`${base}/image-tools/batch-rotate/`);
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.locator('#wb-batch-rotate-degrees').fill('0');
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download oriented-transformed.png', exact: true });
  await link.waitFor({ state: 'visible', timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const bytes = await readFile((await download.path()));
  const meta = await sharp(bytes).metadata();
  console.log(name, JSON.stringify({ format: meta.format, w: meta.width, h: meta.height, exifLen: meta.exif?.length ?? 0, exifHex: meta.exif ? Buffer.from(meta.exif).toString('hex') : '' }));
  await browser.close();
}
