import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 420 x 60 px PNG with seven opaque 60 px blocks (black, red, green, blue,
// gray 128, rust rgb(200,120,60), white), made by .scratch/duotone-generator-probe/probe.mjs.
// The processor (src/tools/suite/images-workbench-suite.ts, slug 'duotone-generator') has an
// explicit per-pixel JS loop: lum = (0.299R + 0.587G + 0.114B) / 255, then each channel is
// Math.round(shadow + (highlight - shadow) * lum), and the alpha byte is never written. Unlike
// a canvas blend mode, that arithmetic is plain JS evaluated the same way in the browser and in
// the Node probe, and the opaque PNG fixture decodes to exact integer pixels, so the centre
// values below are asserted exactly for both colour pairs. The closest pre-rounding channel to
// a .5 boundary at the defaults is red's 3.505 (0.005 away); a correctly-rounded IEEE double
// evaluation of the same expression order lands on the same side of it. It is never served
// from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/duotone-generator/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'black', x: 30, y: 30, input: [0, 0, 0, 255] },
  { name: 'red', x: 90, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 150, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 210, y: 30, input: [0, 0, 255, 255] },
  { name: 'gray', x: 270, y: 30, input: [128, 128, 128, 255] },
  { name: 'rust', x: 330, y: 30, input: [200, 120, 60, 255] },
  { name: 'white', x: 390, y: 30, input: [255, 255, 255, 255] },
] as const;

// Exact centre pixels at the starting colours (Shadow #051c2c, Highlight #00a9f4), from the probe.
const AT_DEFAULT: Record<string, readonly number[]> = {
  black: [5, 28, 44, 255],
  red: [4, 70, 104, 255],
  green: [2, 111, 161, 255],
  blue: [4, 44, 67, 255],
  gray: [2, 99, 144, 255],
  rust: [2, 104, 152, 255],
  white: [0, 169, 244, 255],
};

