import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('character-counter landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/character-counter/');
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
