import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-suite.ts, duplicate-word-finder branch) is:
//   for (const w of input.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
//     counts.set(w, (counts.get(w) ?? 0) + 1);
//   const dupes = [...counts.entries()].filter(([, c]) => c > 1)
//     .sort((a, b) => b[1] - a[1]).slice(0, 50);
//   meta: `${dupes.length} repeated word(s)`
//   rows: [['Word', 'Occurrences'], ...dupes.map(([w, c]) => [w, String(c)])]
// Every expected value below comes from tests/fixtures/examples/duplicate-word-finder/cases.json,
// verified by replicating that logic verbatim in .scratch/duplicate-word-finder-probe/probe.mjs.
// Ordering is count descending only; equal counts keep first-appearance order because the
// sort is stable and the comparator has no alphabetical tie-break. Apostrophes, hyphens,
// underscores and decimal points split tokens; combining marks (not \p{L}/\p{N}) end a run.
const ROUTE = '/text-tools/duplicate-word-finder/';

interface DuplicateCase {
  name: string;
  input: string;
  meta: string;
  rows: string[][];
}

async function loadCases(): Promise<DuplicateCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/duplicate-word-finder/cases.json', import.meta.url)), 'utf8'),
  ) as DuplicateCase[];
}

async function runFindRepeats(page: Page, input: string) {
  await page.getByLabel('Draft text').fill(input);
  await page.getByRole('button', { name: 'Find Repeats', exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectRepeats(page: Page, expected: DuplicateCase) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  // Poll rows too: consecutive cases can share a meta shape while rows lag a render.
  await expect.poll(async () => outputRows(page)).toEqual(expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('duplicate-word-finder landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/duplicate-word-finder\/$/);
  await expect(page.getByRole('heading', { name: 'Duplicate Word Frequency Analyzer', level: 1 })).toBeVisible();

  for (const id of ['find-repeated-words', 'worked-examples', 'how-words-are-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and row labels; there is no example download.
  const steps = page.locator('.dw-steps');
  await expect(steps).toContainText('Draft text');
  await expect(steps).toContainText('Find Repeats');
  await expect(steps).toContainText('Word');
  await expect(steps).toContainText('Occurrences');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The worked table carries the probe-verified counts exactly, including the
  // first-appearance tie order and the apostrophe split.
  const guideRows = await page.locator('.dw-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(guideRows).toEqual([
    ['The cat sat. The dog sat, and the cat ran.', '3 repeated word(s)', 'the 3 · cat 2 · sat 2'],
    ['zebra apple mango zebra apple mango kiwi kiwi', '4 repeated word(s)', 'zebra 2 · apple 2 · mango 2 · kiwi 2'],
    ["Don't use well-known tricks — don't!", '2 repeated word(s)', 'don 2 · t 2'],
    ['Café CAFÉ café — résumé RÉSUMÉ', '2 repeated word(s)', 'café 3 · résumé 2'],
  ]);
  await expect(page.locator('section[aria-labelledby="how-words-are-counted"]')).toContainText('no alphabetical tie-break');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('3.14 is counted as the two number runs 3 and 14');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.dw-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('[\\p{L}\\p{N}]+/gu');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('slice(0, 50)');
  // The tie wording lives in the visible sections, not the technical details.
  await expect(page.locator('section[aria-labelledby="how-words-are-counted"]')).toContainText('first appearance');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Duplicate Word Frequency Analyzer', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('duplicate-word-finder worked examples replay through the real controls with exact meta and rows', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  for (const expected of await loadCases()) {
    await runFindRepeats(page, expected.input);
    await expectRepeats(page, expected);
  }

  expect(uploads).toEqual([]);
});

test('duplicate-word-finder defines no refusal for empty text: it returns zero repeated words', async ({ page }) => {
  await page.goto(ROUTE);

  // Empty text extracts no runs: meta is 0 and only the header row is returned.
  await runFindRepeats(page, '');
  await expect(page.locator('[data-wb-meta]')).toHaveText('0 repeated word(s)');
  expect(await outputRows(page)).toEqual([['Word', 'Occurrences']]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Repeat-free text and punctuation/emoji-only text give the same zero result.
  await runFindRepeats(page, 'alpha beta gamma delta');
  await expect(page.locator('[data-wb-meta]')).toHaveText('0 repeated word(s)');
  expect(await outputRows(page)).toEqual([['Word', 'Occurrences']]);

  await runFindRepeats(page, '!!! 😀 ??? —');
  await expect(page.locator('[data-wb-meta]')).toHaveText('0 repeated word(s)');
  expect(await outputRows(page)).toEqual([['Word', 'Occurrences']]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('duplicate-word-finder landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for duplicate-word-finder stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/duplicate-word-finder/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dw-section')).toHaveCount(0);
});
