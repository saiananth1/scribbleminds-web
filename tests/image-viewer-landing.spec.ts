import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The studio behind the custom workspace
// (src/components/interactive/ImageViewerStudio.astro, mounted by
// src/tools/definitions/image-viewer/workspace.astro) keeps files as
// object URLs, shows one at a time, and rewrites the preview picture's
// style.transform as rotate(deg) scale(flipH * zoom, flipV * zoom).
// Zoom + multiplies by 1.25 clamped to 6, Zoom − divides by 1.25 clamped
// to 0.2, Rotate 90° adds 90 modulo 360, flips negate one scale axis,
// clicking the preview toggles zoom 2/1, and Prev/Next, thumbnails and
// the arrow keys reset the view on every image change. There is no
// download, canvas, dimensions readout or percentage element. Expected
// counters and transforms come from
// tests/fixtures/examples/image-viewer/cases.json, written by
// .scratch/image-viewer-probe/probe.mjs replicating that code statically.
test.use({ serviceWorkers: 'block' });

const ROUTE = '/image-tools/image-viewer/';
const TITLE = 'Image Viewer';
const casesFile = fileURLToPath(new URL('./fixtures/examples/image-viewer/cases.json', import.meta.url));
const redFixture = fileURLToPath(new URL('./fixtures/examples/image-viewer/red-wide.png', import.meta.url));
const blueFixture = fileURLToPath(new URL('./fixtures/examples/image-viewer/blue-tall.png', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|leaves the original file unchanged|original file unchanged|100% local/i;

interface WorkedRow {
  action: string;
  counter: string;
  transform: string;
}

interface ViewerCase {
  name: string;
  kind: string;
  live: boolean;
  counter?: string;
  counters?: string[];
  status?: string;
  transform?: string;
  transforms?: string[];
  thumbCurrent?: string[];
  rows?: WorkedRow[];
}

interface CasesBook {
  fixtures: { file: string; width: number; height: number }[];
  cases: ViewerCase[];
}

async function loadCases(): Promise<CasesBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CasesBook;
}

function byName(cases: ViewerCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Attribute locators from ImageViewerStudio.astro: input[data-files],
// [data-action], [data-counter], [data-status], [data-thumbs] and
// img[data-image] inside #studio-image-viewer. Role locators would
// collide with the guide repeating the same control names.
const studio = (page: Page) => page.locator('#studio-image-viewer');
const fileInput = (page: Page) => studio(page).locator('input[data-files]');
const statusBar = (page: Page) => studio(page).locator('[data-status]');
const counter = (page: Page) => studio(page).locator('[data-counter]');
const preview = (page: Page) => studio(page).locator('img[data-image]');
const thumbs = (page: Page) => studio(page).locator('[data-thumbs] > button');
const action = (page: Page, name: string) => studio(page).locator(`[data-action="${name}"]`);

async function thumbCurrent(page: Page): Promise<string[]> {
  return thumbs(page).evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-current') ?? ''));
}

// The browser serializes style.transform with its own spacing/number
// formatting, so compare the parsed rotate/scale parts against the
// probe-recorded transform strings instead of the raw spelling.
function parseTransform(text: string): { rotate: number; scaleX: number; scaleY: number } {
  const match = text.match(/rotate\((-?[\d.]+)deg\)\s*scale\((-?[\d.]+),\s*(-?[\d.]+)\)/);
  if (!match) throw new Error(`unexpected transform: ${JSON.stringify(text)}`);
  return { rotate: Number(match[1]), scaleX: Number(match[2]), scaleY: Number(match[3]) };
}

async function rawTransform(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('#studio-image-viewer img[data-image]');
    return el instanceof HTMLElement ? el.style.transform : '';
  });
}

async function expectTransform(page: Page, expected: string) {
  const expectedParts = parseTransform(expected);
  await expect.poll(async () => parseTransform(await rawTransform(page)), { timeout: 10_000 }).toEqual(expectedParts);
}

async function loadBoth(page: Page) {
  await page.goto(ROUTE);
  await fileInput(page).setInputFiles([redFixture, blueFixture]);
}

