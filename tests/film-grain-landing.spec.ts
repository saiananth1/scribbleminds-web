import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 120 x 80 px opaque PNG in five 24 px-wide blocks (flat gray 128, flat rust
// rgb(200,120,60), flat black, flat white, then a gray-30 to gray-200 step), made by
// .scratch/film-grain-probe/probe.mjs. The processor (src/tools/suite/images-extras.ts, slug
// 'film-grain') draws ONE Math.random() per pixel, n = rng * amount * 2 - amount with amount
// rounded and clamped to 2..80 (default 18), and adds that same n to R, G and B with clamping
// to 0..255; alpha is never written. There is no seed field and no crypto RNG, so a live run
// cannot reproduce exact pixels: the landing quotes exact stub-RNG pixels (deterministic cycle
// substituted at the same call point in the probe, labelled as stub-only) and describes live
// runs statistically, and this spec asserts STRUCTURE only for live runs — same dimensions and
// PNG format, per-pixel delta bounds of +/-amount around each block's base, equal channel
// shifts (channel differences preserved where nothing clips), flat-field variance > 0, means
// preserved within tolerance away from the 0/255 clamps, one-sided means at black/white, and
// alpha untouched. It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/film-grain/fields.png', import.meta.url));

const BLOCKS = [
  { name: 'gray128', x0: 0, x1: 24, base: [128, 128, 128] },
  { name: 'rust', x0: 24, x1: 48, base: [200, 120, 60] },
  { name: 'black', x0: 48, x1: 72, base: [0, 0, 0] },
  { name: 'white', x0: 72, x1: 96, base: [255, 255, 255] },
  { name: 'step30', x0: 96, x1: 108, base: [30, 30, 30] },
  { name: 'step200', x0: 108, x1: 120, base: [200, 200, 200] },
] as const;

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

async function regionStats(buffer: Buffer, x0: number, x1: number, base: readonly number[]) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const sums = [0, 0, 0];
  const sumsSq = [0, 0, 0];
  const mins = [255, 255, 255];
  const maxs = [0, 0, 0];
  const uniques = new Set<number>();
  let n = 0;
  let diffViolations = 0;
  let alphaBad = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const o = (y * info.width + x) * 4;
      const p = [data[o], data[o + 1], data[o + 2]];
      n += 1;
      uniques.add(p[0]);
      for (let c = 0; c < 3; c += 1) {
        sums[c] += p[c];
        sumsSq[c] += p[c] * p[c];
        mins[c] = Math.min(mins[c], p[c]);
        maxs[c] = Math.max(maxs[c], p[c]);
      }
      if (p[0] - p[1] !== base[0] - base[1] || p[1] - p[2] !== base[1] - base[2]) diffViolations += 1;
      if (data[o + 3] !== 255) alphaBad += 1;
    }
  }
  const mean = sums.map((s) => s / n);
  const sd = sumsSq.map((s, c) => Math.sqrt(Math.max(0, s / n - mean[c] ** 2)));
  return { n, mean, sd, mins, maxs, diffViolations, alphaBad, uniqueCount: uniques.size };
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function applyGrain(page: Page) {
  const filename = 'fields-grain.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('film-grain landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/film-grain/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/film-grain\/$/);
  await expect(page.getByRole('heading', { name: 'Film Grain', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['grain-steps', 'worked-example', 'how-noise-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 120 x 80 px, opaque, exact inputs at the block corners.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(397);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  expect(await pixel(fixture, 0, 0)).toEqual([128, 128, 128, 255]);
  expect(await pixel(fixture, 24, 0)).toEqual([200, 120, 60, 255]);
  expect(await pixel(fixture, 48, 0)).toEqual([0, 0, 0, 255]);
  expect(await pixel(fixture, 72, 0)).toEqual([255, 255, 255, 255]);
  expect(await pixel(fixture, 107, 0)).toEqual([30, 30, 30, 255]);
  expect(await pixel(fixture, 108, 0)).toEqual([200, 200, 200, 255]);
  expect(await pixel(fixture, 119, 79)).toEqual([200, 200, 200, 255]);

  // Steps quote the real controls: one file field with its accepted extensions, the single
  // Amount number field at its registry default with processor-side rounding/clamping, no
  // grain-size/monochrome/seed control, and the run action.
  const steps = page.locator('.grain-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('.png');
  await expect(steps).toContainText('.heic');
  await expect(steps).toContainText('.tga');
  await expect(steps).toContainText('Amount');
  await expect(steps).toContainText('starts at 18');
  await expect(steps).toContainText('clamps it to the range 2 to 80');
  await expect(steps).toContainText('entering 0 runs at 2');
  await expect(steps).toContainText('entering 999 runs at 80');
  await expect(steps).toContainText('no grain-size control, no monochrome or colour toggle, no seed');
  await expect(steps).toContainText('Film Grain');
  await expect(steps).toContainText('fields-grain.png');
  await expect(steps).toContainText('fields-grain.png (120 × 80).');

  // Worked example: stub-RNG exact pixels are labelled stub-only, and the real-run paragraph
  // quotes only statistics (mean, standard deviation, ranges), never live exact pixels.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    '110, 119, 128, 137',
    'rgb(182, 102, 42)',
    'rgb(191, 111, 51)',
    'rgb(200, 120, 60)',
    'rgb(209, 129, 69)',
    '0, 0, 0, 9',
    '237, 246, 255, 255',
    '39, then 182',
    '143 gap',
    '170',
    '48, 88, 128, 168',
    '128.08',
    '10.61',
    '4.23',
    '250.32',
    'stub only, not a live run',
    'cannot be quoted in advance',
  ]) {
    await expect(worked).toContainText(value);
  }

  // Noise rules: one shared uniform draw, no coloured grain, no clumping step, clamping bias
  // at the extremes, and alpha left as read.
  const noise = page.locator('section[aria-labelledby="how-noise-works"]');
  await expect(noise).toContainText('n = Math.random() × Amount × 2 − Amount');
  await expect(noise).toContainText('never adds coloured grain');
  await expect(noise).toContainText('Amount / √3');
  await expect(noise).toContainText('no blur, averaging or neighbour step');
  await expect(noise).toContainText('16.0% and 17.1%');
  await expect(noise).toContainText('alpha byte as it was read');

  // Hand arithmetic, rounding bound and reproducibility equivalence stay in closed details.
  const technical = page.locator('details.grain-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('0.75 × 36 − 18 = +9');
  await expect(technical).toContainText('0.75 × 160 − 80 = +40');
  await expect(technical).toContainText('can reach 146');
  await expect(technical).toContainText('never 147');
  await expect(technical).toContainText('identical draws at the per-pixel call point');
  await expect(technical).toContainText('no alpha check');
  await expect(technical).toContainText('falls back to 18');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.grain-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('fields-grain.png');
  await expect(limitDetails).toContainText('fields-grain.png (120 × 80).');
  await expect(limitDetails).toContainText('Choose an image first.');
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

// Live runs are unseeded: assert structure and statistics, never exact pixels.
// Tolerances are many standard errors wide for the block sizes used (gray block n=1920,
// SE of the mean at Amount 18 is ~0.24; at Amount 80, ~1.05; step blocks n=960).
test('film-grain fixture runs through the real controls at the default Amount: bounded uniform shift, channel differences kept', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/film-grain/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the secondary Amount field that is
  // hidden on the landing stage; the first run below is at its starting value.
  const amount = page.locator('[name="amount"]');
  await expect(amount).toBeVisible();
  await expect(amount).toHaveValue('18');

  const out = await applyGrain(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('fields-grain.png (120 × 80).');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });

  // Gray 128: every channel equal (one shared draw), values within +/-18 of 128
  // (110..146 after clamp-byte rounding), variance > 0, mean preserved within tolerance.
  const gray = await regionStats(out, 0, 24, [128, 128, 128]);
  expect(gray.diffViolations).toBe(0);
  expect(gray.alphaBad).toBe(0);
  expect(gray.mins[0]).toBeGreaterThanOrEqual(110);
  expect(gray.maxs[0]).toBeLessThanOrEqual(146);
  expect(gray.mean[0]).toBeGreaterThan(126.5);
  expect(gray.mean[0]).toBeLessThan(129.5);
  expect(gray.sd[0]).toBeGreaterThan(9);
  expect(gray.sd[0]).toBeLessThan(12);
  expect(gray.uniqueCount).toBeGreaterThan(20);

  // Rust: identical shift per channel preserves the 80/60 channel gaps exactly (no clipping
  // at Amount 18), each channel stays within +/-18 of its base, means near base.
  const rustBlock = BLOCKS[1];
  const rust = await regionStats(out, rustBlock.x0, rustBlock.x1, rustBlock.base);
  expect(rust.diffViolations).toBe(0);
  expect(rust.alphaBad).toBe(0);
  for (let c = 0; c < 3; c += 1) {
    expect(rust.mins[c]).toBeGreaterThanOrEqual(rustBlock.base[c] - 18);
    expect(rust.maxs[c]).toBeLessThanOrEqual(rustBlock.base[c] + 18);
    expect(rust.mean[c]).toBeGreaterThan(rustBlock.base[c] - 1.5);
    expect(rust.mean[c]).toBeLessThan(rustBlock.base[c] + 1.5);
  }

  // Black can only brighten: 0..18, mean pulled above 0 but well below the mid-tone move.
  const black = await regionStats(out, 48, 72, [0, 0, 0]);
  expect(black.diffViolations).toBe(0);
  expect(black.alphaBad).toBe(0);
  expect(black.mins[0]).toBeGreaterThanOrEqual(0);
  expect(black.maxs[0]).toBeLessThanOrEqual(18);
  expect(black.mean[0]).toBeGreaterThan(3);
  expect(black.mean[0]).toBeLessThan(6);
  expect(black.sd[0]).toBeGreaterThan(0);

  // White can only darken: 237..255, mean pulled below 255.
  const white = await regionStats(out, 72, 96, [255, 255, 255]);
  expect(white.diffViolations).toBe(0);
  expect(white.alphaBad).toBe(0);
  expect(white.mins[0]).toBeGreaterThanOrEqual(237);
  expect(white.maxs[0]).toBeLessThanOrEqual(255);
  expect(white.mean[0]).toBeGreaterThan(249);
  expect(white.mean[0]).toBeLessThan(252);

  // Step sides keep their own means and ranges; the step itself survives in the averages.
  const step30 = await regionStats(out, 96, 108, [30, 30, 30]);
  const step200 = await regionStats(out, 108, 120, [200, 200, 200]);
  expect(step30.alphaBad).toBe(0);
  expect(step200.alphaBad).toBe(0);
  expect(step30.mins[0]).toBeGreaterThanOrEqual(12);
  expect(step30.maxs[0]).toBeLessThanOrEqual(48);
  expect(step30.mean[0]).toBeGreaterThan(28.5);
  expect(step30.mean[0]).toBeLessThan(31.5);
  expect(step200.mins[0]).toBeGreaterThanOrEqual(182);
  expect(step200.maxs[0]).toBeLessThanOrEqual(218);
  expect(step200.mean[0]).toBeGreaterThan(198.5);
  expect(step200.mean[0]).toBeLessThan(201.5);
  expect(step200.mean[0] - step30.mean[0]).toBeGreaterThan(165);
  expect(step200.mean[0] - step30.mean[0]).toBeLessThan(175);
});

test('film-grain Amount is rounded and clamped by the processor: 999 behaves as 80 and 0 behaves as 2', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/film-grain/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);
  const amount = page.locator('[name="amount"]');
  await expect(amount).toBeVisible();
  await expect(amount).toHaveValue('18');

  // 999 clamps to 80: gray stays within 48..208 with the wide uniform spread (sd ~46),
  // black reaches at most 80 with a one-sided mean near 20, and rust's blue channel
  // visibly clips at 0 while its red channel clips at 255.
  await amount.fill('999');
  await expect(amount).toHaveValue('999');
  const atClampedHigh = await applyGrain(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('fields-grain.png (120 × 80).');
  await expect(sharp(atClampedHigh).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });

  const gray80 = await regionStats(atClampedHigh, 0, 24, [128, 128, 128]);
  expect(gray80.diffViolations).toBe(0);
  expect(gray80.alphaBad).toBe(0);
  expect(gray80.mins[0]).toBeGreaterThanOrEqual(48);
  expect(gray80.maxs[0]).toBeLessThanOrEqual(208);
  expect(gray80.mean[0]).toBeGreaterThan(123);
  expect(gray80.mean[0]).toBeLessThan(133);
  expect(gray80.sd[0]).toBeGreaterThan(40);
  expect(gray80.sd[0]).toBeLessThan(52);

  const black80 = await regionStats(atClampedHigh, 48, 72, [0, 0, 0]);
  expect(black80.maxs[0]).toBeLessThanOrEqual(80);
  expect(black80.mean[0]).toBeGreaterThan(17);
  expect(black80.mean[0]).toBeLessThan(23);

  const rust80 = await regionStats(atClampedHigh, 24, 48, [200, 120, 60]);
  expect(rust80.alphaBad).toBe(0);
  expect(rust80.mins[2]).toBe(0);
  expect(rust80.maxs[0]).toBe(255);
  // Clipping at Amount 80 necessarily breaks some channel gaps (blue floored, red capped).
  expect(rust80.diffViolations).toBeGreaterThan(0);

  // 0 clamps to 2: the gray block collapses to 126..130 with small but nonzero variance,
  // proving the processor clamped instead of applying a zero or negative amount.
  await amount.fill('0');
  await expect(amount).toHaveValue('0');
  const atClampedLow = await applyGrain(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('fields-grain.png (120 × 80).');

  const gray2 = await regionStats(atClampedLow, 0, 24, [128, 128, 128]);
  expect(gray2.diffViolations).toBe(0);
  expect(gray2.alphaBad).toBe(0);
  expect(gray2.mins[0]).toBeGreaterThanOrEqual(126);
  expect(gray2.maxs[0]).toBeLessThanOrEqual(130);
  expect(gray2.mean[0]).toBeGreaterThan(127);
  expect(gray2.mean[0]).toBeLessThan(129);
  expect(gray2.sd[0]).toBeGreaterThan(0.5);
  expect(gray2.sd[0]).toBeLessThan(2);
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('film-grain refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not grained.
  await page.goto('/image-tools/film-grain/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fields.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/film-grain/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/film-grain/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('film-grain landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/film-grain/');
    await expectPublicGuide(page);
    await expect(page.locator('.grain-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for film-grain stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/film-grain/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.grain-section')).toHaveCount(0);
});
