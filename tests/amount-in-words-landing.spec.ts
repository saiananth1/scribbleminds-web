import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Exact outputs are the strings the amount-in-words branch returns
// (src/tools/suite/calc-extras.ts, slug branch at lines 350-357 with the
// intToWords helper at lines 14-39): meta is the lower-case line, text is
// the same line with only its first letter capitalised. The cases in
// tests/fixtures/examples/amount-in-words/cases.json were verified by
// replicating that code in .scratch/amount-in-words-probe/probe.mjs.
const ROUTE = '/utilities-tools/amount-in-words/';
const ACTION = 'Amount in Words (Cheque Writer)';

interface AmountCase {
  name: string;
  amount: string;
  currency: string;
  meta: string;
  text: string;
}

async function loadCases(): Promise<AmountCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/amount-in-words/cases.json', import.meta.url)), 'utf8'),
  ) as AmountCase[];
}

async function convert(page: Page, amount: string, currency?: string) {
  await page.getByLabel('Amount', { exact: true }).fill(amount);
  if (currency !== undefined) {
    const currencyInput = page.getByLabel('Currency', { exact: true });
    // On the landing stage only the primary Amount field shows; the button
    // opens the workspace where Currency sits under Amount.
    if (!(await currencyInput.isVisible())) {
      await page.getByRole('button', { name: ACTION, exact: true }).click();
    }
    await currencyInput.fill(currency);
  }
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function expectAmount(page: Page, expected: AmountCase) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  await expect(page.locator('[data-wb-output] pre')).toHaveText(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('amount-in-words landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/amount-in-words\/$/);
  await expect(page.getByRole('heading', { name: ACTION, level: 1 })).toBeVisible();

  for (const id of ['write-amount', 'worked-examples', 'how-words-are-built', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download or trust phrase.
  const steps = page.locator('.aw-steps');
  await expect(steps).toContainText('Amount');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText('Currency');
  await expect(steps).toContainText('dollars');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples table carries probe-verified outputs.
  const examples = page.locator('.aw-table');
  await expect(examples).toContainText('Zero dollars only');
  await expect(examples).toContainText('One hundred one dollars only');
  await expect(examples).toContainText('One thousand one hundred dollars only');
  await expect(examples).toContainText('One thousand two hundred thirty-four dollars and fifty-six cents only');
  await expect(examples).toContainText('Three thousand two hundred fifty pounds and seventy-five cents only');
  await expect(examples).toContainText('One million two hundred thirty-four thousand five hundred sixty-seven dollars and eighty-nine cents only');
  await expect(examples).toContainText('Minus one thousand two hundred thirty-four dollars and fifty-six cents only');
  await expect(page.locator('section[aria-labelledby="worked-examples"]')).toContainText('One dollars and one cents only');

  // Visible limits name the blank-field, scale and carry behaviour.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Zero dollars only');
  await expect(limits).toContainText('Trillion is the last named scale');
  await expect(limits).toContainText('Zero dollars and one hundred cents only');
  await expect(limits).toContainText('does not switch to pence or paise');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.aw-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('Math.round');
  await expect(details).toContainText('1.005');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: ACTION, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('amount-in-words replay through the real controls: fixture cases produce the exact meta and output lines', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  for (const expected of await loadCases()) {
    await convert(page, expected.amount, expected.currency);
    await expectAmount(page, expected);
  }
  // The processor returns text only: no download action is offered.
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
});

test('amount-in-words defines no empty-amount refusal: a blank amount reads as zero', async ({ page }) => {
  await page.goto(ROUTE);
  await convert(page, '');
  await expect(page.locator('[data-wb-meta]')).toHaveText('zero dollars only');
  await expect(page.locator('[data-wb-output] pre')).toHaveText('Zero dollars only');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('amount-in-words landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for amount-in-words stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/amount-in-words/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.aw-section')).toHaveCount(0);
});
