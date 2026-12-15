import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// The mesh-gradient-generator processor (src/tools/suite/images-extras.ts,
// shared background/mesh/pattern branch) fills the canvas with Second color,
// then paints exactly seven seeded radial-gradient blobs (Color, Second
// color, #f59e0b, #10b981, #8b5cf6, #ef4444, Color), each fading to
// rgba(255,255,255,0), and downloads one PNG named background-<w>x<h>.png.
// Geometry and the 320 x 180 pixel expectations were verified by porting the
// branch PRNG (seed * 2654435761 >>> 0, then an LCG) in
// .scratch/mesh-gradient-generator-probe/probe.mjs, which writes
// tests/fixtures/examples/mesh-gradient-generator/cases.json. Canvas pixel
// assertions use a tolerance around that premultiplied-alpha model; the
// blob geometry itself is exact and deterministic for a given seed.
const ROUTE = '/image-tools/mesh-gradient-generator/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/mesh-gradient-generator/cases.json', import.meta.url),
);
const PIXEL_TOLERANCE = 20;

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

interface PixelPoint {
  x: number;
  y: number;
  expected: number[];
}

interface ReplayCase {
  name: string;
  width: number;
  height: number;
  seedRounded: number;
  meta: string;
  filename: string;
  points: Record<string, PixelPoint>;
}

interface CaseBook {
  pixelExpectations: ReplayCase[];
}

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

function near(actual: number[], expected: readonly number[], tolerance: number) {
  return expected.every((value, index) => Math.abs(actual[index] - value) <= tolerance);
}

