import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: a synthetic 240 × 120 px PNG (pale grey backdrop [233, 236, 239],
// shadow ellipse, darker patch, pale disc overlapping a red ring). The result beside it is
// the probe output of the tool's own flood-fill logic (.scratch/remove-image-background-probe/probe.mjs
// ports removeBackground() from src/tools/image/image-edits.ts:165-197 verbatim; the live tool
// runs that logic on ImageMagick-decoded pixels in a browser worker, so the replay below compares
// pixels and transparent counts, not PNG bytes).
const exampleSource = fileURLToPath(new URL('../public/examples/remove-image-background/red-ring.png', import.meta.url));
const exampleResult = fileURLToPath(
  new URL('../public/examples/remove-image-background/red-ring-background.png', import.meta.url),
);

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function transparentCount(buffer: Buffer) {
  const { data } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] === 0) count++;
  return count;
}

async function remove(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Remove image background', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('remove-image-background landing shows the worked example, steps, tolerance and limits, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/remove-image-background/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/remove-image-background\/$/);
  await expect(page.getByRole('heading', { name: 'Remove image background', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['worked-example', 'remove-steps', 'file-requirements', 'tolerance-edges', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: before/after pair with the probe-measured clear counts.
  const pair = page.locator('.rb-pair');
  await expect(pair.locator('img')).toHaveCount(2);
  await expect(pair).toContainText('red-ring-background.png');
  await expect(pair).toContainText('23,378 pixels cleared');
  await expect(page.locator('a.rb-download[href="/examples/remove-image-background/red-ring.png"]')).toBeVisible();
  await expect(page.locator('.rb-facts')).toContainText('5,422 stayed opaque');
  await expect(page.locator('.rb-facts')).toContainText('[233, 236, 239]');

  // The published source and result really show the flood-fill behaviour quoted in the guide.
  const before = await readFile(exampleSource);
  const after = await readFile(exampleResult);
  expect(before.length).toBe(1339);
  expect(after.length).toBe(1367);
  await expect(sharp(before).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  await expect(sharp(after).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120, hasAlpha: true });
  expect(await transparentCount(before)).toBe(0);
  expect(await transparentCount(after)).toBe(23_378);
  expect(await pixel(before, 120, 54)).toEqual([233, 236, 239, 255]); // enclosed ring interior
  expect(await pixel(after, 120, 54)).toEqual([233, 236, 239, 255]); // unreachable: stays opaque
  expect(await pixel(after, 120, 25)).toEqual([207, 23, 23, 255]); // red ring kept
  expect((await pixel(after, 4, 4))[3]).toBe(0); // sampled-corner backdrop cleared
  expect((await pixel(after, 60, 94))[3]).toBe(0); // shadow (difference 33) cleared at 15%
  expect((await pixel(after, 88, 54))[3]).toBe(0); // pale disc over the ring cleared too
  expect(await pixel(after, 30, 96)).toEqual([180, 186, 192, 255]); // darker patch (53) kept

  // Steps quote the real controls; requirements carry the verified caps; tolerance carries the measured counts.
  const steps = page.locator('.rb-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('Background color sample');
  await expect(steps).toContainText('Top left');
  await expect(steps).toContainText('Color tolerance (%)');
  await expect(steps).toContainText('Remove image background');
  await expect(steps).toContainText('name-background.png');
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('16 MiB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('4,000,000 pixels');
  await expect(requirements).toContainText('48 frames');
  await expect(requirements).toContainText('12 million pixels');
  await expect(requirements).toContainText('first displayed frame');
  await expect(requirements).toContainText('your-file-background.png');
  const tolerance = page.locator('section[aria-labelledby="tolerance-edges"]');
  await expect(tolerance).toContainText('20,600 of 28,800 pixels cleared');
  await expect(tolerance).toContainText('23,378 of 28,800 pixels cleared');
  await expect(tolerance).toContainText('24,434 of 28,800 pixels cleared');
  await expect(tolerance).toContainText('Hair and fine edges');
  await expect(tolerance).toContainText('Glass and see-through subjects');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('up to 4 megapixels');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('no subject found');
  await expect(page.locator('section[aria-labelledby="if-it-fails"] a[href="/image-tools/resize-image/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="if-it-fails"] a[href="/image-tools/crop-image/"]')).toBeVisible();

  // Visible FAQs and structured data align 1:1.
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

  expect(uploads).toEqual([]);
});

test('remove-image-background worked example replays through the real controls: defaults match the published pixels, tolerance 0 clears less, published limits refuse', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const published = await readFile(exampleResult);
  await page.goto('/image-tools/remove-image-background/');
  await page.locator('input[type=file]').setInputFiles(exampleSource);

  // Defaults (Top left corner, tolerance 15): same transparent count and key pixels as the published result.
  const removed = await remove(page, 'red-ring-background.png');
  await expect(sharp(removed).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120, hasAlpha: true });
  expect(await transparentCount(removed)).toBe(23_378);
  expect(await transparentCount(removed)).toBe(await transparentCount(published));
  expect((await pixel(removed, 4, 4))[3]).toBe(0);
  expect((await pixel(removed, 60, 94))[3]).toBe(0); // shadow cleared
  expect((await pixel(removed, 88, 54))[3]).toBe(0); // pale disc over the ring cleared
  expect(await pixel(removed, 30, 96)).toEqual([180, 186, 192, 255]); // darker patch kept
  expect(await pixel(removed, 120, 54)).toEqual([233, 236, 239, 255]); // enclosed interior kept opaque
  expect(await pixel(removed, 120, 25)).toEqual([207, 23, 23, 255]); // ring kept
  await expect(page.getByRole('img', { name: 'Preview of the finished image' })).toBeVisible();

  // Tolerance 0: only exact corner-colour pixels clear, so the shadow and pale disc survive.
  await page.goto('/image-tools/remove-image-background/');
  await page.locator('input[type=file]').setInputFiles(exampleSource);
  await page.getByLabel('Color tolerance (%)', { exact: true }).fill('0');
  const exactOnly = await remove(page, 'red-ring-background.png');
  expect(await transparentCount(exactOnly)).toBe(20_600);
  expect(await pixel(exactOnly, 60, 94)).toEqual([200, 206, 212, 255]); // shadow kept at 0%
  expect((await pixel(exactOnly, 88, 54))[3]).toBe(255); // pale disc kept at 0%
  expect((await pixel(exactOnly, 4, 4))[3]).toBe(0); // exact backdrop still clears

  // Over the 4-megapixel background cap (2001 × 2000 = 4,002,000 px): refused with the published message,
  // even though the general 12.5-megapixel / 4,096 px limits pass.
  await page.goto('/image-tools/remove-image-background/');
  const huge = await sharp({ create: { width: 2001, height: 2000, channels: 3, background: '#E9ECEF' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-many-pixels.png', mimeType: 'image/png', buffer: huge });
  await page.getByRole('button', { name: 'Remove image background', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/This tool supports images up to 4 megapixels\. Resize the image first\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // A non-image named .png is refused as unreadable, not filled.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await page.getByRole('button', { name: 'Remove image background', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('remove-image-background landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/remove-image-background/');
    await expect(page.locator('.rb-pair')).toBeVisible();
    await expect(page.locator('.rb-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for remove-image-background stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/remove-image-background/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.rb-pair')).toHaveCount(0);
});