test('image-viewer landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const book = await loadCases();
  const cases = byName(book.cases);
  const worked = cases.get('worked example cumulative sequence')!.rows!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-viewer\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['choose-and-step', 'worked-example', 'how-the-preview-transforms', 'limits-and-preview']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  const steps = page.locator('section[aria-labelledby="choose-and-step"]');
  await expect(steps).toContainText('Choose images');
  await expect(steps).toContainText('← Previous');
  await expect(steps).toContainText('Next →');
  await expect(steps).toContainText('Zoom −');
  await expect(steps).toContainText('Zoom +');
  await expect(steps).toContainText('Rotate 90°');
  await expect(steps).toContainText('Flip horizontal');
  await expect(steps).toContainText('Flip vertical');
  await expect(steps).toContainText('aria-current');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked table carries the probe-verified counter/transform states.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example.locator('tbody tr')).toHaveCount(worked.length);
  for (const row of worked) {
    await expect(example).toContainText(row.counter);
    await expect(example).toContainText(row.transform);
  }

  const how = page.locator('section[aria-labelledby="how-the-preview-transforms"]');
  await expect(how).toContainText('scale(x, y)');
  await expect(how).toContainText('1.25');
  await expect(how).toContainText('0.2 and 6');
  await expect(how).toContainText('0, 90, 180, 270');

  const limits = page.locator('section[aria-labelledby="limits-and-preview"]');
  await expect(limits).toContainText('No save, download or export');
  await expect(limits).toContainText('No dimensions, size or format readout');
  await expect(limits).toContainText('No pan, wheel zoom, pinch zoom or percentage readout');
  await expect(limits).toContainText('No images found. Choose an image file to try again.');

  const details = limits.locator('details.iv-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);
});

