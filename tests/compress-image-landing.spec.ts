import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/compress-image/${name}`, import.meta.url));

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

test('private fixtures preserve the expected dimensions, bytes and transparency', async () => {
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

test('picker comes first, followed by format choices, recovery guidance and accessible FAQs', async ({ page }) => {
  await page.goto('/image-tools/compress-image/');
  await expect(page.getByRole('heading', { level: 1, name: 'Compress image' })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/compress-image\/$/);
  await expect(page.locator('[data-size-presets]')).toBeHidden();
  await expect(page.locator('.hero-controls ~ .tool-marketing-stack #compress-steps')).toBeVisible();
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(/Runs in your browser|No sign-up required|Your original stays intact/i);
  await expect(page.locator('.utility-heading .sub-lead')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack .sub-lead')).toBeVisible();
  await expect(page.locator('.tool-hero-drop')).toHaveCSS('border-radius', '0px');
  await expect(page.locator('.hero-choose')).toHaveCSS('border-radius', '12px');
  await expect(page.locator('.hero-choose')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('.hero-choose')).toHaveCSS('box-shadow', 'rgba(18, 29, 57, 0.08) 0px 1px 3px 0px');
  await expect(page.locator('.steps li')).toHaveCount(3);
  await expect(page.locator('.choices')).toContainText('Transparent areas turn white');
  await expect(page.locator('.checks')).toContainText('Allow smaller dimensions');
  await expect(page.locator('[href*="/examples/"], [src*="/examples/"], .tool-example')).toHaveCount(0);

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
    await expect(page.locator('#compress-steps')).toBeVisible();
    await expect(page.locator('.choices')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator('.tool-section-links')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);
  }

  // The app route is unchanged: no landing guide, still noindex.
  await page.goto('/app/compress-image/');
  await expect(page.locator('#compress-steps')).toHaveCount(0);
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

test('size shortcuts stay in the editor and respect custom byte limits', async ({ page }) => {
  await page.goto('/image-tools/compress-image/');
  await page.locator('input[type=file]').setInputFiles(example('transparent-block.png'));
  const limit = page.getByLabel('Maximum bytes');
  const presets = page.getByRole('group', { name: 'File size shortcuts' });
  await expect(presets).toBeVisible();
  for (const [index, bytes] of [50000, 100000, 200000, 500000, 1000000].entries()) {
    const preset = presets.getByRole('button').nth(index);
    await preset.click();
    await expect(limit).toHaveValue(String(bytes));
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
  }
  await limit.fill('240000');
  await expect(presets.locator('[aria-pressed=true]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
});
