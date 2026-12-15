import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

// The background-generator processor (src/tools/suite/images-extras.ts) draws on a
// canvas and downloads one PNG; it emits no CSS text and has no stop-position
// controls. Replays below therefore assert the exact result line
// ("Generated <w> × <h> background."), the exact download filename and the PNG
// pixels that the two fixed stops (0 = Color, 1 = Second color) produce.
// Inputs/geometry were verified in .scratch/background-generator-probe/probe.mjs.
const ROUTE = '/image-tools/background-generator/';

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

function near(actual: number[], expected: readonly number[], tolerance: number) {
  return expected.every((value, index) => Math.abs(actual[index] - value) <= tolerance);
}

async function setColor(page: Page, name: string, value: string) {
  const input = page.locator(`input[name="${name}"]`);
  try {
    await input.fill(value);
  } catch {
    // Fall through to setting the control directly below.
  }
  if ((await input.inputValue()).toLowerCase() !== value.toLowerCase()) {
    await input.evaluate((el, v) => {
      (el as HTMLInputElement).value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }
  await expect(input).toHaveValue(value);
}

async function generate(page: Page, meta: string, filename: string) {
  // Live UI runs directly on the landing stage: one click generates.
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta, { timeout: 60000 });
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('background-generator landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/background-generator\/$/);
  await expect(page.getByRole('heading', { name: 'Background Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-steps', 'worked-examples', 'how-gradient-is-drawn', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and the exact PNG output; no CSS is promised.
  const steps = page.locator('.bgen-steps');
  await expect(steps).toContainText('Style');
  await expect(steps).toContainText('linear');
  await expect(steps).toContainText('radial');
  await expect(steps).toContainText('noise');
  await expect(steps).toContainText('Color');
  await expect(steps).toContainText('Second color');
  await expect(steps).toContainText('Width');
  await expect(steps).toContainText('Height');
  await expect(steps).toContainText('Angle (deg)');
  await expect(steps).toContainText('Background Generator');
  await expect(steps).toContainText('Generated 800 × 600 background.');
  await expect(steps).toContainText('background-800x600.png');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);
  await expect(page.locator('.tool-marketing-stack')).toContainText('No CSS text is output');

  // Worked examples carry the probe-verified geometry and output names.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Generated 1920 × 1080 background.');
  await expect(examples).toContainText('background-1920x1080.png');
  await expect(examples).toContainText('#2251ff');
  await expect(examples).toContainText('#00a9f4');
  await expect(examples).toContainText('1,357.65');
  await expect(examples).toContainText('763.68');
  await expect(examples).toContainText('Generated 800 × 600 background.');
  await expect(examples).toContainText('#ff6a00');
  await expect(examples).toContainText('#ee0979');
  await expect(examples).toContainText('(400, 300)');
  await expect(examples).toContainText('radius 560');
  await expect(examples).toContainText('(565.69, 424.26)');

  // Angle/stop semantics and clamped limits stay as published; detail stays closed.
  const drawn = page.locator('section[aria-labelledby="how-gradient-is-drawn"]');
  await expect(drawn).toContainText('Angle (deg) 0 therefore runs to the right');
  await expect(drawn).toContainText('two stops: 0 in Color and 1 in Second color');
  await expect(page.locator('section[aria-labelledby="limits-and-output"]')).toContainText('background-3840x64.png');
  const details = page.locator('.bgen-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('14,745,600');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Background Generator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('background-generator replay: radial 800 × 600, centre is Color and the edge moves toward Second color', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  // Fields live on the workspace stage: the first run click opens it.
  await page.locator('[data-wb-run]').click();
  await page.locator('[name=\"style\"]').waitFor({ state: 'visible' });
  await page.locator('[name="style"]').selectOption('radial');
  await setColor(page, 'color', '#ff6a00');
  await setColor(page, 'color2', '#ee0979');
  await page.locator('[name="width"]').fill('800');
  await page.locator('[name="height"]').fill('600');
  await page.locator('[name="angle"]').fill('45');

  const png = await generate(page, 'Generated 800 × 600 background.', 'background-800x600.png');
  await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png', width: 800, height: 600 });
  // Centre (400, 300) is stop 0: #ff6a00 = (255, 106, 0). A tolerance covers
  // canvas rasterisation at the exact centre pixel.
  const centre = await pixel(png, 400, 300);
  expect(near(centre, [255, 106, 0, 255], 10)).toBe(true);
  // Corner (0, 0) is 500 px from the centre of a 560 px radius, so it is most
  // of the way to #ee0979 = (238, 9, 121): blue well up, green well down.
  const corner = await pixel(png, 0, 0);
  expect(corner[3]).toBe(255);
  expect(corner[2]).toBeGreaterThan(70);
  expect(corner[1]).toBeLessThan(60);
});

test('background-generator replay: linear angle 0 runs left to right in canvas coordinates', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  // Fields live on the workspace stage: the first run click opens it.
  await page.locator('[data-wb-run]').click();
  await page.locator('[name=\"style\"]').waitFor({ state: 'visible' });
  await page.locator('[name="style"]').selectOption('linear');
  await setColor(page, 'color', '#ff6a00');
  await setColor(page, 'color2', '#ee0979');
  await page.locator('[name="width"]').fill('800');
  await page.locator('[name="height"]').fill('600');
  await page.locator('[name="angle"]').fill('0');

  const png = await generate(page, 'Generated 800 × 600 background.', 'background-800x600.png');
  await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png', width: 800, height: 600 });
  // Angle 0 endpoint is (800, 0): the left edge is stop 0 (#ff6a00) and the
  // right edge sits at 799/800 of the way to stop 1 (#ee0979).
  expect(near(await pixel(png, 0, 300), [255, 106, 0, 255], 10)).toBe(true);
  expect(near(await pixel(png, 799, 300), [238, 9, 121, 255], 15)).toBe(true);
});

test('background-generator replay: noise shifts only Color, per channel within ±32', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  // Fields live on the workspace stage: the first run click opens it.
  await page.locator('[data-wb-run]').click();
  await page.locator('[name=\"style\"]').waitFor({ state: 'visible' });
  await page.locator('[name="style"]').selectOption('noise');
  await setColor(page, 'color', '#2251ff');
  await setColor(page, 'color2', '#ee0979');
  await page.locator('[name="width"]').fill('200');
  await page.locator('[name="height"]').fill('100');
  await page.locator('[name="angle"]').fill('45');

  const png = await generate(page, 'Generated 200 × 100 background.', 'background-200x100.png');
  await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png', width: 200, height: 100 });
  // Base #2251ff = (34, 81, 255); each channel is base ±32 clamped to 0–255
  // (blue saturates at 255). Second color must not leak into the ranges.
  for (const [x, y] of [[0, 0], [100, 50], [199, 99]] as const) {
    const [r, g, b, a] = await pixel(png, x, y);
    expect(a).toBe(255);
    expect(r).toBeGreaterThanOrEqual(2);
    expect(r).toBeLessThanOrEqual(66);
    expect(g).toBeGreaterThanOrEqual(49);
    expect(g).toBeLessThanOrEqual(113);
    expect(b).toBeGreaterThanOrEqual(223);
    expect(b).toBeLessThanOrEqual(255);
  }
});

test('background-generator defines no size refusal: Width 5000 and Height 10 clamp to 3840 × 64', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  // Fields live on the workspace stage: the first run click opens it.
  await page.locator('[data-wb-run]').click();
  await page.locator('[name=\"style\"]').waitFor({ state: 'visible' });
  await page.locator('[name="width"]').fill('5000');
  await page.locator('[name="height"]').fill('10');

  const png = await generate(page, 'Generated 3840 × 64 background.', 'background-3840x64.png');
  await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png', width: 3840, height: 64 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('background-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for background-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/background-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bgen-section')).toHaveCount(0);
});
