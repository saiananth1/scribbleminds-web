import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: gradient-strip.png (480 x 480 px, opaque) made by
// .scratch/image-to-ascii-probe/probe.mjs, which ports the processor in
// src/tools/suite/images-workbench-suite.ts:450-467 (slug 'image-to-ascii'):
//   cols = Math.max(24, Math.min(140, Math.round(num('width', 72))))
//   rows = Math.max(10, Math.round((height / width) * cols * 0.5))
//   ramp = '@%#*+=-:. ', lum = (0.299R + 0.587G + 0.114B) / 255,
//   char = ramp[min(9, floor(lum * 9))], text = lines.join('\n'), no download.
// Expected outputs live in tests/fixtures/examples/image-to-ascii/cases.json.
// The fixture's 20 px grey blocks are uniform and mid-ramp-band, and each
// output cell at width 24 (20 x 40 px) or 48 (10 x 20 px) sits inside one
// block, so the canvas resize step cannot flip a character between the
// probe's area-average model and an engine's centre-sample/bilinear filter.
// Sub-cell detail (the probe's single-pixel cases) is engine-dependent and
// is not replayed live. The fixture is a test asset, never served here.
const ROUTE = '/image-tools/image-to-ascii/';
const fixturePng = fileURLToPath(
  new URL('./fixtures/examples/image-to-ascii/gradient-strip.png', import.meta.url),
);
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/image-to-ascii/cases.json', import.meta.url),
);

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

interface AsciiCase {
  name: string;
  description: string;
  source: { width: number; height: number };
  widthInput: number;
  cols: number;
  rows: number;
  meta: string;
  expected: string;
}

interface CaseBook {
  ramp: string;
  fixture: { file: string; width: number; height: number; blockWidthPx: number; levels: number[]; size: number };
  clampCases: { widthInput: number; cols: number }[];
  rowCases: { source: string; widthInput: number; cols: number; formulaRows: number; rows: number }[];
  cases: AsciiCase[];
  alphaCases: { name: string; rgba: number[]; cols: number; rows: number; meta: string; expected: string }[];
}

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: AsciiCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