test('image-viewer live replay: load, worked sequence, wrap, thumbnail, zoom clamps, rotate, flips, preview click and arrow keys', async ({ page }) => {
  test.setTimeout(120_000);
  const book = await loadCases();
  const cases = byName(book.cases);
  const loadCase = cases.get('load two images shows first at reset view')!;
  const worked = cases.get('worked example cumulative sequence')!.rows!;

  await loadBoth(page);
  await expect(counter(page)).toHaveText(loadCase.counter!);
  await expect(statusBar(page)).toHaveText(loadCase.status!);
  await expect(preview(page)).toBeVisible();
  await expectTransform(page, loadCase.transform!);
  await expect(thumbs(page)).toHaveCount(2);
  await expect(thumbs(page).first()).toHaveAttribute('aria-label', `View ${book.fixtures[0].file}`);
  await expect(thumbs(page).nth(1)).toHaveAttribute('aria-label', `View ${book.fixtures[1].file}`);
  expect(await thumbCurrent(page)).toEqual(loadCase.thumbCurrent);

  // Worked sequence: Zoom +, Zoom + again, Rotate 90°, Flip horizontal,
  // then Next resets the view and Previous returns to the first picture.
  await action(page, 'zoom-in').click();
  await expectTransform(page, worked[1].transform);
  await expect(counter(page)).toHaveText(worked[1].counter);
  await action(page, 'zoom-in').click();
  await expectTransform(page, worked[2].transform);
  await action(page, 'rotate').click();
  await expectTransform(page, worked[3].transform);
  await action(page, 'flip-h').click();
  await expectTransform(page, worked[4].transform);
  await action(page, 'next').click();
  const nextCase = cases.get('next shows second image and resets view')!;
  await expect(counter(page)).toHaveText(worked[5].counter);
  await expectTransform(page, worked[5].transform);
  expect(await thumbCurrent(page)).toEqual(nextCase.thumbCurrent);
  await action(page, 'prev').click();
  await expect(counter(page)).toHaveText(worked[6].counter);
  await expectTransform(page, worked[6].transform);

  // Prev/Next wrap around both ends instead of disabling.
  const wrap = cases.get('next from last wraps to first, previous from first wraps to last')!;
  await action(page, 'prev').click();
  await expect(counter(page)).toHaveText(wrap.counters![1]);
  await action(page, 'next').click();
  await expect(counter(page)).toHaveText(wrap.counters![0]);

  // A thumbnail click shows that picture with a reset view.
  await action(page, 'zoom-in').click();
  await action(page, 'rotate').click();
  await action(page, 'flip-v').click();
  await thumbs(page).nth(1).click();
  const thumbCase = cases.get('thumbnail click shows that image and resets view')!;
  await expect(counter(page)).toHaveText(thumbCase.counter!);
  await expectTransform(page, thumbCase.transform!);
  expect(await thumbCurrent(page)).toEqual(thumbCase.thumbCurrent);

  // Zoom − from the reset view divides the scale by 1.25.
  await action(page, 'zoom-out').click();
  await expectTransform(page, cases.get('zoom out from reset divides scale by 1.25')!.transform!);
  await action(page, 'next').click();
  await expectTransform(page, 'rotate(0deg) scale(1, 1)');

  // Zoom clamps: ninth Zoom + lands on 6, eighth Zoom − on 0.2.
  for (let i = 0; i < 9; i++) await action(page, 'zoom-in').click();
  await expectTransform(page, cases.get('zoom in clamps at 6 on the ninth click')!.transform!);
  await action(page, 'next').click();
  await action(page, 'prev').click();
  for (let i = 0; i < 8; i++) await action(page, 'zoom-out').click();
  await expectTransform(page, cases.get('zoom out clamps at 0.2 on the eighth click')!.transform!);
  await action(page, 'next').click();

  // Flips negate one axis; a second horizontal flip restores it.
  const flipH = cases.get('flip horizontal negates x scale and flips back on second click')!;
  await action(page, 'flip-h').click();
  await expectTransform(page, flipH.transforms![0]);
  await action(page, 'flip-h').click();
  await expectTransform(page, flipH.transforms![1]);
  await action(page, 'flip-v').click();
  await expectTransform(page, cases.get('flip vertical negates y scale')!.transform!);
  await action(page, 'next').click();

  // Rotate, flip and zoom compose in a single transform string.
  await action(page, 'rotate').click();
  await action(page, 'flip-h').click();
  await action(page, 'zoom-in').click();
  await expectTransform(page, cases.get('rotate flip and zoom combine in one transform')!.transform!);
  await action(page, 'next').click();

  // Rotate sequence wraps 0 → 90 → 180 → 270 → 0.
  const rotateSeq = cases.get('rotate adds 90 degrees and wraps 0 90 180 270 0')!.transforms!;
  await expectTransform(page, rotateSeq[0]);
  for (const expected of rotateSeq.slice(1)) {
    await action(page, 'rotate').click();
    await expectTransform(page, expected);
  }

  // Clicking the preview toggles zoom 2 and back to 1.
  const clickToggle = cases.get('clicking the preview toggles zoom 2 and back to 1')!.transforms!;
  await preview(page).click();
  await expectTransform(page, clickToggle[0]);
  await preview(page).click();
  await expectTransform(page, clickToggle[1]);

  // Arrow keys step and wrap like Prev/Next (focus inside the studio).
  const arrows = cases.get('arrow keys step through images and wrap like prev and next')!;
  await action(page, 'prev').click();
  await expect(counter(page)).toHaveText(book.fixtures[0].file + ' — 1 / 2');
  await action(page, 'next').focus();
  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText(arrows.counters![0]);
  await expectTransform(page, 'rotate(0deg) scale(1, 1)');
  await page.keyboard.press('ArrowLeft');
  await expect(counter(page)).toHaveText(arrows.counters![1]);
});

test('image-viewer refuses a non-image selection, then loads a single image', async ({ page }) => {
  const cases = byName((await loadCases()).cases);
  await page.goto(ROUTE);
  await fileInput(page).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await expect(statusBar(page)).toHaveText(cases.get('non-image selection shows no-images status')!.status!);
  await expect(counter(page)).toHaveText('');
  await expect(action(page, 'next')).toBeHidden();

  const single = cases.get('single image load status')!;
  await fileInput(page).setInputFiles(redFixture);
  await expect(statusBar(page)).toHaveText(single.status!);
  await expect(counter(page)).toHaveText(single.counter!);
  await expectTransform(page, single.transform!);
  await expect(thumbs(page)).toHaveCount(1);
});

test('image-viewer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-viewer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-viewer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.iv-section')).toHaveCount(0);
});
