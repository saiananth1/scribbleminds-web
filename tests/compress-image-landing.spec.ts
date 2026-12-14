import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

/**
 * Compress Image landing guide: a target-byte budget comparison of one
 * verified image (dimensions preserved vs smaller dimensions allowed, plus
 * the refusal in between) and a transparent JPG-vs-WebP decision.
 * Sizes were measured by downloading every result from the live tool in
 * Chromium (macOS, arm64, 14 Dec 2026); this suite guards that the page's
 * numbers match the example files on disk and that the tool still replays
 * the same endings. It does not assert those exact bytes are produced the
 * same way on every device — it asserts ceilings, dimensions and endings.
 */

const example = (name: string) => fileURLToPath(new URL(`../public/examples/compress-image/${name}`, import.meta.url));

async function pixelAt(bytes: Buffer, width: number, x: number, y: number) {
  const raw = await sharp(bytes).ensureAlpha().raw().toBuffer();
  const i = (y * width + x) * 4;
  return [...raw.subarray(i, i + 4)];
}

async function download(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  // The quality search encodes many candidates, so a run can take a while.
  await expect(link).toBeVisible({ timeout: 60_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(dl.suggestedFilename()).toBe(filename);
  return readFile((await dl.path())!);
}

test('published examples are the tool downloads the page describes', async () => {
  const source = await readFile(example('photo-noise.png'));
  const preserved = await readFile(example('photo-noise-100000.jpg'));
  const smaller = await readFile(example('photo-noise-1000-smaller.jpg'));
  expect(source.length).toBe(1_561_924);
  expect(preserved.length).toBe(98_863);
  expect(smaller.length).toBe(987);
  expect([...preserved.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  expect([...smaller.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);

  const sourceMeta = await sharp(source).metadata();
  const preservedMeta = await sharp(preserved).metadata();
  const smallerMeta = await sharp(smaller).metadata();
  expect([sourceMeta.width, sourceMeta.height, sourceMeta.format]).toEqual([800, 600, 'png']);
  expect([preservedMeta.width, preservedMeta.height, preservedMeta.format]).toEqual([800, 600, 'jpeg']);
  // Three 70% passes: 800 -> 560 -> 392 -> 274 wide, 600 -> 420 -> 294 -> 206 high.
  expect([smallerMeta.width, smallerMeta.height]).toEqual([274, 206]);

  const transparent = await readFile(example('transparent-block.png'));
  const asJpg = await readFile(example('transparent-block.jpg'));
  const asWebp = await readFile(example('transparent-block.webp'));
  expect(transparent.length).toBe(3_448);
  expect(asJpg.length).toBe(2_570);
  expect(asWebp.length).toBe(478);
  expect(asWebp.toString('ascii', 0, 4)).toBe('RIFF');
  expect(asWebp.toString('ascii', 8, 12)).toBe('WEBP');

  const jpgMeta = await sharp(asJpg).metadata();
  const webpMeta = await sharp(asWebp).metadata();
  expect([jpgMeta.width, jpgMeta.height]).toEqual([480, 240]);
  expect([webpMeta.width, webpMeta.height]).toEqual([480, 240]);
  // Far from the fringe: opaque red survives both; the transparent side is
  // white in the JPG and alpha 0 in the WebP.
  expect(await pixelAt(asJpg, 480, 20, 120)).toEqual([214, 38, 38, 255]);
  expect(await pixelAt(asJpg, 480, 460, 120)).toEqual([255, 255, 255, 255]);
  expect(await pixelAt(asWebp, 480, 20, 120)).toEqual([214, 38, 38, 255]);
  expect(await pixelAt(asWebp, 480, 460, 120)).toEqual([214, 38, 38, 0]);
});

test('landing leads with the measured byte-budget comparison, then the format decision', async ({ page }) => {
  await page.goto('/image-tools/compress-image/');
  await expect(page.getByRole('heading', { level: 1, name: 'Compress image' })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/compress-image\/$/);

  // The working tool stays first: the picker precedes the guide sections.
  const toolPos = await page.evaluate(() => {
    const form = document.querySelector('form[data-browser-tool]');
    const guide = document.querySelector('#byte-budget');
    if (!form || !guide) return -1;
    return form.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0;
  });
  expect(toolPos).toBe(1);

  for (const [id, label] of [
    ['byte-budget', 'Byte budget, measured'],
    ['jpg-or-webp', 'JPG or WebP?'],
    ['budget-limits', 'Limits & failures'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }

  const budget = page.locator('section[aria-labelledby="byte-budget"]');
  await expect(budget).toContainText('1,561,924 bytes');
  await expect(budget).toContainText('98,863 bytes');
  await expect(budget).toContainText('800 × 600 px');
  await expect(budget).toContainText('987 bytes');
  await expect(budget).toContainText('274 × 206 px');
  await expect(budget).toContainText('The encoder could not reach this byte ceiling. Increase the ceiling or allow smaller dimensions.');
  await expect(budget).toContainText('does not promise to hit an arbitrary size');

  const table = budget.getByRole('table');
  await expect(table.getByRole('row', { name: /^100,000 bytes/ })).toContainText('98,863 bytes');
  await expect(table.getByRole('row').filter({ hasText: 'No download' })).toContainText('1,000 bytes');
  await expect(table.getByRole('row').filter({ hasText: '274 × 206 px' })).toContainText('987 bytes');

  await expect(page.getByRole('link', { name: 'Download photo-noise.png (1,561,924 bytes)' }))
    .toHaveAttribute('href', '/examples/compress-image/photo-noise.png');
  await expect(page.getByRole('link', { name: 'Download the 100,000-byte-ceiling JPG (98,863 bytes)' }))
    .toHaveAttribute('href', '/examples/compress-image/photo-noise-100000.jpg');
  await expect(page.getByRole('link', { name: 'Download the 1,000-byte-ceiling JPG (987 bytes)' }))
    .toHaveAttribute('href', '/examples/compress-image/photo-noise-1000-smaller.jpg');

  const format = page.locator('section[aria-labelledby="jpg-or-webp"]');
  await expect(format).toContainText('2,570 bytes');
  await expect(format).toContainText('478 bytes');
  await expect(format).toContainText('alpha 0');
  await expect(page.getByRole('link', { name: 'Download its JPG (2,570 bytes)' }))
    .toHaveAttribute('href', '/examples/compress-image/transparent-block.jpg');
  await expect(page.getByRole('link', { name: 'Download its WebP (478 bytes)' }))
    .toHaveAttribute('href', '/examples/compress-image/transparent-block.webp');

  const limits = page.locator('section[aria-labelledby="budget-limits"]');
  await expect(limits).toContainText('The encoder could not reach this byte ceiling with smaller dimensions.');
  await expect(limits).toContainText('16,777,216');

  for (const src of [
    '/examples/compress-image/photo-noise.png',
    '/examples/compress-image/photo-noise-100000.jpg',
    '/examples/compress-image/photo-noise-1000-smaller.jpg',
    '/examples/compress-image/transparent-block.png',
    '/examples/compress-image/transparent-block.jpg',
    '/examples/compress-image/transparent-block.webp',
  ]) {
    const img = page.locator(`img[src="${src}"]`);
    await expect(img).toHaveCount(1);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }

  // Visible FAQ answers agree with FAQPage JSON-LD.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faq = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faq).toBeDefined();
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
});

test('landing reflows at 320, 768 and 1440 without horizontal page scroll', async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/image-tools/compress-image/');
    await expect(page.locator('#byte-budget')).toBeVisible();
    await expect(page.locator('.ci-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const nav = page.getByRole('navigation', { name: 'On this tool page' });
    await nav.getByRole('link', { name: 'JPG or WebP?' }).click();
    await expect(page).toHaveURL(/#jpg-or-webp$/);
  }

  // The app route is unchanged: no landing guide, still noindex.
  await page.goto('/app/compress-image/');
  await expect(page.locator('#byte-budget')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('real browser replay: preserved at 100,000, refused at 1,000, smaller when allowed', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/compress-image/');
  await page.locator('input[type=file]').setInputFiles(example('photo-noise.png'));

  await page.getByLabel('Maximum bytes').fill('100000');
  await page.getByLabel('Output format').selectOption('jpg');
  await page.getByLabel('Allow smaller dimensions').uncheck();
  await page.getByRole('button', { name: 'Compress image' }).click();
  const preserved = await download(page, 'photo-noise-compress.jpg');
  expect(preserved.length).toBeLessThanOrEqual(100_000);
  expect([...preserved.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  const preservedMeta = await sharp(preserved).metadata();
  expect([preservedMeta.width, preservedMeta.height]).toEqual([800, 600]);

  await page.getByLabel('Maximum bytes').fill('1000');
  await page.getByRole('button', { name: 'Compress image' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'The encoder could not reach this byte ceiling. Increase the ceiling or allow smaller dimensions.',
    { timeout: 60_000 },
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  await page.getByLabel('Allow smaller dimensions').check();
  await page.getByRole('button', { name: 'Compress image' }).click();
  const smaller = await download(page, 'photo-noise-compress.jpg');
  expect(smaller.length).toBeLessThanOrEqual(1_000);
  const smallerMeta = await sharp(smaller).metadata();
  expect(smallerMeta.width).toBeLessThan(800);
  expect([smallerMeta.width, smallerMeta.height]).toEqual([274, 206]);
  await expect(page.getByText(`${smaller.length} bytes`, { exact: true })).toBeVisible();

  // Same transparent source, same ceiling: format alone decides the backdrop.
  await page.goto('/image-tools/compress-image/');
  await page.locator('input[type=file]').setInputFiles(example('transparent-block.png'));
  await page.getByLabel('Maximum bytes').fill('10000');
  await page.getByLabel('Output format').selectOption('jpg');
  await page.getByRole('button', { name: 'Compress image' }).click();
  const jpg = await download(page, 'transparent-block-compress.jpg');
  expect(jpg.length).toBeLessThanOrEqual(10_000);
  expect(await pixelAt(jpg, 480, 460, 120)).toEqual([255, 255, 255, 255]);

  // Fresh page for the WebP run: re-running on the finished JPG result
  // keeps the old download link in the workspace.
  await page.goto('/image-tools/compress-image/');
  await page.locator('input[type=file]').setInputFiles(example('transparent-block.png'));
  await page.getByLabel('Maximum bytes').fill('10000');
  await page.getByLabel('Output format').selectOption('webp');
  await page.getByRole('button', { name: 'Compress image' }).click();
  const webp = await download(page, 'transparent-block-compress.webp');
  expect(webp.length).toBeLessThanOrEqual(10_000);
  expect(webp.toString('ascii', 8, 12)).toBe('WEBP');
  expect(await pixelAt(webp, 480, 460, 120)).toEqual([214, 38, 38, 0]);
});
