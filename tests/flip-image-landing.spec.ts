import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: a generated 240 × 120 px PNG with four different quadrants
// (top-left red, top-right blue, bottom-left amber, bottom-right green), so a
// left-to-right mirror and a top-to-bottom mirror move different corner pixels.
const exampleSource = fileURLToPath(new URL('../public/examples/flip-image/halves.png', import.meta.url));
const exampleLeftToRight = fileURLToPath(new URL('../public/examples/flip-image/flipped-left-to-right.png', import.meta.url));
const exampleTopToBottom = fileURLToPath(new URL('../public/examples/flip-image/flipped-top-to-bottom.png', import.meta.url));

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

test('flip-image landing shows the mirror proof, steps, requirements, rotate distinction and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/flip-image/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/flip-image\/$/);
  await expect(page.getByRole('heading', { name: 'Flip image', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['mirror-proof', 'flip-steps', 'file-requirements', 'flip-vs-rotate', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: source beside both one-direction results, download is a 44px target.
  const layout = page.locator('.fi-layout');
  await expect(layout.locator('img')).toHaveCount(3);
  const srcs = await layout.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
  expect(srcs[0]).toMatch(/halves\.png$/);
  expect(srcs[1]).toMatch(/flipped-left-to-right\.png$/);
  expect(srcs[2]).toMatch(/flipped-top-to-bottom\.png$/);
  await expect(layout).toContainText('Left to right');
  await expect(layout).toContainText('Top to bottom');
  const downloadLink = page.locator('.fi-facts a[href="/examples/flip-image/halves.png"]');
  await expect(downloadLink).toBeVisible();
  expect((await downloadLink.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  // Corner-pixel proof quoted in the facts, with the download name the code produces.
  const facts = page.locator('.fi-facts');
  await expect(facts).toContainText('rgb(224, 49, 49)');
  await expect(facts).toContainText('rgb(37, 99, 235)');
  await expect(facts).toContainText('rgb(245, 180, 0)');
  await expect(facts).toContainText('rgb(22, 163, 74)');
  await expect(facts).toContainText('halves-flip.png');
  await expect(facts).toContainText('240 × 120 px');

  // The published tiles really are the source and its two one-direction mirrors.
  const source = await readFile(exampleSource);
  const leftToRight = await readFile(exampleLeftToRight);
  const topToBottom = await readFile(exampleTopToBottom);
  for (const published of [source, leftToRight, topToBottom]) {
    expect(published.length).toBe(1147);
    await expect(sharp(published).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  }
  await expect(corners(source)).resolves.toEqual({ topLeft: RED, topRight: BLUE, bottomLeft: AMBER, bottomRight: GREEN });
  await expect(corners(leftToRight)).resolves.toEqual({ topLeft: BLUE, topRight: RED, bottomLeft: GREEN, bottomRight: AMBER });
  await expect(corners(topToBottom)).resolves.toEqual({ topLeft: AMBER, topRight: GREEN, bottomLeft: RED, bottomRight: BLUE });

  // Steps quote the real controls; requirements carry the verified caps.
  const steps = page.locator('.fi-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('Flip direction');
  await expect(steps).toContainText('Left to right');
  await expect(steps).toContainText('Top to bottom');
  await expect(steps).toContainText('Flip image');
  await expect(steps).toContainText('name-flip.png');
  const requirements = page.locator('.fi-rows').first();
  await expect(requirements).toContainText('16 MiB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('48 frames');
  await expect(requirements).toContainText('12 million pixels');
  await expect(requirements).toContainText('BMP');
  await expect(requirements).toContainText('first displayed frame or page');

  // Flip-vs-rotate distinction and the honest text-mirroring warning.
  const versus = page.locator('section[aria-labelledby="flip-vs-rotate"]');
  await expect(versus).toContainText('180°');
  await expect(versus).toContainText('green there');
  await expect(versus).toContainText('read backwards');
  await expect(versus).toContainText('already reads backwards');
  await expect(page.locator('a[href="/image-tools/rotate-image/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('exceeds the dimension or frame limits');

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

test('flip-image worked example replays through the real controls: both directions swap the published corners, dimensions unchanged, published limits enforced', async ({ page }) => {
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
    await expect(page.locator('.fi-layout')).toBeVisible();
    await expect(page.locator('.fi-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for flip-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/flip-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fi-layout')).toHaveCount(0);
});
