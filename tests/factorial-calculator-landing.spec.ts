import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, factorial-calculator branch)
// is a truncating Number loop with a hard range guard: n = Math.trunc(
// num('value', 10)), an Error 'Enter an integer from 0 to 170.' when n < 0
// or n > 170, then res = 1 multiplied by i = 2..n in ascending order. There
// is NO BigInt anywhere in the branch, and no fmt() call: meta is the bare
// label `${n}!` and text is `${n}! = ${res}` with plain JS Number-to-string
// (no grouping; exponent form from 1e21 upward). The probe in
// .scratch/factorial-calculator-probe/probe.mjs replicated that loop exactly
// (same IEEE-754 double multiplications in the same order as the browser)
// and compared it against exact BigInt factorials: the displayed string
// equals the exact integer through 21!, the display switches to exponent
// form at 22! (whose stored float is still exact), and the stored float
// itself first differs from exact at 23!. The 170 cap throws before the
// float could overflow at 171, so Infinity is never displayed. Registry
// default is value 10, min 0, max 170, step 1, label 'n (0–170)'. Empty
// number fields arrive as null and Number(null) === 0; num() falls back to
// 10 only for non-finite parsed values, a processor-only shape. Expected
// outputs below are the cases.json expectations verified by that probe.
const ROUTE = '/utilities-tools/factorial-calculator/';
const ACTION = 'Compute n!';
const TITLE = 'Factorial Calculator (n!)';
const ERROR_TEXT = 'Enter an integer from 0 to 170.';
const casesFile = fileURLToPath(new URL('./fixtures/examples/factorial-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface FactorialInput {
  value: string;
}

interface FactorialCase {
  name: string;
  input: FactorialInput;
  expected: { meta: string; text: string } | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<FactorialCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: FactorialCase[] };
  return book.cases;
}

// Role locators only: the guide text repeats the same words. Open the stage
// first if the single n field is not already showing, then compute: this is
// a live text tool, so the submit runs the calculation with the value
// entered so far.
const valueField = (page: Page) => page.getByRole('spinbutton', { name: 'n (0–170)', exact: true });
const computeButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function computeFactorial(page: Page, input: FactorialInput) {
  if (!(await valueField(page).isVisible())) {
    await computeButton(page).click();
    await expect(valueField(page)).toBeVisible();
  }
  await valueField(page).fill(input.value);
  await computeButton(page).click();
}

// Raw textContent: the result line is ungrouped, so assert it verbatim.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectOutput(page: Page, expected: { meta: string; text: string }) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('factorial-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/factorial-calculator/');
});

test('factorial-calculator replay with the defaults: 10! is 3628800 with no grouping and no results table', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool: one click on the action runs it with the default 10.
  await computeButton(page).click();
  await expectOutput(page, { meta: '10!', text: '10! = 3628800' });
  // The branch returns meta + plain text only; no table rows are produced.
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
});

test('factorial-calculator replay: every live fixture case yields its exact meta line and result line', async ({ page }) => {
  test.setTimeout(180_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await computeFactorial(page, entry.input);
    await expectOutput(page, entry.expected!);
  }
});

test('factorial-calculator refuses out-of-range entries with the published message and no result', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  const byName = new Map(cases.map((entry) => [entry.name, entry]));

  // Processor-only shape verified by the probe: non-numeric values take the
  // 10 fallback. The numeric field does not accept that typed input, so
  // this case is asserted from the fixture, not replayed live.
  const nonNumeric = cases.find((entry) => !entry.live)!;
  expect(nonNumeric.error).toBeNull();
  expect(nonNumeric.expected).toEqual({ meta: '10!', text: '10! = 3628800' });

  for (const name of [
    '171 is refused with the range message instead of overflowing to Infinity',
    'negative -1 is refused with the range message',
    'fraction -1.5 truncates to -1 and is refused with the range message',
  ]) {
    const entry = byName.get(name)!;
    expect(entry.expected).toBeNull();
    expect(entry.error).toBe(ERROR_TEXT);
    await page.goto(ROUTE);
    await computeFactorial(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
    await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
  }
});

test('factorial-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for factorial-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/factorial-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fc-section')).toHaveCount(0);
});
