import { chromium, webkit } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const base = 'http://127.0.0.1:49995';
const fixture = fileURLToPath(new URL('../tests/fixtures/examples/svg-to-png/external.svg', import.meta.url));
for (const [name, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch();
  const page = await browser.newPage();
  const reqs = [];
  page.on('request', (r) => { if (!r.url().startsWith(base)) reqs.push(r.url()); });
  await page.goto(`${base}/image-tools/svg-to-png/`);
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: 'Download image external.png', exact: true });
  await link.waitFor({ state: 'visible', timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const bytes = await readFile(await download.path());
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 4)];
  const colours = new Map();
  for (let i = 0; i < data.length; i += 4) { const k = [...data.subarray(i, i + 4)].join(','); colours.set(k, (colours.get(k) ?? 0) + 1); }
  console.log(name, 'bytes', bytes.length, 'externalReqs', reqs.slice(0, 3), 'px40,16', px(40, 16), 'px32,0', px(32, 0), 'top', [...colours.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4));
  await browser.close();
}