async function pixel(buffer: Buffer, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

// Text outputs render as a <pre> inside [data-wb-output] (format 'code'),
// never a textarea. Raw textContent, not toContainText: the grid's spaces
// (the ramp's last character) and exact row contents are the assertion.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function runAtWidth(page: Page, width: string, expected: string, meta: string) {
  await page.getByRole('spinbutton', { name: 'Character width (columns)' }).fill(width);
  await page.locator('[data-wb-run]').click();
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toContainText(meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('image-to-ascii landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const book = await loadCases();
  const cases = byName(book.cases);
  const gradient24 = cases.get('gradient-strip-width24')!;
  const gradient48 = cases.get('gradient-strip-width48')!;

  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-to-ascii\/$/);
  await expect(page.getByRole('heading', { name: 'Image to ASCII Art', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'worked-example', 'ramp-and-rows', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = await page.locator('.ia-section').evaluateAll((els) => els.map((el) => el.textContent || '').join('\n'));
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Fixture matches the worked example: 480 x 480, opaque grey blocks at the quoted levels.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(book.fixture.size);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 480, height: 480 });
  expect(await pixel(fixture, 10, 10)).toEqual([0, 0, 0, 255]);
  expect(await pixel(fixture, 90, 10)).toEqual([128, 128, 128, 255]);
  expect(await pixel(fixture, 190, 10)).toEqual([255, 255, 255, 255]);
  expect(await pixel(fixture, 470, 10)).toEqual([99, 99, 99, 255]);
  expect(book.fixture.levels).toEqual([0, 42, 71, 99, 128, 156, 184, 212, 240, 255]);
  expect(book.ramp).toBe('@%#*+=-:. ');
  expect(book.clampCases).toContainEqual({ widthInput: 10, cols: 24 });
  expect(book.clampCases).toContainEqual({ widthInput: 200, cols: 140 });

  // Steps quote the real controls and the staging: width is a hidden secondary
  // field on the landing page until a file opens the workspace; no live run.
  const steps = page.locator('.ia-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('image/*');
  await expect(steps).toContainText('first file it is given');
  await expect(steps).toContainText('Character width (columns)');
  await expect(steps).toContainText('min 24');
  await expect(steps).toContainText('max 140');
  await expect(steps).toContainText('step 4');
  await expect(steps).toContainText('stays hidden until a file is chosen');
  await expect(steps).toContainText('converts nothing yet');
  await expect(steps).toContainText('Convert to ASCII');
  await expect(steps).toContainText('24 × 12 ASCII character grid');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('no download button');

  // Worked example: the grid in the guide is verbatim the probe output.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  const workedPre = await worked.locator('pre.ia-grid').evaluate((el) => el.textContent ?? '');
  expect(workedPre).toBe(gradient24.expected);
  expect(workedPre.split('\n')).toHaveLength(12);
  expect(workedPre.split('\n')[0]).toBe('@%#*+=-:. @%#*+=-:. @%#*');
  await expect(worked).toContainText('480 × 480');
  await expect(worked).toContainText('0, 42, 71, 99, 128, 156, 184, 212, 240, 255');
  await expect(worked).toContainText('24 × 12 ASCII character grid');
  expect(await worked.evaluate((el) => el.textContent ?? '')).toContain(gradient48.expected.split('\n')[0]);
  await expect(worked).toContainText('48 × 24 ASCII character grid');

  // Ramp and rows: exact string, luminance formula, bands' edge case, pure
  // primaries, the 0.5 row factor with its 10-row floor, alpha never read.
  const rampSection = page.locator('section[aria-labelledby="ramp-and-rows"]');
  const rampText = await rampSection.evaluate((el) => el.textContent ?? '');
  expect(rampText).toContain('@%#*+=-:. ');
  await expect(rampSection).toContainText('Math.floor(lum × 9)');
  await expect(rampSection).toContainText('(0.299 × R + 0.587 × G + 0.114 × B) / 255');
  await expect(rampSection).toContainText('grey 254 is still');
  expect(rampText).toContain('pure red 255 is #');
  expect(rampText).toContain('pure green 255 is =');
  expect(rampText).toContain('pure blue 255 is %');
  await expect(rampSection).toContainText('Math.max(10, Math.round((height / width) × columns × 0.5))');
  await expect(rampSection).toContainText('240 × 120');
  await expect(rampSection).toContainText('raised to 10');
  await expect(rampSection).toContainText('RGB 255,255,255 with alpha 0');
  await expect(rampSection).toContainText('prints a space');
  await expect(rampSection).toContainText('not composited over white');

  // Limits stay in a closed disclosure until opened, with the in-code clamps,
  // the canvas-filter caveat, the preview truncation and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const details = limits.locator('details.ia-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').click();
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText("Math.max(24, Math.min(140, Math.round(num('width', 72))))");
  await expect(details).toContainText('width 10 becomes 24');
  await expect(details).toContainText('width 200 becomes 140');
  await expect(details).toContainText('72.6 becomes 73');
  await expect(details).toContainText('40,000,000');
  await expect(details).toContainText('Image dimensions exceed the 40-megapixel browser canvas limit.');
  await expect(details).toContainText('sets no smoothing flag or quality');
  await expect(details).toContainText('single');
  await expect(details).toContainText('600 lines or 120,000 characters');
  await expect(details).toContainText('Copy output');
  await expect(details).toContainText('Choose an image file first.');
  await expect(details).toContainText('Canvas 2D context is unavailable.');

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

// Live replay through the real controls. Staging: the width spinbutton is a
// secondary (hidden-on-landing) field, revealed when the chosen file opens
// the workspace; liveRun is false, so the run is the explicit [data-wb-run]
// click. Output is read from the <pre> textContent (see outputText above).
// Width 10 also replays to prove the processor-side clamp to 24 columns.
test('image-to-ascii fixture runs through the real controls at widths 24, 48 and clamped 10', async ({ page }) => {
  test.setTimeout(90_000);
  const book = await loadCases();
  const cases = byName(book.cases);
  const gradient24 = cases.get('gradient-strip-width24')!;
  const gradient48 = cases.get('gradient-strip-width48')!;

  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const width = page.getByRole('spinbutton', { name: 'Character width (columns)' });
  await expect(width).toBeVisible();
  await expect(width).toHaveValue('72');

  await runAtWidth(page, '24', gradient24.expected, '24 × 12 ASCII character grid');
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  await runAtWidth(page, '48', gradient48.expected, '48 × 24 ASCII character grid');

  // Below the registered minimum: the processor clamps to 24 columns in code.
  await runAtWidth(page, '10', gradient24.expected, '24 × 12 ASCII character grid');
});

// Documented but not forced here: "Canvas 2D context is unavailable." cannot
// be produced through the real controls.
test('image-to-ascii refuses a run with no file and an undecodable file, with no grid output', async ({ page }) => {
  test.setTimeout(90_000);

  await page.goto('/app/image-to-ascii/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image file first.', { timeout: 20_000 });

  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles({
    name: 'gradient-strip.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not a png'),
  });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  expect(((await page.locator('[data-wb-error]').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.locator('[data-wb-output] pre')).toHaveCount(0);
});

test('image-to-ascii landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    await expect(page.locator('.ia-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-to-ascii stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-to-ascii/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ia-section')).toHaveCount(0);
});
