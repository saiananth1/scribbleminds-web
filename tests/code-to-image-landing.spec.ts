import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// The processor (src/tools/suite/dev-extras.ts, code-to-image branch) draws on a fixed 1200 px-wide
// canvas: lines split on '\n', capped at 60, height = max(160, lines × 28 + 72), each line sliced to
// 95 characters, on #0b1220 with a 36 px #111c30 header and radius-6 dots. No language, theme, font
// size, padding or scale control exists in the registry — the landing states their absence instead.
// The fixture below is the 5-line worked example (1200 × 212 px download); it is a test asset only,
// never served from the landing page. Geometry was verified in .scratch/code-to-image-probe/probe.mjs;
// the flat fills and dot colours are asserted live below against the real canvas, while glyph pixels
// are not asserted because they depend on the monospace font available in the rendering browser.
const ROUTE = '/developer-tools/code-to-image/';
const exampleCode = fileURLToPath(new URL('./fixtures/examples/code-to-image/snippet.txt', import.meta.url));
const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function renderCode(page: Page) {
  await page.locator('[data-wb-run]').click();
  // Workbench downloads are labelled "Download code.png": the filename is fixed by the processor.
  const link = page.getByRole('link', { name: 'Download code.png', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('code.png');
  return readFile((await download.path())!);
}

test('code-to-image landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/code-to-image\/$/);
  await expect(page.getByRole('heading', { name: 'Code To Image', level: 1 })).toBeVisible();

  for (const id of ['render-code', 'worked-example', 'fixed-layout', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.ci-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Code To Image');
  await expect(steps).toContainText('code.png');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked example carries the fixture snippet and the probe-verified dimension math.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  expect(await example.locator('.ci-example pre').textContent()).toBe((await readFile(exampleCode, 'utf8')).replace(/\n$/, ''));
  await expect(example).toContainText('1200 × 212 px');
  await expect(example).toContainText('5 lines × 28 px + 72 px');
  await expect(example).toContainText('160 px');

  // Fixed-layout section: the drawn colours by hex, and the honest absence of highlighting/controls.
  const layout = page.locator('section[aria-labelledby="fixed-layout"]');
  await expect(layout).toContainText('#0b1220');
  await expect(layout).toContainText('#111c30');
  await expect(layout).toContainText('#f87171');
  await expect(layout).toContainText('#e2e8f0');
  await expect(layout).toContainText('No token colours');
  await expect(layout).toContainText('not coloured differently');

  // Limits live in a closed disclosure until opened.
  const details = page.locator('.ci-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('max(160, lines × 28 + 72)');
  await expect(details).toContainText('Canvas unavailable.');
  await expect(details).toContainText('PNG export failed.');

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

test('code-to-image fixture runs through the real controls: 1200 × 212 PNG, fixed chrome pixels, caps and empty-input fallback', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);

  // Worked example: the 5-line fixture downloads at 1200 × 212 px with the fixed chrome.
  await page.getByLabel('Input text').fill((await readFile(exampleCode, 'utf8')).replace(/\n$/, ''));
  const fixturePng = await renderCode(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Rendered 5 line(s) to a 1200×212 PNG.');
  await expect(sharp(fixturePng).metadata()).resolves.toMatchObject({ format: 'png', width: 1200, height: 212 });
  expect(await pixel(fixturePng, 100, 10)).toEqual([17, 28, 48, 255]); // header bar #111c30
  expect(await pixel(fixturePng, 24, 18)).toEqual([248, 113, 113, 255]); // dot 1 #f87171
  expect(await pixel(fixturePng, 44, 18)).toEqual([251, 191, 36, 255]); // dot 2 #fbbf24
  expect(await pixel(fixturePng, 64, 18)).toEqual([52, 211, 153, 255]); // dot 3 #34d399
  expect(await pixel(fixturePng, 100, 200)).toEqual([11, 18, 32, 255]); // canvas #0b1220 below the last row

  // No language, theme, font-size, padding, wrap or scale control exists in the registry or processor,
  // so those steps are not replayable live; the landing states their absence instead. The two defined
  // errors ('Canvas unavailable.', 'PNG export failed.') need a missing canvas context or blob, which
  // typing cannot produce, so they are documented in the closed technical details rather than replayed.

  // 61 lines are silently capped at 60: 1200 × 1752 px, and the result line counts only drawn lines.
  await page.getByLabel('Input text').fill(Array.from({ length: 61 }, (_, i) => `line ${i + 1}`).join('\n'));
  const capped = await renderCode(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Rendered 60 line(s) to a 1200×1752 PNG.');
  await expect(sharp(capped).metadata()).resolves.toMatchObject({ format: 'png', width: 1200, height: 1752 });

  // A 100-character line is sliced to 95 characters, not wrapped; dimensions alone cannot show the cut
  // (glyph widths vary by font), so assert the single-line height floor and meta instead of pixels.
  await page.getByLabel('Input text').fill('x'.repeat(100));
  const longLine = await renderCode(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Rendered 1 line(s) to a 1200×160 PNG.');
  await expect(sharp(longLine).metadata()).resolves.toMatchObject({ format: 'png', width: 1200, height: 160 });

  // Empty input is not refused: the fallback line renders at the 160 px height floor.
  await page.getByLabel('Input text').fill('');
  const empty = await renderCode(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Rendered 1 line(s) to a 1200×160 PNG.');
  await expect(sharp(empty).metadata()).resolves.toMatchObject({ format: 'png', width: 1200, height: 160 });
  expect(await pixel(empty, 100, 10)).toEqual([17, 28, 48, 255]);
});

test('code-to-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for code-to-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/code-to-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ci-section')).toHaveCount(0);
});
