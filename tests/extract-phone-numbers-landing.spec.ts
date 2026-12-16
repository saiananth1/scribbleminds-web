import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-extras.ts, extract-phone-numbers branch) is:
//   const matches = [...new Set(input.match(/\+?\(?\d[\d\s().-]{6,}\d/g) ?? [])]
//     .map((s) => s.trim())
//     .filter((s) => (s.match(/\d/g) ?? []).length >= 7);
//   meta: `Found ${matches.length} phone-number-like match(es).`
//   text: matches.join('\n') || '(No phone numbers found)'
// Every expected value below comes from tests/fixtures/examples/extract-phone-numbers/cases.json,
// verified by replicating that logic verbatim in .scratch/extract-phone-numbers-probe/probe.mjs
// (all 18 cases match). The middle character class is greedy and includes whitespace, so numbers
// separated only by a space or a newline merge into one match; letters end a match, so short
// extensions are excluded while 8+ extension digits can match on their own. Duplicates are
// dropped on the exact raw string before trimming, with no normalisation of +, brackets or
// separators. All phone-style numbers in the fixtures use the fictional 555 range.
const ROUTE = '/text-tools/extract-phone-numbers/';

interface PhoneCase {
  name: string;
  input: string;
  meta: string;
  text: string;
}

async function loadCases(): Promise<PhoneCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/extract-phone-numbers/cases.json', import.meta.url)), 'utf8'),
  ) as PhoneCase[];
}

async function runExtractPhoneNumbers(page: Page, input: string) {
  await page.getByLabel('Input text').fill(input);
  await page.getByRole('button', { name: 'Extract Phone Numbers', exact: true }).click();
}

// Raw textContent, not toContainText: matches are joined by line breaks, and a
// space-or-newline-merged match keeps its line break inside the match.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectPhones(page: Page, expected: PhoneCase) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  // Poll the text too: consecutive cases can share a meta shape while output lags a render.
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('extract-phone-numbers landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/extract-phone-numbers/');
});

test('extract-phone-numbers worked examples replay through the real controls with exact meta and text', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  for (const expected of await loadCases()) {
    await runExtractPhoneNumbers(page, expected.input);
    await expectPhones(page, expected);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('extract-phone-numbers defines no refusal for empty text: it returns the no-numbers placeholder', async ({ page }) => {
  await page.goto(ROUTE);

  // Empty text matches nothing: meta is 0 and the placeholder text is returned.
  await runExtractPhoneNumbers(page, '');
  await expectPhones(page, { name: 'empty', input: '', meta: 'Found 0 phone-number-like match(es).', text: '(No phone numbers found)' });

  // Short digit runs and plain words give the same zero result.
  await runExtractPhoneNumbers(page, 'No numbers here — just 42 and 555-019.');
  await expectPhones(page, {
    name: 'no-match',
    input: 'No numbers here — just 42 and 555-019.',
    meta: 'Found 0 phone-number-like match(es).',
    text: '(No phone numbers found)',
  });

  await runExtractPhoneNumbers(page, 'plain text with no digits at all');
  await expectPhones(page, {
    name: 'plain',
    input: 'plain text with no digits at all',
    meta: 'Found 0 phone-number-like match(es).',
    text: '(No phone numbers found)',
  });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('extract-phone-numbers landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for extract-phone-numbers stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/extract-phone-numbers/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.epn-section')).toHaveCount(0);
});
