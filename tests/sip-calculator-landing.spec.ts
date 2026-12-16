import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, sip-calculator branch at
// lines 643-655) reads monthly floored at 0 (fallback 500), rate floored
// at 0 (fallback 12) and years floored at 1 (fallback 10), with monthly
// rate r = rate / 100 / 12 and n = years * 12 with NO rounding. The
// future value is the annuity-due formula monthly * ((1 + r)^n - 1) / r
// * (1 + r) -- deposits at the START of each month -- replaced by
// monthly * n when r is exactly 0. Invested is monthly * n and Estimated
// Returns is FV minus Invested; the meta line is "Future Value: ..." and
// the rows are Metric/Amount, Invested, Estimated Returns, Total Value,
// all formatted en-US to two decimals with a USD prefix. There is no
// refusal path: empty strings read as 0 (then floored), and the num()
// fallbacks 500 / 12 / 10 only apply when a value is missing or
// non-numeric. Every expected meta and row below comes from
// tests/fixtures/examples/sip-calculator/cases.json, written by
// replicating that branch verbatim in
// .scratch/sip-calculator-probe/probe.mjs and cross-checked there with an
// independent month-by-month accumulation loop (deposit at the start of
// each month, gaps far below one cent).
const ROUTE = '/utilities-tools/sip-calculator/';
const TITLE = 'Monthly SIP Investment Calculator';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/sip-calculator/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface SipExpected {
  meta: string;
  rows: string[][];
}

interface SipCase {
  name: string;
  input: { monthly?: string; rate?: string; years?: string };
  expected: SipExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<SipCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: SipCase[] };
  return book.cases;
}

function byName(cases: SipCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// On the landing stage only the primary Monthly contribution ($) field
// shows; Expected return (%) and Duration (years) are secondary, so open
// the workspace with one run first when they are hidden, then fill all
// three spinbuttons by their exact labels and run via [data-wb-run] (the
// action name "Calculate SIP" is also quoted in the guide steps, so the
// attribute selector avoids ambiguity).
async function calculate(
  page: Page,
  input: { monthly: string; rate: string; years: string },
) {
  await page.getByRole('spinbutton', { name: 'Monthly contribution ($)', exact: true }).fill(input.monthly);
  if (!(await page.getByRole('spinbutton', { name: 'Expected return (%)', exact: true }).isVisible())) {
    await page.locator('[data-wb-run]').click();
  }
  await page.getByRole('spinbutton', { name: 'Monthly contribution ($)', exact: true }).fill(input.monthly);
  await page.getByRole('spinbutton', { name: 'Expected return (%)', exact: true }).fill(input.rate);
  await page.getByRole('spinbutton', { name: 'Duration (years)', exact: true }).fill(input.years);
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

async function expectExactSip(page: Page, entry: SipCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('sip-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/sip-calculator/');
});

test('sip-calculator replay: the zero-rate branch returns exactly the deposits, 60,000.00 with 0.00 growth', async ({ page }) => {
  const entry = byName(await loadCases()).get('zero rate branch: 500 at 0% for 10 years')!;
  await page.goto(ROUTE);
  await calculate(page, { monthly: '500', rate: '0', years: '10' });
  await expectExactSip(page, entry);
});

test('sip-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, {
      monthly: entry.input.monthly ?? '',
      rate: entry.input.rate ?? '',
      years: entry.input.years ?? '',
    });
    await expectExactSip(page, entry);
  }
});

test('sip-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for sip-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/sip-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sc-section')).toHaveCount(0);
});