// Exact centre pixels at the custom colours (Shadow #1b1035, Highlight #ffb347), from the probe.
const AT_CUSTOM: Record<string, readonly number[]> = {
  black: [27, 16, 53, 255],
  red: [95, 65, 58, 255],
  green: [161, 112, 64, 255],
  blue: [53, 35, 55, 255],
  gray: [141, 98, 62, 255],
  rust: [150, 104, 63, 255],
  white: [255, 179, 71, 255],
};

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function applyDuotone(page: Page) {
  const filename = 'swatches-duotone-generator.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

async function setColour(page: Page, name: string, value: string) {
  const input = page.locator(`[name="${name}"]`);
  await input.fill(value);
  if ((await input.inputValue()) !== value) {
    await page.evaluate(
      (args) => {
        const el = document.querySelector<HTMLInputElement>(`input[name="${args.name}"]`);
        if (el) {
          el.value = args.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      },
      { name, value },
    );
  }
  await expect(input).toHaveValue(value);
}

test('duotone-generator landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/duotone-generator/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/duotone-generator\/$/);
  await expect(page.getByRole('heading', { name: 'Duotone Image Filter', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['duotone-steps', 'worked-example', 'how-mapping-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 420 x 60 px, seven opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(964);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 420, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: one file field, the two colour pickers at their registry
  // defaults, no intensity-style control, and the run action.
  const steps = page.locator('.duo-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('image/*');
  await expect(steps).toContainText('Shadow color');
  await expect(steps).toContainText('#051c2c');
  await expect(steps).toContainText('Highlight color');
  await expect(steps).toContainText('#00a9f4');
  await expect(steps).toContainText('colour-picker inputs');
  await expect(steps).toContainText('no intensity, midpoint or contrast control');
  await expect(steps).toContainText('Apply Duotone');
  await expect(steps).toContainText('swatches-duotone-generator.png');
  await expect(steps).toContainText('Processed 420 × 60 image.');

  // Worked example: exact output values at the starting colours, plus the quoted custom pair.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(5, 28, 44)',
    'rgb(4, 70, 104)',
    'rgb(2, 111, 161)',
    'rgb(4, 44, 67)',
    'rgb(2, 99, 144)',
    'rgb(2, 104, 152)',
    'rgb(0, 169, 244)',
    'rgb(27, 16, 53)',
    'rgb(95, 65, 58)',
    'rgb(141, 98, 62)',
    'rgb(150, 104, 63)',
    'rgb(255, 179, 71)',
    '0.299',
    '0.587',
    '0.114',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('Only the black and white blocks reach an endpoint exactly');

  // Mapping: the coded weights, the straight-line formula, and the absence of endpoint stretching.
  const mapping = page.locator('section[aria-labelledby="how-mapping-works"]');
  await expect(mapping).toContainText('(0.299R + 0.587G + 0.114B) / 255');
  await expect(mapping).toContainText('round(shadow + (highlight − shadow) × luminance)');
  await expect(mapping).toContainText('does not stretch');
  await expect(mapping).toContainText('same weighted score');
  await expect(mapping).toContainText('alpha byte as it was read');

  // The hand-worked rust arithmetic and fallback detail stay in closed details until opened.
  const technical = page.locator('details.duo-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('137.08');
  await expect(technical).toContainText('round(2.312) = 2');
  await expect(technical).toContainText('both pickers to the same colour');
  await expect(technical).toContainText(/fall(s)? back to\s*#051c2c/);
  await expect(technical).toContainText('#00a9f4');
  await expect(technical).toContainText('#2251ff');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.duo-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image dimensions exceed the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('swatches-duotone-generator.png');
  await expect(limitDetails).toContainText('Processed 420 × 60 image.');
  await expect(limitDetails).toContainText('Choose an image file first.');
  await expect(limitDetails).toContainText('Canvas 2D context is unavailable.');
  await expect(limitDetails).toContainText('Could not encode image.');
  await expect(limitDetails).toContainText('no options object to the bitmap decoder');

  // Visible FAQs and structured data align 1:1 when the tool ships FAQs; otherwise neither is present.
  const faqCount = await page.locator('.faq-item').count();
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (jsonLdText) {
    const jsonLd = JSON.parse(jsonLdText);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    const faqNode = graph.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
    if (faqCount > 0) {
      expect(faqNode).toBeTruthy();
      expect(faqNode.mainEntity).toHaveLength(faqCount);
      expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
        await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
      );
      expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
        await page.locator('.faq-answer p').allTextContents(),
      );
    } else {
      expect(faqNode).toBeUndefined();
    }
  }

  expect(uploads).toEqual([]);
});

test('duotone-generator fixture runs through the real controls: exact pixels at defaults and at the custom pair', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/duotone-generator/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the secondary colour fields that are
  // hidden on the landing stage; the first run below is at their starting values.
  const shadow = page.locator('[name="darkColor"]');
  const highlight = page.locator('[name="lightColor"]');
  await expect(shadow).toBeVisible();
  await expect(highlight).toBeVisible();
  await expect(shadow).toHaveValue('#051c2c');
  await expect(highlight).toHaveValue('#00a9f4');

  // Default run: no control is touched, so Shadow #051c2c to Highlight #00a9f4 applies.
  const atDefault = await applyDuotone(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Processed 420 × 60 image.');
  await expect(sharp(atDefault).metadata()).resolves.toMatchObject({ format: 'png', width: 420, height: 60 });
  for (const centre of CENTRES) {
    expect(await pixel(atDefault, centre.x, centre.y), centre.name).toEqual([...AT_DEFAULT[centre.name]]);
  }

  // Custom run: set the secondary fields now that the stage is open, then run again.
  await setColour(page, 'darkColor', '#1b1035');
  await setColour(page, 'lightColor', '#ffb347');

  const atCustom = await applyDuotone(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Processed 420 × 60 image.');
  await expect(sharp(atCustom).metadata()).resolves.toMatchObject({ format: 'png', width: 420, height: 60 });
  for (const centre of CENTRES) {
    expect(await pixel(atCustom, centre.x, centre.y), centre.name).toEqual([...AT_CUSTOM[centre.name]]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('duotone-generator refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not mapped.
  await page.goto('/image-tools/duotone-generator/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/duotone-generator/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image dimensions exceed the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/duotone-generator/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image file first.');
});

test('duotone-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/duotone-generator/');
    await expectPublicGuide(page);
    await expect(page.locator('.duo-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for duotone-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/duotone-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.duo-section')).toHaveCount(0);
});
