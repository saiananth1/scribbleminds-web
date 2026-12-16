import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, modulo-calculator branch
// at lines 751-756) reads Dividend (A) / Divisor (B) through num()
// (lines 75-78: Number(values[k]), finite values kept as-is, non-finite
// values take the fallback), refuses b === 0 with "Divisor cannot be
// zero.", and returns meta `${a} mod ${b} = ${a % b}` plus rows
// Quotient (floor) = String(Math.trunc(a / b)) and
// Remainder (mod) = String(a % b). The quotient is therefore truncated
// toward zero, not floored: for -173 / 12 it is -14 with remainder -5
// (a - q * b), where a floor would give -15 with remainder 7. The
// remainder takes the sign of the dividend. Inputs are never truncated:
// 7.5 mod 2 keeps both decimals and leaves 1.5. Registry defaults are
// a 173 / b 12 with no min or max (src/tools/suite/registry.ts lines
// 3550-3564). Empty fields arrive as null and read as 0 (Number(null)
// is 0, finite, so no fallback); non-finite parsed values fall back to
// 173 / 12. Every expected meta and row below comes from
// tests/fixtures/examples/modulo-calculator/cases.json, written by
// replicating that branch verbatim in
// .scratch/modulo-calculator-probe/probe.mjs, with the hand-derived
// trunc expectations asserted there independently (q = trunc(a/b),
// r = a - q*b).
const ROUTE = '/utilities-tools/modulo-calculator/';
const TITLE = 'Modulo & Quotient Remainder Calculator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/modulo-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface ModuloInput {
  a: string;
  b: string;
}

interface ModuloExpected {
  meta: string;
  rows: string[][];
}

interface ModuloCase {
  name: string;
  input: ModuloInput;
  expected: ModuloExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<ModuloCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: ModuloCase[] };
  return book.cases;
}

function byName(cases: ModuloCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the
// landing stage only Dividend (A) (the primary field) shows; Divisor (B)
// is secondary and hidden until the first Compute Modulo click opens the
// workspace, so open the stage first and wait for the spinbutton signal
// before touching it. Runs go through [data-wb-run], the workbench
// submit selector (the action name "Compute Modulo" is also quoted in
// the guide steps, so the attribute selector avoids ambiguity).
const dividendField = (page: Page) => page.getByRole('spinbutton', { name: 'Dividend (A)', exact: true });
const divisorField = (page: Page) => page.getByRole('spinbutton', { name: 'Divisor (B)', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function compute(page: Page, input: ModuloInput) {
  await dividendField(page).fill(input.a);
  if (!(await divisorField(page).isVisible())) {
    await runButton(page).click();
    await expect(divisorField(page)).toBeVisible();
  }
  await dividendField(page).fill(input.a);
  await divisorField(page).fill(input.b);
  await runButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactModulo(page: Page, entry: ModuloCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('modulo-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/modulo-calculator/');
});

test('modulo-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await compute(page, entry.input);
    await expectExactModulo(page, entry);
  }
});

test('modulo-calculator refuses a zero or empty divisor with the published message', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.error !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await compute(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
  }
});

test('modulo-calculator processor-only shapes are asserted from the fixture, not replayed live', async ({ page }) => {
  const cases = await loadCases();
  const byCaseName = byName(cases);

  // A typed Infinity cannot be entered into the number fields; at
  // processor level it is non-finite and takes the 173 / 12 fallback.
  const nonFinite = byCaseName.get('non-finite values take the 173 over 12 fallback')!;
  expect(nonFinite.live).toBe(false);
  expect(nonFinite.expected).toEqual({
    meta: '173 mod 12 = 5',
    rows: [
      ['Quotient (floor)', '14'],
      ['Remainder (mod)', '5'],
    ],
  });

  // The sign cases are live behaviour: the remainder follows the
  // dividend, and the quotient is truncated toward zero, not floored.
  await page.goto(ROUTE);
  for (const name of [
    'negative dividend -173 mod 12',
    'negative divisor 173 mod -12',
    'both negative -173 mod -12',
  ]) {
    const entry = byCaseName.get(name)!;
    await compute(page, entry.input);
    await expectExactModulo(page, entry);
  }
});

test('modulo-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for modulo-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/modulo-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mc-section')).toHaveCount(0);
});
