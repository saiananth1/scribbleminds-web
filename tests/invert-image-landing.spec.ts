import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a hand-rolled 540 x 60 px PNG (CRC32 + zlib chunks, no encoder library) with nine 60 px
// blocks (black, pure red, pure green, pure blue, gray 128, rust rgb(200,120,60), orange
// rgb(255,128,0), white, and semi-transparent red at alpha 128), made by
// .scratch/invert-image-probe/probe.mjs. ENGINE FINDING: the processor
// (src/tools/suite/images-workbench-suite.ts, slug 'invert-image', lines 288-303) contains no pixel
// loop and no written subtraction; it sets ctx.filter = 'invert(100%)' (lines 295-296) and drawImage()s
// the decoded bitmap once onto a same-size canvas, then encodes PNG. At amount 1 the CSS invert()
// matrix reduces per R,G,B channel to 255 - in, with alpha identity, which the probe verified on the
// sharp-decoded fixture (opaque centres exact; double inversion returns the input). That is distinct
// code from the image-effects invert effect's pixel loop (images-extras.ts:1209-1211). Equivalence
// limit, asserted below: this Playwright WebKit build ignores ctx.filter on drawImage(), so its replay
// is exact-but-unfiltered, unlike Chromium. The exact table is claimed for opaque pixels only; the
// semi-transparent block is asserted with a small per-channel tolerance under Chromium. It is never
// served from the page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/invert-image/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'black', x: 30, y: 30, input: [0, 0, 0, 255] },
  { name: 'red', x: 90, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 150, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 210, y: 30, input: [0, 0, 255, 255] },
  { name: 'gray', x: 270, y: 30, input: [128, 128, 128, 255] },
  { name: 'rust', x: 330, y: 30, input: [200, 120, 60, 255] },
  { name: 'orange', x: 390, y: 30, input: [255, 128, 0, 255] },
  { name: 'white', x: 450, y: 30, input: [255, 255, 255, 255] },
  { name: 'alphaRed', x: 510, y: 30, input: [255, 0, 0, 128] },
] as const;

