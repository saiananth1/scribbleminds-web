import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published measured pair: the seeded JPG from photoJpg() below and the PNG this
// tool downloads from it. Both are linked from the landing and asserted here.
const publishedJpg = fileURLToPath(new URL('../public/examples/jpg-to-png/photo-noise.jpg', import.meta.url));
const publishedPng = fileURLToPath(new URL('../public/examples/jpg-to-png/photo-noise.png', import.meta.url));
const flatJpg = fileURLToPath(new URL('./fixtures/image-tools/rgb.jpg', import.meta.url)); // 48 × 24 px, 721 bytes

// Deterministic photo-like JPG: seeded pixels, stored 800x600, EXIF orientation 6.
async function photoJpg() {
  const raw = Buffer.alloc(800 * 600 * 3);
  let seed = 42;
  for (let i = 0; i < raw.length; i += 1) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    raw[i] = (seed >>> 8) & 0xff;
  }
  return sharp(raw, { raw: { width: 800, height: 600, channels: 3 } })
    .jpeg({ quality: 90 })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

async function convert(page: Page) {
  await page.getByRole('button', { name: 'Convert JPG to PNG', exact: true }).click();
  const link = page.getByRole('link', { name: 'Download image photo-noise.png', exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('photo-noise.png');
  return readFile((await download.path())!);
}

test('jpg-to-png landing has distinct SEO metadata, a changes/what-not comparison, a measured example, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/jpg-to-png/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/JPG to PNG — Keep Every Pixel, Expect a Bigger File/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Convert JPG photos to lossless PNG in your browser at the same display dimensions\. PNG stops further quality loss on re-saving — and usually makes photo files larger, not smaller\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/jpg-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert JPG to PNG', level: 1 })).toBeVisible();

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Conversion does not cut out a background.');
  await expect(comparison).toContainText('Exactly those decoded pixels, stored losslessly.');

  const example = page.locator('.tool-example');
  await expect(example).toContainText('1,425,625');
  await expect(example).toContainText('398,234');
  await expect(example).toContainText('721');

  // Landing shell: guide nav sections, decision checks, and back-to-tool links.
  for (const id of ['measured-pair', 'what-changes', 'should-you-convert', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.j2p-checks')).toContainText('Does the destination require PNG?');
  await expect(page.locator('.j2p-checks')).toContainText('582,280');
  await expect(page.locator('section[aria-labelledby="what-changes"] a[href="/image-tools/remove-image-background/"]')).toBeVisible();
  await expect(page.locator('a[href="/image-tools/jpg-to-webp/"]')).toBeVisible();

  // The published pair really is the measured conversion, pixel for pixel.
  const pairJpg = await readFile(publishedJpg);
  const pairPng = await readFile(publishedPng);
  expect(pairJpg.length).toBe(398_234);
  expect(pairPng.length).toBe(1_425_625);
  await expect(sharp(pairJpg).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 800, height: 600, orientation: 6, hasAlpha: false });
  await expect(sharp(pairPng).metadata()).resolves.toMatchObject({ format: 'png', width: 600, height: 800, hasAlpha: false });
  expect((await sharp(pairPng).metadata()).exif).toBeFalsy();
  const decoded = await sharp(pairJpg).rotate().raw().toBuffer();
  const rendered = await sharp(pairPng).raw().toBuffer();
  expect(rendered.equals(decoded)).toBe(true); // all 1,440,000 RGB channels identical: artifacts preserved, none added
  const samples = page.locator('.j2p-samples');
  await expect(samples).toContainText('250, 219, 164');
  await expect(samples).toContainText('164, 218, 202');
  await expect(page.locator('a[href="/examples/jpg-to-png/photo-noise.jpg"]')).toContainText('398,234 bytes');
  await expect(page.locator('a[href="/examples/jpg-to-png/photo-noise.png"]')).toContainText('1,425,625 bytes');

  // Visible FAQs and structured data align 1:1 (FAQ parity after the landing swap).
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  const app = await page.goto('/app/jpg-to-png/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('jpg-to-png worked example replays through the real controls', async ({ page }) => {
  const jpg = await photoJpg();
  expect(jpg.length).toBe(398_234);
  await page.goto('/image-tools/jpg-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'photo-noise.jpg', mimeType: 'image/jpeg', buffer: jpg });

  const full = await convert(page);
  expect(full.length).toBe(1_425_625);
  const fullMeta = await sharp(full).metadata();
  expect(fullMeta).toMatchObject({ format: 'png', width: 600, height: 800 });
  expect(fullMeta.hasAlpha).toBe(false);
  expect(fullMeta.exif).toBeFalsy();

  await page.getByLabel(/Width/).fill('400');
  const fitted = await convert(page);
  expect(fitted.length).toBe(582_280);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ width: 400, height: 533 });

  // The default-size download is byte-for-byte the PNG published beside the pair,
  // and its pixels are exactly the decoded (orientation-applied) JPG pixels.
  expect(full.equals(await readFile(publishedPng))).toBe(true);
  const decoded = await sharp(jpg).rotate().raw().toBuffer();
  expect((await sharp(full).raw().toBuffer()).equals(decoded)).toBe(true);

  // Counter-example: a flat 48 × 24 JPG (721 bytes) converts to a smaller 142-byte PNG.
  await page.goto('/image-tools/jpg-to-png/');
  await page.locator('input[type=file]').setInputFiles(flatJpg);
  await page.getByRole('button', { name: 'Convert JPG to PNG', exact: true }).click();
  const flatLink = page.getByRole('link', { name: 'Download image rgb.png', exact: true });
  await expect(flatLink).toBeVisible({ timeout: 60000 });
  const [flatDownload] = await Promise.all([page.waitForEvent('download'), flatLink.click()]);
  const flatPng = await readFile((await flatDownload.path())!);
  expect(flatPng.length).toBe(142);
  await expect(sharp(flatPng).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24, hasAlpha: false });
});

test('jpg-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/jpg-to-png/');
    await expect(page.locator('.j2p-pair')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Convert JPG to PNG', level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
