import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, loan-calculator branch at
// lines 318-335) reads principal floored at 1, an annual rate floored at 0
// (converted with /100 then /12) and years floored at 1, with n = years * 12
// and NO rounding of n. The monthly payment is P * r * (1 + r)^n /
// ((1 + r)^n - 1), replaced by the plain split P / n when r is exactly 0.
// Total Repayment is the unrounded payment times n and Total Interest is
// that total minus P; the meta line is "Monthly payment: ..." and the rows
// are Metric/Value, Monthly Payment, Total Repayment, Total Interest, all
// formatted en-US to two decimals with no currency prefix. There is no
// refusal path: empty strings read as 0 (then floored/clamped), and the
// num() fallbacks (50000 / 5 / 10) only apply when a value is missing or
// non-numeric — the rate fallback 5 differs from the registry initial 6.
// Every expected meta and row below comes from
// tests/fixtures/examples/loan-calculator/cases.json, written by
// replicating that branch verbatim in
// .scratch/loan-calculator-probe/probe.mjs and cross-checked there with an
// independent month-by-month amortization loop.
const ROUTE = '/utilities-tools/loan-calculator/';
const TITLE = 'Loan & EMI Calculator';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/loan-calculator/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface LoanExpected {
  meta: string;
  rows: string[][];
}

interface LoanCase {
  name: string;
  input: { principal?: string; rate?: string; years?: string };
  expected: LoanExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<LoanCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: LoanCase[] };
  return book.cases;
}

function byName(cases: LoanCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// On the landing stage only the primary Loan amount field shows; Annual
// interest rate (%) and Term (years) are secondary, so open the workspace
// with one run first when they are hidden, then fill all three spinbuttons
// by their exact labels and run via [data-wb-run] (the action name
// "Calculate Loan" is also quoted in the guide steps, so the attribute
// selector avoids ambiguity).
async function calculate(
  page: Page,
  input: { principal: string; rate: string; years: string },
) {
  await page.getByRole('spinbutton', { name: 'Loan amount', exact: true }).fill(input.principal);
  if (!(await page.getByRole('spinbutton', { name: 'Annual interest rate (%)', exact: true }).isVisible())) {
    await page.locator('[data-wb-run]').click();
  }
  await page.getByRole('spinbutton', { name: 'Loan amount', exact: true }).fill(input.principal);
  await page.getByRole('spinbutton', { name: 'Annual interest rate (%)', exact: true }).fill(input.rate);
  await page.getByRole('spinbutton', { name: 'Term (years)', exact: true }).fill(input.years);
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

async function expectExactLoan(page: Page, entry: LoanCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('loan-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/loan-calculator/');
});

test('loan-calculator replay: the zero-rate branch splits 12,000 over 12 months at exactly 1,000.00', async ({ page }) => {
  const entry = byName(await loadCases()).get('zero rate branch: 12000 at 0% for 1 year')!;
  await page.goto(ROUTE);
  await calculate(page, { principal: '12000', rate: '0', years: '1' });
  await expectExactLoan(page, entry);
});

test('loan-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, {
      principal: entry.input.principal ?? '',
      rate: entry.input.rate ?? '',
      years: entry.input.years ?? '',
    });
    await expectExactLoan(page, entry);
  }
});

test('loan-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for loan-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/loan-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.lc-section')).toHaveCount(0);
});
