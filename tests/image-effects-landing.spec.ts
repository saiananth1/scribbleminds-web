import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 420 x 60 px PNG with seven opaque 60 px blocks (red, green, blue, grey 128,
// white, black, custom rust rgb(200, 120, 60)), made by .scratch/image-effects-probe/probe.mjs,
// which ports the pixel loops in src/tools/suite/images-extras.ts:1139-1220 verbatim through a
// Uint8ClampedArray. The registry description claims "21 effects"; the Effect select lists 11 and
// the branch implements those 11 only. Eight are pixel math (exact in any engine); blur and hue
// set ctx.filter and drawImage once, which this Playwright WebKit build ignores, so those two
// replay unfiltered under WebKit and are branched below. Vignette (gradient overlay) and grain
// (Math.random per pixel) are documented in the guide but not pixel-asserted here. The fixture
// is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/image-effects/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'red', x: 30, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 90, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 150, y: 30, input: [0, 0, 255, 255] },
  { name: 'grey128', x: 210, y: 30, input: [128, 128, 128, 255] },
  { name: 'white', x: 270, y: 30, input: [255, 255, 255, 255] },
  { name: 'black', x: 330, y: 30, input: [0, 0, 0, 255] },
  { name: 'custom', x: 390, y: 30, input: [200, 120, 60, 255] },
] as const;

