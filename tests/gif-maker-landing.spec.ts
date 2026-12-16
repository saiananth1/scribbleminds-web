import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Worked example fixtures (probe-generated in .scratch/gif-maker-probe/probe-gif-maker.mjs):
// three 200 x 100 PNGs, green ground (51,153,51) with a magenta block
// (255,51,204) at the top, middle, then bottom. All colour components are
// multiples of 51, so they are exact entries in the encoder's palette.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/gif-maker/${name}`, import.meta.url));
const frame1 = example('frame-1.png');
const frame2 = example('frame-2.png');
const frame3 = example('frame-3.png');

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pagePixel(buffer: Buffer, page: number, x: number, y: number) {
  const { data, info } = await sharp(buffer, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function makeGif(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download animated.gif', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('animated.gif');
  return readFile((await download.path())!);
}

async function chooseFrames(page: Page, files: string[]) {
  await page.locator('input[type=file]').setInputFiles(files);
  await page.getByLabel(/Output width/).fill('100');
  await page.getByLabel(/Frame delay/).fill('300');
}

test('gif-maker landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/gif-maker/');
});

test('gif-maker fixtures run through the real controls: 100x50, 3 pages, 300ms delays, infinite loop', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/gif-maker/');
  await chooseFrames(page, [frame1, frame2, frame3]);

  const gif = await makeGif(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Encoded 3-frame GIF89a (100 × 50,');
  await expect(sharp(gif).metadata()).resolves.toMatchObject({
    format: 'gif',
    width: 100,
    height: 50,
    pages: 3,
    loop: 0,
    delay: [300, 300, 300],
  });

  // The magenta block falls top -> middle -> bottom across the three pages.
  expect(await pagePixel(gif, 0, 2, 2)).toEqual([51, 153, 51, 255]);
  expect(await pagePixel(gif, 0, 50, 15)).toEqual([255, 51, 204, 255]);
  expect(await pagePixel(gif, 0, 50, 35)).toEqual([51, 153, 51, 255]);
  expect(await pagePixel(gif, 1, 50, 25)).toEqual([255, 51, 204, 255]);
  expect(await pagePixel(gif, 1, 50, 10)).toEqual([51, 153, 51, 255]);
  expect(await pagePixel(gif, 2, 50, 35)).toEqual([255, 51, 204, 255]);
  expect(await pagePixel(gif, 2, 50, 10)).toEqual([51, 153, 51, 255]);

  // The code checks only for an empty selection: one image encodes as one frame.
  await page.goto('/image-tools/gif-maker/');
  await chooseFrames(page, [frame1]);
  const single = await makeGif(page);
  await expect(sharp(single).metadata()).resolves.toMatchObject({
    format: 'gif',
    width: 100,
    height: 50,
    pages: 1,
    loop: 0,
    delay: [300],
  });
});

test('gif-maker refuses an empty selection and an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/gif-maker/');
  await page.locator('input[type=file]').setInputFiles([frame1]);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose 2 or more images to animate into a GIF.');
  await expect(page.getByRole('link', { name: 'Download animated.gif' })).toHaveCount(0);

  // A file that cannot be decoded as an image stops the run with no GIF download.
  await page.goto('/image-tools/gif-maker/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') },
    { name: 'frame-2.png', mimeType: 'image/png', buffer: await readFile(frame2) },
  ]);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Download animated.gif' })).toHaveCount(0);
});

test('gif-maker landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gif-maker/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gif-maker stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gif-maker/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.am-strip')).toHaveCount(0);
});
