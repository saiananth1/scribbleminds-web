import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 480 x 60 px PNG with eight opaque 60 px blocks (black, pure red, pure green,
// pure blue, gray 128, rust rgb(200,120,60), orange rgb(255,128,0), white), made by
// .scratch/grayscale-image-probe/probe.mjs. The processor
// (src/tools/suite/images-workbench-suite.ts, slug 'grayscale-image') contains no weights and no
// per-pixel loop: it sets ctx.filter = 'grayscale(100%)' and drawImage()s the decoded bitmap onto a
// same-size canvas, then encodes PNG. At 100% the CSS grayscale() matrix reduces to
// round(0.2126*R + 0.7152*G + 0.0722*B), which the probe verified three ways on this fixture
// (sharp raw input -> Node candidate sums -> headless Chromium canvas replay including a toBlob
// PNG round-trip): all eight opaque centre pixels agree exactly. That is distinct from Rec.601
// (76/150/29), the plain average (85 for every pure block) and lightness (128). Equivalence limit,
// asserted below: this Playwright WebKit build ignores ctx.filter on drawImage(), so its replay is
// exact-but-unfiltered, unlike Chromium. The exact table is claimed for opaque pixels only; the
// probe's semi-transparent strip shifted by 1-2 units in Chromium. It is never served from the page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/grayscale-image/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'black', x: 30, y: 30, input: [0, 0, 0, 255] },
  { name: 'red', x: 90, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 150, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 210, y: 30, input: [0, 0, 255, 255] },
  { name: 'gray', x: 270, y: 30, input: [128, 128, 128, 255] },
  { name: 'rust', x: 330, y: 30, input: [200, 120, 60, 255] },
  { name: 'orange', x: 390, y: 30, input: [255, 128, 0, 255] },
  { name: 'white', x: 450, y: 30, input: [255, 255, 255, 255] },
] as const;

// Exact centre pixels in Chromium (Rec.709/CSS weights), from the probe's canvas replay.
const AT_CHROMIUM: Record<string, readonly number[]> = {
  black: [0, 0, 0, 255],
  red: [54, 54, 54, 255],
  green: [182, 182, 182, 255],
  blue: [18, 18, 18, 255],
  gray: [128, 128, 128, 255],
  rust: [133, 133, 133, 255],
  orange: [146, 146, 146, 255],
  white: [255, 255, 255, 255],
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

async function applyGrayscale(page: Page) {
  const filename = 'swatches-grayscale-image.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('grayscale-image landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/grayscale-image/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/grayscale-image\/$/);
  await expect(page.getByRole('heading', { name: 'Grayscale Black & White Filter', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['grayscale-steps', 'worked-example', 'how-grayscale-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 480 x 60 px, eight opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(1061);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 480, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: the single file field (no strength control exists for this slug),
  // the fixed 100% filter string, the run action, the download name and the processor's result line.
  const steps = page.locator('.gs-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('image/*');
  await expect(steps).toContainText('only field this tool registers');
  await expect(steps).toContainText('Convert Grayscale');
  await expect(steps).toContainText('no slider, number or colour choice');
  await expect(steps).toContainText('grayscale(100%)');
  await expect(steps).toContainText('swatches-grayscale-image.png');
  await expect(steps).toContainText('Applied grayscale filter.');

  // Worked example: exact output values, the distinguishing sums, and the rival-formula fingerprints.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(0, 0, 0)',
    'rgb(54, 54, 54)',
    'rgb(182, 182, 182)',
    'rgb(18, 18, 18)',
    'rgb(133, 133, 133)',
    'rgb(146, 146, 146)',
    'rgb(255, 255, 255)',
    '54.213',
    '182.376',
    '18.411',
    '132.676',
    '145.759',
    '(R + G + B) / 3',
    '76 / 150 / 29',
    '54 / 182 / 18',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('weights add to exactly 1');

  // Equivalence: our code sets only the filter string; Chromium matches the CSS matrix exactly,
  // while the Playwright WebKit build measured unfiltered.
  await expect(worked).toContainText('Equivalence, stated plainly');
  await expect(worked).toContainText('contains no weights at all');
  await expect(worked).toContainText('round(0.2126R + 0.7152G + 0.0722B)');
  await expect(worked).toContainText('Playwright WebKit build');
  await expect(worked).toContainText('came out unfiltered');

  // Mechanism: the single ctx.filter assignment, no pixel loop, fixed points, same size, alpha note.
  const how = page.locator('section[aria-labelledby="how-grayscale-works"]');
  await expect(how).toContainText("ctx.filter = 'grayscale(100%)'");
  await expect(how).toContainText('no per-pixel loop');
  await expect(how).toContainText('round(0.2126R + 0.7152G + 0.0722B)');
  await expect(how).toContainText('weights sum to 1');
  await expect(how).toContainText('alpha byte stayed 255');

  // Hand arithmetic, the unused shared radius variable and the alpha probe stay in closed details.
  const technical = page.locator('details.gs-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('132.676');
  await expect(technical).toContainText('not truncation');
  await expect(technical).toContainText("Math.max(1, Math.min(40, Math.round(num('radius', 8))))");
  await expect(technical).toContainText('never uses it');
  await expect(technical).toContainText('183');
  await expect(technical).toContainText('opaque pixels only');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.gs-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image dimensions exceed the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('swatches-grayscale-image.png');
  await expect(limitDetails).toContainText('Applied grayscale filter.');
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

// Live replay through the real controls. No strength control exists to touch, so one run at the
// fixed grayscale(100%). Per the probe, centre pixels are asserted exactly per engine:
// Chromium gives the CSS-matrix grays (54/182/18/133/146 ...); this Playwright WebKit build
// ignores ctx.filter on drawImage() and returns the input pixels unchanged.
test('grayscale-image fixture runs through the real controls: exact centre pixels per engine', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/grayscale-image/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const out = await applyGrayscale(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Applied grayscale filter.');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 480, height: 60 });
  const isChromium = testInfo.project.name === 'desktop-chromium';
  for (const centre of CENTRES) {
    const expected = isChromium ? [...AT_CHROMIUM[centre.name]] : [...centre.input];
    expect(await pixel(out, centre.x, centre.y), centre.name).toEqual(expected);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('grayscale-image refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not converted.
  await page.goto('/image-tools/grayscale-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/grayscale-image/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image dimensions exceed the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/grayscale-image/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image file first.');
});

test('grayscale-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/grayscale-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.gs-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for grayscale-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/grayscale-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gs-section')).toHaveCount(0);
});