// Exact centre pixels in Chromium (CSS invert(100%) matrix = 255 - channel, alpha identity).
const AT_CHROMIUM: Record<string, readonly number[]> = {
  black: [255, 255, 255, 255],
  red: [0, 255, 255, 255],
  green: [255, 0, 255, 255],
  blue: [255, 255, 0, 255],
  gray: [127, 127, 127, 255],
  rust: [55, 135, 195, 255],
  orange: [0, 127, 255, 255],
  white: [0, 0, 0, 255],
  alphaRed: [0, 255, 255, 128],
};

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
  /locally/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function applyInvert(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('invert-image landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/invert-image/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/invert-image\/$/);
  await expect(page.getByRole('heading', { name: 'Invert Image Colors', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['invert-steps', 'worked-example', 'how-invert-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 540 x 60 px, nine blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(853);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 540, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: the single file field (no amount control exists for this slug),
  // the fixed 100% filter string, the run action, the download name and the processor's result line.
  const steps = page.locator('.ii-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('image/*');
  await expect(steps).toContainText('only field this tool registers');
  await expect(steps).toContainText('Invert Colors');
  await expect(steps).toContainText('no slider, number or colour choice');
  await expect(steps).toContainText('invert(100%)');
  await expect(steps).toContainText('swatches-invert-image.png');
  await expect(steps).toContainText('Applied invert filter.');

  // Worked example: exact output values, the extremes, and the complements.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(255, 255, 255)',
    'rgb(0, 255, 255)',
    'rgb(255, 0, 255)',
    'rgb(255, 255, 0)',
    'rgb(127, 127, 127)',
    'rgb(55, 135, 195)',
    'rgb(0, 127, 255)',
    'rgb(0, 0, 0)',
    '128 inverts to 127',
    '255 − (255 − v) is v',
  ]) {
    await expect(worked).toContainText(value);
  }

  // Equivalence: our code sets only the filter string; the amount-1 matrix is 255 - in per channel,
  // while the Playwright WebKit build measured unfiltered.
  await expect(worked).toContainText('Equivalence, stated plainly');
  await expect(worked).toContainText('contains no subtraction and no');
  await expect(worked).toContainText('255 − in');
  await expect(worked).toContainText('Playwright WebKit build');
  await expect(worked).toContainText('came out unfiltered');

  // Mechanism: the single ctx.filter assignment, no pixel loop, double-invert identity, same size, alpha note.
  const how = page.locator('section[aria-labelledby="how-invert-works"]');
  await expect(how).toContainText("ctx.filter = 'invert(100%)'");
  await expect(how).toContainText('no per-pixel loop');
  await expect(how).toContainText('255 minus each colour channel');
  await expect(how).toContainText('swatches-invert-image-invert-image.png');
  await expect(how).toContainText('alpha byte stayed 255');

  // Hand arithmetic, the unused shared radius variable, the alpha candidate and the separate
  // image-effects pixel loop stay in closed details.
  const technical = page.locator('details.ii-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('255 − 200 = 55');
  await expect(technical).toContainText('rgb(55, 135, 195)');
  await expect(technical).toContainText('rgb(0, 127, 255)');
  await expect(technical).toContainText("Math.max(1, Math.min(40, Math.round(num('radius', 8))))");
  await expect(technical).toContainText('never uses it');
  await expect(technical).toContainText('alpha still 128');
  await expect(how).toContainText('opaque pixels only');
  await expect(technical).toContainText('image-effects');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.ii-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image dimensions exceed the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('swatches-invert-image.png');
  await expect(limitDetails).toContainText('Applied invert filter.');
  await expect(limitDetails).toContainText('Choose an image file first.');
  await expect(limitDetails).toContainText('Canvas 2D context is unavailable.');
  await expect(limitDetails).toContainText('Could not encode image.');
  await expect(limitDetails).toContainText('no options object to the bitmap decoder');
  await expect(limitDetails).toContainText('no fallback pixel loop');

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

// Live replay through the real controls. No amount control exists to touch, so one run at the
// fixed invert(100%), then a second run on the download. Per the engine finding, centre pixels are
// asserted exactly per engine for the opaque blocks: Chromium gives 255 - channel (red becomes cyan);
// this Playwright WebKit build ignores ctx.filter on drawImage() and returns the input pixels
// unchanged. The semi-transparent block is asserted exactly under WebKit (unchanged) and with a +-2
// channel tolerance under Chromium. Double inversion returns the opaque starting pixels under either
// behaviour (inverted twice, or ignored twice).
test('invert-image fixture runs through the real controls: exact centre pixels per engine, then inverted twice back to the start', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/invert-image/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const isChromium = testInfo.project.name === 'desktop-chromium';

  const first = await applyInvert(page, 'swatches-invert-image.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('Applied invert filter.');
  await expect(sharp(first).metadata()).resolves.toMatchObject({ format: 'png', width: 540, height: 60 });
  for (const centre of CENTRES) {
    const actual = await pixel(first, centre.x, centre.y);
    if (!isChromium) {
      expect(actual, centre.name).toEqual([...centre.input]);
    } else if (centre.name === 'alphaRed') {
      const expected = AT_CHROMIUM[centre.name]!;
      expect(actual[3], centre.name).toBe(expected[3]);
      for (let c = 0; c < 3; c += 1) {
        expect(Math.abs(actual[c]! - expected[c]!), `${centre.name} channel ${c}`).toBeLessThanOrEqual(2);
      }
    } else {
      expect(actual, centre.name).toEqual([...AT_CHROMIUM[centre.name]]);
    }
  }

  // Double-invert round-trip on the downloaded PNG: opaque centres return to the fixture inputs.
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches-invert-image.png', mimeType: 'image/png', buffer: first });
  const second = await applyInvert(page, 'swatches-invert-image-invert-image.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('Applied invert filter.');
  await expect(sharp(second).metadata()).resolves.toMatchObject({ format: 'png', width: 540, height: 60 });
  for (const centre of CENTRES) {
    if (centre.name === 'alphaRed') continue; // premultiplied rounding may compound; opaque identity is the claim
    expect(await pixel(second, centre.x, centre.y), centre.name).toEqual([...centre.input]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('invert-image refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not inverted.
  await page.goto('/image-tools/invert-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/invert-image/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image dimensions exceed the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/invert-image/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image file first.');
});

test('invert-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/invert-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.ii-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for invert-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/invert-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ii-section')).toHaveCount(0);
});