// Exact centre pixels at registry defaults, from the probe (rows follow CENTRES order).
// Threshold grey128 is 0, not 255: 128*0.299 + 128*0.587 + 128*0.114 is 127.999... in floating point.
const EXPECTED = {
  duotone: [
    [184, 199, 253, 255], [122, 151, 254, 255], [224, 231, 252, 255], [141, 165, 254, 255],
    [34, 81, 255, 255], [248, 250, 252, 255], [133, 159, 254, 255],
  ],
  posterize4: [
    [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [170, 170, 170, 255],
    [255, 255, 255, 255], [0, 0, 0, 255], [170, 85, 85, 255],
  ],
  posterize2: [
    [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255],
    [255, 255, 255, 255], [0, 0, 0, 255], [255, 0, 0, 255],
  ],
  grayscale: [
    [76, 76, 76, 255], [150, 150, 150, 255], [29, 29, 29, 255], [128, 128, 128, 255],
    [255, 255, 255, 255], [0, 0, 0, 255], [137, 137, 137, 255],
  ],
  invert: [
    [0, 255, 255, 255], [255, 0, 255, 255], [255, 255, 0, 255], [127, 127, 127, 255],
    [0, 0, 0, 255], [255, 255, 255, 255], [55, 135, 195, 255],
  ],
  threshold: [
    [0, 0, 0, 255], [255, 255, 255, 255], [0, 0, 0, 255], [0, 0, 0, 255],
    [255, 255, 255, 255], [0, 0, 0, 255], [255, 255, 255, 255],
  ],
  solarize: [
    [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255], [127, 127, 127, 255],
    [0, 0, 0, 255], [0, 0, 0, 255], [55, 120, 60, 255],
  ],
} as const;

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

async function centresOf(buffer: Buffer) {
  const out: number[][] = [];
  for (const centre of CENTRES) out.push(await pixel(buffer, centre.x, centre.y));
  return out;
}

// Run once and download the named PNG. Consecutive posterize runs share the same filename and
// meta text, so poll the meta text AND wait for the download link's blob href to change from
// the previous run's href before clicking it.
async function applyEffect(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  const priorHref = (await link.count()) === 1 ? await link.getAttribute('href') : null;
  await page.locator('[data-wb-run]').click();
  await expect
    .poll(async () => (await page.locator('[data-wb-meta]').textContent()) ?? '', { timeout: 60000 })
    .toContain(`${filename} (420 × 60).`);
  if (priorHref) {
    await expect
      .poll(
        async () => {
          const href = await link.getAttribute('href');
          return Boolean(href && href !== priorHref);
        },
        { timeout: 60000 },
      )
      .toBe(true);
  }
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('image-effects landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/image-effects/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-effects\/$/);
  await expect(page.getByRole('heading', { name: 'Image Effects', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['effect-steps', 'effect-catalogue', 'worked-example', 'limits-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 420 x 60 px, seven opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(639);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 420, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: Choose file(s)/Choose file, the 11-value Effect select starting
  // at duotone, the secondary-field staging note, the run action and the download name/meta.
  const steps = page.locator('section[aria-labelledby="effect-steps"]');
  await expect(steps.locator('.ie-steps')).toContainText('Choose file(s)');
  await expect(steps.locator('.ie-steps')).toContainText('Choose file');
  await expect(steps.locator('.ie-steps')).toContainText('Or drop a file here');
  await expect(steps.locator('.ie-steps')).toContainText('.tiff');
  await expect(steps.locator('.ie-steps')).toContainText('.heic');
  await expect(steps.locator('.ie-steps')).toContainText('Effect');
  await expect(steps.locator('.ie-steps')).toContainText('duotone');
  await expect(steps.locator('.ie-steps')).toContainText('grayscale');
  await expect(steps.locator('.ie-steps')).toContainText('secondary fields');
  await expect(steps.locator('.ie-steps')).toContainText('Image Effects');
  await expect(steps.locator('.ie-steps')).toContainText('swatches-duotone.png');
  await expect(steps.locator('.ie-steps')).toContainText('420 × 60');

  // Catalogue: the honest count, the description-claim correction, per-effect controls and names.
  const catalogue = page.locator('section[aria-labelledby="effect-catalogue"]');
  await expect(catalogue).toContainText('11 effects here, not 21');
  await expect(catalogue).toContainText('halftone');
  await expect(catalogue).toContainText('sketch');
  await expect(catalogue).toContainText('edges');
  await expect(catalogue).toContainText('none of those three is in the Effect list');
  for (const suffix of [
    'your-file-duotone.png', 'your-file-posterized.png', 'your-file-threshold.png', 'your-file-emboss.png',
    'your-file-blurred.png', 'your-file-vignette.png', 'your-file-hue.png', 'your-file-grain.png',
    'your-file-solarize.png', 'your-file-invert.png', 'your-file-grayscale.png',
  ]) {
    await expect(catalogue).toContainText(suffix);
  }
  await expect(catalogue).toContainText('Levels (2–16)');
  await expect(catalogue).toContainText('Amount (1–30 px)');
  await expect(catalogue).toContainText('Amount (2–80)');
  await expect(catalogue).toContainText('Strength (0–100)');
  await expect(catalogue).toContainText('Threshold changes nothing for solarize');
  await expect(catalogue).toContainText('hardcoded per-channel 128');
  await expect(catalogue).toContainText('#2251ff');
  await expect(catalogue).toContainText('#f8fafc');
  await expect(catalogue).toContainText('Threshold 128, Amount 18, Degrees 120 and Strength 55');

  // Worked example: exact probe values and the distinguishing arithmetic.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(184, 199, 253)',
    'rgb(122, 151, 254)',
    'rgb(248, 250, 252)',
    'rgb(34, 81, 255)',
    'rgb(170, 85, 85)',
    'rgb(170, 170, 170)',
    'rgb(137, 137, 137)',
    'rgb(55, 135, 195)',
    'rgb(55, 120, 60)',
    'rgb(255, 255, 0)',
    '127.999',
    '0.299R + 0.587G + 0.114B',
    '137.08',
    '149.685',
    '76.245',
    '0, 85, 170, 255',
    'rgb(255, 0, 0)',
    'rgb(255, 248, 188)',
    '[-2, -1, 0, -1, 1, 1, 0, 1, 2]',
    'kernel sums to 1',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('Equivalence, stated plainly');
  await expect(worked).toContainText('ctx.filter');
  await expect(worked).toContainText('Playwright WebKit build');
  await expect(worked).toContainText('ignores');

  // Limits stay in closed details until opened, with cap, clamps, alpha and fallback facts.
  const limits = page.locator('section[aria-labelledby="limits-output"]');
  const limitDetails = limits.locator('details.ie-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('alpha 128');
  await expect(limitDetails).toContainText('blur(${amount}px)');
  await expect(limitDetails).toContainText('hue-rotate(${deg}deg)');
  await expect(limitDetails).toContainText('blur(18px)');
  await expect(limitDetails).toContainText('grain amount 22');
  await expect(limitDetails).toContainText('rgb(5, 28, 44)');
  await expect(limits).toContainText('swatches-posterized.png');

  // Failure detail stays in closed details until opened, with the processor's verbatim messages.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  const failureDetails = failures.locator('details.ie-technical');
  await expect(failureDetails).not.toHaveAttribute('open', '');
  await expect(failureDetails.locator('> div')).toBeHidden();
  await failureDetails.locator('summary').click();
  await expect(failureDetails.locator('> div')).toBeVisible();
  await expect(failureDetails).toContainText('Choose an image first.');
  await expect(failureDetails).toContainText('Canvas 2D context is unavailable.');
  await expect(failureDetails).toContainText('Could not encode image.');

  // This suite tool ships no marketing FAQs: no visible items and no FAQPage structured data.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (jsonLdText) {
    const jsonLd = JSON.parse(jsonLdText);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    expect(graph.find((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBeUndefined();
  }

  expect(uploads).toEqual([]);
});

test('image-effects fixture runs through the real controls: exact pixels per pixel-loop effect, engine-branched filter effects', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';

  await page.goto('/image-tools/image-effects/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const effect = page.getByRole('combobox', { name: 'Effect', exact: true });

  // First run at the defaults opens the workspace and reveals the secondary controls.
  const duotoneOut = await applyEffect(page, 'swatches-duotone.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-duotone.png (420 × 60).');
  await expect(sharp(duotoneOut).metadata()).resolves.toMatchObject({ format: 'png', width: 420, height: 60 });
  expect(await centresOf(duotoneOut)).toEqual(EXPECTED.duotone.map((row) => [...row]));
  await expect(effect).toHaveValue('duotone');

  const levels = page.getByRole('spinbutton', { name: 'Levels', exact: true });
  await expect(levels).toBeVisible();
  await expect(levels).toHaveValue('4');
  await expect(page.getByRole('spinbutton', { name: 'Threshold', exact: true })).toHaveValue('128');
  await expect(page.getByRole('spinbutton', { name: 'Amount', exact: true })).toHaveValue('18');
  await expect(page.getByRole('spinbutton', { name: 'Degrees', exact: true })).toHaveValue('120');
  await expect(page.getByRole('spinbutton', { name: 'Strength', exact: true })).toHaveValue('55');

  // Posterize at the default Levels 4, then Levels 2 (same filename/meta: href poll in helper).
  await effect.selectOption('posterize');
  const poster4 = await applyEffect(page, 'swatches-posterized.png');
  expect(await centresOf(poster4)).toEqual(EXPECTED.posterize4.map((row) => [...row]));

  await levels.fill('2');
  await expect(levels).toHaveValue('2');
  const poster2 = await applyEffect(page, 'swatches-posterized.png');
  expect(await centresOf(poster2)).toEqual(EXPECTED.posterize2.map((row) => [...row]));

  // Grayscale and invert: no control changes them; exact pixels both engines.
  await effect.selectOption('grayscale');
  const gray = await applyEffect(page, 'swatches-grayscale.png');
  expect(await centresOf(gray)).toEqual(EXPECTED.grayscale.map((row) => [...row]));

  await effect.selectOption('invert');
  const inv = await applyEffect(page, 'swatches-invert.png');
  expect(await centresOf(inv)).toEqual(EXPECTED.invert.map((row) => [...row]));

  // Threshold (grey128 -> 0 by the floating-point sum) and solarize (Threshold field unused).
  await effect.selectOption('threshold');
  const thr = await applyEffect(page, 'swatches-threshold.png');
  expect(await centresOf(thr)).toEqual(EXPECTED.threshold.map((row) => [...row]));

  await effect.selectOption('solarize');
  const sol = await applyEffect(page, 'swatches-solarize.png');
  expect(await centresOf(sol)).toEqual(EXPECTED.solarize.map((row) => [...row]));

  // Hue is ctx.filter hue-rotate(120deg) at the default Degrees. Chromium rotates colours but
  // leaves neutrals (grey/white/black) unchanged; this WebKit build ignores ctx.filter entirely.
  await effect.selectOption('hue');
  const hue = await applyEffect(page, 'swatches-hue.png');
  await expect(sharp(hue).metadata()).resolves.toMatchObject({ format: 'png', width: 420, height: 60 });
  const hueCentres = await centresOf(hue);
  if (!isChromium) {
    expect(hueCentres).toEqual(CENTRES.map((c) => [...c.input]));
  } else {
    expect(hueCentres[0]).not.toEqual([...CENTRES[0].input]); // red rotates
    expect(hueCentres[6]).not.toEqual([...CENTRES[6].input]); // rust rotates
    expect(hueCentres[3]).toEqual([...CENTRES[3].input]); // grey128 is neutral
    expect(hueCentres[4]).toEqual([...CENTRES[4].input]); // white is neutral
    expect(hueCentres[5]).toEqual([...CENTRES[5].input]); // black is neutral
  }

  // Blur is ctx.filter blur(18px) at the default Amount. WebKit returns the input unchanged;
  // in Chromium the black block's centre is lifted off black by its white/custom neighbours,
  // and the engine filter bleeds the transparent canvas it draws onto into the alpha there
  // (observed 234), so alpha is asserted as a range, not an exact byte.
  await effect.selectOption('blur');
  const blurred = await applyEffect(page, 'swatches-blurred.png');
  await expect(sharp(blurred).metadata()).resolves.toMatchObject({ format: 'png', width: 420, height: 60 });
  const blurCentres = await centresOf(blurred);
  if (!isChromium) {
    expect(blurCentres).toEqual(CENTRES.map((c) => [...c.input]));
  } else {
    expect(blurCentres[5]?.[0]).toBeGreaterThan(0);
    expect(blurCentres[5]?.[3]).toBeGreaterThan(200);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('image-effects refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(120_000);

  // A non-image named .png is refused by the decoder, not effected.
  await page.goto('/image-tools/image-effects/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('alert')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/image-effects/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/image-effects/');
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose an image first.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('image-effects landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-effects/');
    await expectPublicGuide(page);
    await expect(page.locator('section[aria-labelledby="effect-steps"] .ie-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-effects stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-effects/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ie-section')).toHaveCount(0);
});
