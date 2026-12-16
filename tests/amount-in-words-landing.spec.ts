import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('amount-in-words landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/amount-in-words/');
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
