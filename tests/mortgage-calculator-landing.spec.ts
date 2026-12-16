import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, shared loan/mortgage
// branch at lines 318-335) reads principal floored at 1, an annual rate
// floored at 0 (converted with /100 then /12) and years floored at 1,
// with n = years * 12 and NO rounding of n. The monthly payment is
// P * r * (1 + r)^n / ((1 + r)^n - 1), replaced by the plain split P / n
// when r is exactly 0. Total Repayment is the unrounded payment times n
// and Total Interest is that total minus P; the meta line is
// "Monthly payment: ..." and the rows are Metric/Value, Monthly Payment,
// Total Repayment, Total Interest — the same row labels as the
// loan-calculator branch, with no mortgage-specific rows (no taxes,
// insurance, HOA or PMI amounts). All amounts are formatted en-US to two
// decimals with no currency prefix. There is no refusal path: empty
// strings read as 0 (then floored/clamped), and the num() fallbacks for
// this slug (300000 / 5 / 30) only apply when a value is missing or
// non-numeric — the rate fallback 5 differs from the registry initial
// 4.5. Every expected meta and row below comes from
// tests/fixtures/examples/mortgage-calculator/cases.json, written by
// replicating that branch verbatim in
// .scratch/mortgage-calculator-probe/probe.mjs and cross-checked there
// with an independent month-by-month amortization loop.
const ROUTE = '/utilities-tools/mortgage-calculator/';
const TITLE = 'Mortgage Payment Calculator';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/mortgage-calculator/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface MortgageExpected {
  meta: string;
  rows: string[][];
}

interface MortgageCase {
  name: string;
  input: { principal?: string; rate?: string; years?: string };
  expected: MortgageExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<MortgageCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: MortgageCase[] };
  return book.cases;
}

function byName(cases: MortgageCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// On the landing stage only the primary Mortgage principal field shows;
// Annual interest rate (%) and Loan term (years) are secondary, so open
// the workspace with one run first when they are hidden, then fill all
// three spinbuttons by their exact labels and run via [data-wb-run] (the
// action name "Calculate Mortgage" is also quoted in the guide steps, so
// the attribute selector avoids ambiguity).
async function calculate(
  page: Page,
  input: { principal: string; rate: string; years: string },
) {
  await page.getByRole('spinbutton', { name: 'Mortgage principal', exact: true }).fill(input.principal);
  if (!(await page.getByRole('spinbutton', { name: 'Annual interest rate (%)', exact: true }).isVisible())) {
    await page.locator('[data-wb-run]').click();
  }
  await page.getByRole('spinbutton', { name: 'Mortgage principal', exact: true }).fill(input.principal);
  await page.getByRole('spinbutton', { name: 'Annual interest rate (%)', exact: true }).fill(input.rate);
  await page.getByRole('spinbutton', { name: 'Loan term (years)', exact: true }).fill(input.years);
  await page.locator('[data-wb-run]').click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactMortgage(page: Page, entry: MortgageCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('mortgage-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/mortgage-calculator/');
});

test('mortgage-calculator replay: defaults unchanged give exactly 1,520.06 over 30 years', async ({ page }) => {
  const entry = byName(await loadCases()).get('defaults unchanged: 300000 at 4.5% for 30 years')!;
  await page.goto(ROUTE);
  await calculate(page, { principal: '300000', rate: '4.5', years: '30' });
  await expectExactMortgage(page, entry);
});

test('mortgage-calculator replay: the zero-rate branch splits 12,000 over 12 months at exactly 1,000.00', async ({ page }) => {
  const entry = byName(await loadCases()).get('zero rate branch: 12000 at 0% for 1 year')!;
  await page.goto(ROUTE);
  await calculate(page, { principal: '12000', rate: '0', years: '1' });
  await expectExactMortgage(page, entry);
});

test('mortgage-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, {
      principal: entry.input.principal ?? '',
      rate: entry.input.rate ?? '',
      years: entry.input.years ?? '',
    });
    await expectExactMortgage(page, entry);
  }
});

test('mortgage-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for mortgage-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/mortgage-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mc-section')).toHaveCount(0);
});
