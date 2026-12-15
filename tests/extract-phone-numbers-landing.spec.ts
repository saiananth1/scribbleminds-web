import { expectPublicGuide } from './public-guide';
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

test('extract-phone-numbers landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/extract-phone-numbers\/$/);
  await expect(page.getByRole('heading', { name: 'Extract Phone Numbers', level: 1 })).toBeVisible();

  for (const id of ['collect-phone-numbers', 'worked-examples', 'how-a-phone-match-is-formed', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and summary wording; there is no example download.
  const steps = page.locator('.epn-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Extract Phone Numbers');
  await expect(steps).toContainText('Found 3 phone-number-like match(es).');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The worked table carries the probe-verified results exactly, including the
  // exact-duplicate row, the extension/date row and the two-threshold row.
  const guideRows = await page.locator('.epn-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(guideRows).toEqual([
    ['Call (555) 019-0123, 555.019.0124 or +1 555 019 0125 today.', 'Found 3 phone-number-like match(es).', '(555) 019-0123 · 555.019.0124 · +1 555 019 0125'],
    ['555-019-0123, 555-019-0123; 555 019 0123; (555) 019-0123; +1 555 019 0123', 'Found 4 phone-number-like match(es).', '555-019-0123 · 555 019 0123 · (555) 019-0123 · +1 555 019 0123'],
    ['Call 555-019-0123 x89 on 2026-12-15, ref 12.345.678.', 'Found 3 phone-number-like match(es).', '555-019-0123 · 2026-12-15 · 12.345.678'],
    ['5550199, 555-0199, 555-019, 1------2, 55501999', 'Found 2 phone-number-like match(es).', '555-0199 · 55501999'],
  ]);
  await expect(page.locator('section[aria-labelledby="how-a-phone-match-is-formed"]')).toContainText('no word-boundary check');
  await expect(page.locator('section[aria-labelledby="how-a-phone-match-is-formed"]')).toContainText('At least six more allowed characters');
  await expect(page.locator('section[aria-labelledby="how-a-phone-match-is-formed"]')).toContainText('Exact duplicates only are dropped');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Numbers separated only by a space merge into one match');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Extensions are left behind');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Dates and other digit sequences can appear');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.epn-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('input.match(/\\+?\\(?\\d[\\d\\s().-]{6,}\\d/g)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('length >= 7');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Extract Phone Numbers', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
