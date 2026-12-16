import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: a generated 240 × 120 px PNG with four different quadrants
// (top-left red, top-right blue, bottom-left amber, bottom-right green), so a
// left-to-right mirror and a top-to-bottom mirror move different corner pixels.
const exampleSource = fileURLToPath(new URL('./fixtures/examples/flip-image/halves.png', import.meta.url));
const exampleLeftToRight = fileURLToPath(new URL('./fixtures/examples/flip-image/flipped-left-to-right.png', import.meta.url));
const exampleTopToBottom = fileURLToPath(new URL('./fixtures/examples/flip-image/flipped-top-to-bottom.png', import.meta.url));

const RED = [224, 49, 49, 255];
const BLUE = [37, 99, 235, 255];
const AMBER = [245, 180, 0, 255];
const GREEN = [22, 163, 74, 255];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function corners(buffer: Buffer) {
  return {
    topLeft: await pixel(buffer, 0, 0),
    topRight: await pixel(buffer, 239, 0),
    bottomLeft: await pixel(buffer, 0, 119),
    bottomRight: await pixel(buffer, 239, 119),
  };
}

async function flip(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Flip image', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('flip-image landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/flip-image/');
});

test('flip-image test fixture runs through the real controls: both directions swap the published corners, dimensions unchanged, published limits enforced', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/flip-image/');
  await page.locator('input[type=file]').setInputFiles(exampleSource);

  // Default direction is Left to right: top-left red becomes the blue from the top-right.
  await expect(page.getByLabel('Flip direction', { exact: true })).toHaveValue('horizontal');
  const leftToRight = await flip(page, 'halves-flip.png');
  await expect(sharp(leftToRight).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  await expect(corners(leftToRight)).resolves.toEqual({ topLeft: BLUE, topRight: RED, bottomLeft: GREEN, bottomRight: AMBER });

  // Top to bottom on the same loaded file: top-left red becomes the amber from the bottom-left.
  await page.getByLabel('Flip direction', { exact: true }).selectOption('vertical');
  const topToBottom = await flip(page, 'halves-flip.png');
  await expect(sharp(topToBottom).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  await expect(corners(topToBottom)).resolves.toEqual({ topLeft: AMBER, topRight: GREEN, bottomLeft: RED, bottomRight: BLUE });

  // An image over the 4,096 px cap is refused with the published message.
  await page.goto('/image-tools/flip-image/');
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.png', mimeType: 'image/png', buffer: wide });
  await page.getByRole('button', { name: 'Flip image', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // A non-image named .png is refused as unreadable, not flipped.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.getByRole('button', { name: 'Flip image', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('flip-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/flip-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for flip-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/flip-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fi-layout')).toHaveCount(0);
});
