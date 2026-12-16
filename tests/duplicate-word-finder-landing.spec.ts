import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('duplicate-word-finder landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/duplicate-word-finder/');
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
