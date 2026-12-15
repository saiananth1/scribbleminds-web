import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/text-suite.ts, character-counter branch) is:
//   const noSpaces = input.replace(/\s/g, '').length;
//   meta: `${input.length} characters (${noSpaces} without spaces)`
//   rows: Characters (total) = input.length (.length = UTF-16 code units)
//         Characters (no whitespace) = noSpaces
//         Bytes (UTF-8) = new TextEncoder().encode(input).byteLength
// Every expected value below was verified by replicating that logic verbatim
// in .scratch/character-counter-probe/probe.mjs, including the astral-emoji,
// combining-mark, tab/newline, punctuation-run, whitespace-only and empty
// cases. The tool defines no word/sentence/paragraph split and no
// reading-time divisor. UTF-16 surrogates matter: 😀 counts 2 in
// Characters (total) and 4 bytes, and decomposed e + combining acute counts
// one more total unit and one more byte than precomposed é.
const ROUTE = '/text-tools/character-counter/';

async function runCountCharacters(page: Page, input: string) {
  await page.getByLabel('Text to measure').fill(input);
  await page.getByRole('button', { name: 'Count Characters', exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectCount(page: Page, meta: string, total: string, noWhitespace: string, bytes: string) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta);
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Count'],
    ['Characters (total)', total],
    ['Characters (no whitespace)', noWhitespace],
    ['Bytes (UTF-8)', bytes],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('character-counter landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/character-counter\/$/);
  await expect(page.getByRole('heading', { name: 'Detailed Character Counter', level: 1 })).toBeVisible();

  for (const id of ['count-characters', 'worked-examples', 'how-characters-are-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and row labels; there is no example download.
  const steps = page.locator('.cc-steps');
  await expect(steps).toContainText('Text to measure');
  await expect(steps).toContainText('Count Characters');
  await expect(steps).toContainText('Characters (total)');
  await expect(steps).toContainText('Characters (no whitespace)');
  await expect(steps).toContainText('Bytes (UTF-8)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The worked table carries the probe-verified counts exactly, including the
  // tab/line-break example and the precomposed vs decomposed pair.
  const guideRows = await page.locator('.cc-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(guideRows).toEqual([
    ['Hello world!', '12', '11', '12'],
    ['a\tb\nc  d', '8', '4', '8'],
    ['café 😀!', '8', '7', '11'],
    ['cafe\u0301 😀!', '9', '8', '12'],
  ]);
  await expect(page.locator('section[aria-labelledby="worked-examples"]')).toContainText('Wait... really?!');
  await expect(page.locator('section[aria-labelledby="how-characters-are-counted"]')).toContainText('UTF-16');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('👍🏽');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.cc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('input.replace(/\\s/g');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('TextEncoder().encode(input).byteLength');
  // The surrogate-pair wording lives in the visible sections, not the technical details.
  await expect(page.locator('section[aria-labelledby="how-characters-are-counted"]')).toContainText('surrogate pair');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Detailed Character Counter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('character-counter worked examples replay through the real controls with exact meta and rows', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  await runCountCharacters(page, 'Hello world!');
  await expectCount(page, '12 characters (11 without spaces)', '12', '11', '12');

  // Tab, line break and double space all count in total and are all removed
  // from the no-whitespace row: 8 total, 4 without whitespace, 8 bytes.
  await runCountCharacters(page, 'a\tb\nc  d');
  await expectCount(page, '8 characters (4 without spaces)', '8', '4', '8');

  // Precomposed é (U+00E9) is 1 code unit / 2 bytes; 😀 is a surrogate pair,
  // so 2 code units / 4 bytes: 8 total and 11 bytes for the whole string.
  await runCountCharacters(page, 'café 😀!');
  await expectCount(page, '8 characters (7 without spaces)', '8', '7', '11');

  // Decomposed e + combining acute (U+0301) adds one code unit and one byte
  // over the precomposed form, even though it renders the same.
  await runCountCharacters(page, 'cafe\u0301 😀!');
  await expectCount(page, '9 characters (8 without spaces)', '9', '8', '12');

  // Punctuation runs are counted character by character, with no special case.
  await runCountCharacters(page, 'Wait... really?!');
  await expectCount(page, '16 characters (15 without spaces)', '16', '15', '16');

  expect(uploads).toEqual([]);
});

test('character-counter defines no refusal for empty text: it returns zero counts', async ({ page }) => {
  await page.goto(ROUTE);
  await runCountCharacters(page, '');
  await expectCount(page, '0 characters (0 without spaces)', '0', '0', '0');

  // Whitespace-only text still counts in total and bytes, and is 0 without
  // whitespace: two spaces, a line break, a tab and a space.
  await runCountCharacters(page, '  \n\t ');
  await expectCount(page, '5 characters (0 without spaces)', '5', '0', '5');
});

test('character-counter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for character-counter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/character-counter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cc-section')).toHaveCount(0);
});
