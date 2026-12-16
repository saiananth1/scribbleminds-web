import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, logarithm-calculator
// branch, lines 741-749) reads x = num('value', 1000) and
// base = num('base', 10), then refuses x <= 0, base <= 0 and base === 1
// with 'Enter x > 0 and base > 0 (base != 1).' before any Math.log runs —
// so 0, negative and empty values and base 1 produce that error, never
// -Infinity/NaN rows. Valid runs return meta
// `log_${base}(${x}) = ${fmt(Math.log(x) / Math.log(base), 6)}` and rows
// [Function, Result], the custom log_base(x), then the literal labels
// ln(x), log10(x), log2(x); fmt is Intl en-US with maximumFractionDigits
// 6, so values group thousands and drop trailing zeros (3, not
// 3.000000). num() falls back to 1000 / 10 only for non-finite parsed
// values; empty fields arrive as null and read as 0, hitting the guard.
// Registry defaults are value 1000 / base 10
// (src/tools/suite/registry.ts lines 3535-3549). Expected outputs below
// are the cases.json expectations, verified by replicating that branch
// exactly in .scratch/logarithm-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/logarithm-calculator/';
const TITLE = 'Logarithm (ln, log10, log2, custom base)';
const ERROR = 'Enter x > 0 and base > 0 (base != 1).';
const casesFile = fileURLToPath(new URL('./fixtures/examples/logarithm-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface LogInput {
  value: string;
  base: string;
}

interface LogCase {
  name: string;
  input: LogInput;
  expected: { meta: string | null; rows: string[][] | null };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<LogCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: LogCase[] };
  return book.cases;
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only Value (x) (the first number field) shows; Log base is
// secondary and hidden until the first run opens the workspace, so open
// the stage first and wait for the spinbutton signal before touching it.
// This is a live text tool: the landing-stage run opens the workspace and
// calculates with the values entered so far.
const valueField = (page: Page) => page.getByRole('spinbutton', { name: 'Value (x)', exact: true });
const baseField = (page: Page) => page.getByRole('spinbutton', { name: 'Log base', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function computeLog(page: Page, input: LogInput) {
  await expect(valueField(page)).toBeVisible();
  await valueField(page).fill(input.value);
  if (!(await baseField(page).isVisible())) {
    await runButton(page).click();
    await expect(baseField(page)).toBeVisible();
  }
  await valueField(page).fill(input.value);
  await baseField(page).fill(input.base);
  await runButton(page).click();
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectOutput(page: Page, expected: { meta: string; rows: string[][] }) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  await expect
    .poll(async () => JSON.stringify(await outputRows(page)), { timeout: 20_000 })
    .toBe(JSON.stringify(expected.rows));
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

async function expectRefusal(page: Page) {
  await expect(page.locator('[data-wb-error]')).toHaveText(ERROR);
}

test('logarithm-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/logarithm-calculator/');
});

test('logarithm-calculator replay with the defaults: 1000 at base 10 is 3 with ln, log10 and log2 rows', async ({ page }) => {
  await page.goto(ROUTE);
  // Staging check: on the landing stage Value (x) shows and Log base does
  // not; one run click opens the workspace and calculates the defaults.
  await expect(valueField(page)).toBeVisible();
  await expect(baseField(page)).toBeHidden();
  await runButton(page).click();
  await expect(baseField(page)).toBeVisible();
  await expectOutput(page, {
    meta: 'log_10(1000) = 3',
    rows: [
      ['Function', 'Result'],
      ['log_10(1000)', '3'],
      ['ln(x)', '6.907755'],
      ['log10(x)', '3'],
      ['log2(x)', '9.965784'],
    ],
  });
});

test('logarithm-calculator replay: every live fixture case yields its exact meta line and rows', async ({ page }) => {
  test.setTimeout(180_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.error === null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await computeLog(page, entry.input);
    await expectOutput(page, entry.expected as { meta: string; rows: string[][] });
  }
});

test('logarithm-calculator refuses base 1, non-positive and empty entries with the guard message', async ({ page }) => {
  test.setTimeout(180_000);
  const cases = await loadCases();
  const byName = new Map(cases.map((entry) => [entry.name, entry]));

  // Processor-only shape verified by the probe: non-numeric values take
  // the 1000 / 10 fallback. The numeric fields do not accept that typed
  // input, so this case is asserted from the fixture, not replayed live.
  const nonNumeric = cases.find((entry) => !entry.live)!;
  expect(nonNumeric.error).toBeNull();
  expect(nonNumeric.expected.meta).toBe('log_10(1000) = 3');

  await page.goto(ROUTE);
  // All of these are reachable by filling the spinbuttons: the registry
  // minimum hints (0.0001 / 0.01) do not stop 0, negatives or base 1, and
  // the processor guard refuses each with the same message.
  for (const name of [
    'base 1 is refused',
    'value 0 is refused',
    'value -5 is refused',
    'base 0 is refused',
    'base -2 is refused',
    'both fields empty are refused (empty reads as 0)',
    'empty value with base 10 is refused',
    'empty base with value 1000 is refused',
  ]) {
    const entry = byName.get(name)!;
    expect(entry.error).toBe(ERROR);
    await computeLog(page, entry.input);
    await expectRefusal(page);
  }

  // After the refusals the same workspace still calculates valid entries.
  await computeLog(page, { value: '8', base: '2' });
  await expectOutput(page, {
    meta: 'log_2(8) = 3',
    rows: [
      ['Function', 'Result'],
      ['log_2(8)', '3'],
      ['ln(x)', '2.079442'],
      ['log10(x)', '0.90309'],
      ['log2(x)', '3'],
    ],
  });
});

test('logarithm-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for logarithm-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/logarithm-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.lc-section')).toHaveCount(0);
});
