import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Worked example fixtures (probe-generated in .scratch/gif-maker-probe/):
// three 240 x 120 PNGs, blue ground (51,51,204) with an amber block
// (255,204,51) on the left, middle, then right. All colour components are
// multiples of 51, so they are exact entries in the encoder's palette.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/gif-maker-media/${name}`, import.meta.url));
const frame1 = example('frame-1.png');
const frame2 = example('frame-2.png');
const frame3 = example('frame-3.png');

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
  await page.getByLabel('Width', { exact: true }).fill('120');
  await page.getByLabel('Delay Ms', { exact: true }).fill('500');
}

test('gif-maker-media landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/gif-maker-media/');
});

test('gif-maker-media fixtures run through the real controls: 120x60, 3 pages, 500ms delays, infinite loop', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/gif-maker-media/');
  await chooseFrames(page, [frame1, frame2, frame3]);

  const gif = await makeGif(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Encoded 3-frame GIF89a (120 × 60,');
  await expect(sharp(gif).metadata()).resolves.toMatchObject({
    format: 'gif',
    width: 120,
    height: 60,
    pages: 3,
    loop: 0,
    delay: [500, 500, 500],
  });

  // The amber block moves left -> middle -> right across the three pages.
  expect(await pagePixel(gif, 0, 4, 4)).toEqual([51, 51, 204, 255]);
  expect(await pagePixel(gif, 0, 24, 30)).toEqual([255, 204, 51, 255]);
  expect(await pagePixel(gif, 1, 60, 30)).toEqual([255, 204, 51, 255]);
  expect(await pagePixel(gif, 1, 24, 30)).toEqual([51, 51, 204, 255]);
  expect(await pagePixel(gif, 2, 96, 30)).toEqual([255, 204, 51, 255]);
  expect(await pagePixel(gif, 2, 60, 30)).toEqual([51, 51, 204, 255]);

  // The code checks only for an empty selection: one image encodes as one frame.
  await page.goto('/media-tools/gif-maker-media/');
  await chooseFrames(page, [frame1]);
  const single = await makeGif(page);
  await expect(sharp(single).metadata()).resolves.toMatchObject({
    format: 'gif',
    width: 120,
    height: 60,
    pages: 1,
    loop: 0,
    delay: [500],
  });
});

test('gif-maker-media refuses an empty selection and an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/gif-maker-media/');
  await page.locator('input[type=file]').setInputFiles([frame1]);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose two or more images to animate into a GIF.');
  await expect(page.getByRole('link', { name: 'Download animated.gif' })).toHaveCount(0);

  // A file that cannot be decoded as an image stops the run with no GIF download.
  await page.goto('/media-tools/gif-maker-media/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') },
    { name: 'frame-2.png', mimeType: 'image/png', buffer: await readFile(frame2) },
  ]);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Download animated.gif' })).toHaveCount(0);
});

test('gif-maker-media landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/gif-maker-media/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gif-maker-media stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gif-maker-media/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gm-strip')).toHaveCount(0);
});