// Consecutive runs share the meta line and filename, so poll the meta text
// AND wait for the download link's blob href to change from the previous
// run's href before clicking it (live-run debounced runs are also absorbed:
// any href change after the fields are set already carries the new values).
async function generate(page: Page, meta: string, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  const priorHref = (await link.count()) === 1 ? await link.getAttribute('href') : null;
  await page.locator('[data-wb-run]').click();
  await expect
    .poll(async () => (await page.locator('[data-wb-meta]').textContent()) ?? '', { timeout: 60000 })
    .toContain(meta);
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

test('mesh-gradient-generator landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/mesh-gradient-generator\/$/);
  await expect(page.getByRole('heading', { name: 'Mesh Gradient Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-steps', 'worked-examples', 'how-seed-and-colours-work', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and the exact PNG output; no CSS is promised.
  const steps = page.locator('section[aria-labelledby="generate-steps"]');
  await expect(steps.locator('.mgrad-steps')).toContainText('Color');
  await expect(steps.locator('.mgrad-steps')).toContainText('Second color');
  await expect(steps.locator('.mgrad-steps')).toContainText('Width');
  await expect(steps.locator('.mgrad-steps')).toContainText('Height');
  await expect(steps.locator('.mgrad-steps')).toContainText('Seed');
  await expect(steps.locator('.mgrad-steps')).toContainText('Mesh Gradient Generator');
  await expect(steps.locator('.mgrad-steps')).toContainText('Generated 320 × 180 background.');
  await expect(steps.locator('.mgrad-steps')).toContainText('background-320x180.png');
  await expect(steps).toContainText('No CSS text is output');
  await expect(steps).toContainText('keep the Seed value');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Worked examples carry the probe-verified blob geometry and output names.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Generated 1920 × 1080 background.');
  await expect(examples).toContainText('background-1920x1080.png');
  await expect(examples).toContainText('#2251ff');
  await expect(examples).toContainText('#00a9f4');
  await expect(examples).toContainText('#f59e0b');
  await expect(examples).toContainText('#10b981');
  await expect(examples).toContainText('#8b5cf6');
  await expect(examples).toContainText('#ef4444');
  await expect(examples).toContainText('(579.00, 1078.04)');
  await expect(examples).toContainText('932.40');
  await expect(examples).toContainText('(771.17, 867.07)');
  await expect(examples).toContainText('1144.33');
  await expect(examples).toContainText('(293.69, 381.46)');
  await expect(examples).toContainText('998.21');
  await expect(examples).toContainText('Generated 320 × 180 background.');
  await expect(examples).toContainText('RGB 0, 169, 244');
  await expect(examples).toContainText('RGB 154, 151, 214');

  // Fixed seven-blob palette, radial fade and clamped limits stay as
  // published; technical detail stays closed until opened.
  const drawn = page.locator('section[aria-labelledby="how-seed-and-colours-work"]');
  await expect(drawn).toContainText('blobs are then painted in sequence');
  await expect(drawn).toContainText('Blobs 3 to 6 are fixed');
  await expect(drawn).toContainText('rgba(255,255,255,0)');
  await expect(drawn).toContainText('between 0.25 and just under 0.60');
  await expect(drawn).toContainText('always seven');
  await expect(page.locator('section[aria-labelledby="limits-and-output"]')).toContainText('background-3840x64.png');
  const details = page.locator('.mgrad-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('3668339987');
  await expect(details).toContainText('1640531535');
  await expect(details).toContainText('14,745,600');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Mesh Gradient Generator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('mesh-gradient-generator replay at 320 × 180: seed 3 pixels match the probe model, repeat is identical, seed 42 differs', async ({ page }) => {
  test.setTimeout(180_000);
  const book = await loadCases();
  const seed3 = book.pixelExpectations.find((entry) => entry.name === 'seed3-320x180')!;
  const seed42 = book.pixelExpectations.find((entry) => entry.name === 'seed42-320x180')!;
  expect(seed3).toBeTruthy();
  expect(seed42).toBeTruthy();

  await page.goto(ROUTE);
  // Fields live on the workspace stage: the first run click opens it. The
  // number fields are scoped to the workbench form and named by their exact
  // spinbutton labels (Width, Height, Seed from the jelly field labels).
  const stage = page.locator('form.wb-form');
  const widthField = stage.getByRole('spinbutton', { name: 'Width', exact: true });
  const heightField = stage.getByRole('spinbutton', { name: 'Height', exact: true });
  const seedField = stage.getByRole('spinbutton', { name: 'Seed', exact: true });
  await page.locator('[data-wb-run]').click();
  await expect(widthField).toBeVisible();
  await expect(heightField).toBeVisible();
  await expect(seedField).toBeVisible();
  await expect(widthField).toHaveValue('1920');
  await expect(heightField).toHaveValue('1080');
  await expect(seedField).toHaveValue('3');
  await widthField.fill('320');
  await heightField.fill('180');
  await seedField.fill('3');

  const first = await generate(page, seed3.meta, seed3.filename);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(sharp(first).metadata()).resolves.toMatchObject({ format: 'png', width: 320, height: 180 });
  // Corner and centre within tolerance of the probe's premultiplied model.
  const corner = await pixel(first, seed3.points.corner.x, seed3.points.corner.y);
  expect(near(corner, seed3.points.corner.expected, PIXEL_TOLERANCE), `corner ${corner} vs ${seed3.points.corner.expected}`).toBe(true);
  const centre = await pixel(first, seed3.points.centre.x, seed3.points.centre.y);
  expect(near(centre, seed3.points.centre.expected, PIXEL_TOLERANCE), `centre ${centre} vs ${seed3.points.centre.expected}`).toBe(true);
  const bottomRight = await pixel(first, seed3.points.bottomRight.x, seed3.points.bottomRight.y);
  expect(near(bottomRight, seed3.points.bottomRight.expected, PIXEL_TOLERANCE)).toBe(true);

  // Same seed, size and colours again: identical bytes (and therefore pixels).
  const second = await generate(page, seed3.meta, seed3.filename);
  expect(second.equals(first)).toBe(true);
  expect(await pixel(second, seed3.points.centre.x, seed3.points.centre.y)).toEqual(centre);

  // A different seed re-places every blob: bytes differ and the centre
  // matches the seed 42 model instead of the seed 3 one.
  await seedField.fill('42');
  const other = await generate(page, seed42.meta, seed42.filename);
  await expect(sharp(other).metadata()).resolves.toMatchObject({ format: 'png', width: 320, height: 180 });
  expect(other.equals(first)).toBe(false);
  const otherCentre = await pixel(other, seed42.points.centre.x, seed42.points.centre.y);
  expect(near(otherCentre, seed42.points.centre.expected, PIXEL_TOLERANCE)).toBe(true);
  expect(near(otherCentre, seed3.points.centre.expected, PIXEL_TOLERANCE)).toBe(false);
});

test('mesh-gradient-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for mesh-gradient-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/mesh-gradient-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mgrad-section')).toHaveCount(0);
});
