import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, unit-converter branch at
// lines 80-96) converts through metres using LENGTH_M (line 9):
// base = value * table[from], result = base / table[to], with fmt
// (lines 4-5, Intl.NumberFormat with maximumFractionDigits) at 6 decimal
// places for both the meta line and every row. It returns the meta
// `${value} ${from} = ${result} ${to}` plus a Unit/Value table covering
// ALL eight units in table order (mm, cm, m, km, in, ft, yd, mi), not just
// the selected To unit. There is no minimum or rounding of the inputs:
// zero converts to zero, an empty field arrives as null and reads as 0,
// negatives convert as negatives, and the same unit for From and To
// returns the value unchanged. An unmatched From/To refuses with
// "Select matching source and target units." Registry defaults are
// value 1, From m, To ft (src/tools/suite/registry.ts lines 945-960).
// Every expected meta line and row below comes from
// tests/fixtures/examples/unit-converter/cases.json, written by
// replicating that branch verbatim in
// .scratch/unit-converter-probe/probe.mjs.
const ROUTE = '/utilities-tools/unit-converter/';
const TITLE = 'Length & Unit Converter';
const casesFile = fileURLToPath(new URL('./fixtures/examples/unit-converter/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface ConverterInput {
  value: string;
  from: string;
  to: string;
}

interface ConverterExpected {
  meta: string;
  rows: string[][];
}

interface ConverterCase {
  name: string;
  input: ConverterInput;
  expected: ConverterExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<ConverterCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: ConverterCase[] };
  return book.cases;
}

function byName(cases: ConverterCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the
// landing stage only Value (the primary scalar field) shows; From and To
// are secondary and hidden until the first run opens the workspace, so
// open the stage first and wait for the combobox signal before touching
// them. Runs go through [data-wb-run], the workbench submit.
const valueField = (page: Page) => page.getByRole('spinbutton', { name: 'Value', exact: true });
const fromField = (page: Page) => page.getByRole('combobox', { name: 'From', exact: true });
const toField = (page: Page) => page.getByRole('combobox', { name: 'To', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function convert(page: Page, input: ConverterInput) {
  await valueField(page).fill(input.value);
  if (!(await fromField(page).isVisible())) {
    await runButton(page).click();
    await expect(fromField(page)).toBeVisible();
  }
  await valueField(page).fill(input.value);
  await fromField(page).selectOption(input.from);
  await toField(page).selectOption(input.to);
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

async function expectExactConverter(page: Page, entry: ConverterCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('unit-converter landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/unit-converter/');
});

test('unit-converter replay with the defaults: 1 m converts to 3.28084 ft', async ({ page }) => {
  await page.goto(ROUTE);
  // One run click on the landing stage runs the starting values
  // (Value 1, From m, To ft) and opens the workspace.
  await runButton(page).click();
  const defaults = byName(await loadCases()).get('defaults unchanged 1 m to ft')!;
  await expectExactConverter(page, defaults);
});

test('unit-converter replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await convert(page, entry.input);
    await expectExactConverter(page, entry);
  }
});

test('unit-converter processor-only shapes are asserted from the fixture, not replayed live', async ({ page }) => {
  const cases = byName(await loadCases());

  // A typed Infinity cannot be entered into the number field; in the
  // processor it falls back to the value 1 instead.
  const nonFinite = cases.get('non-finite value takes the 1 fallback')!;
  expect(nonFinite.live).toBe(false);
  expect(nonFinite.expected!.meta).toBe('1 m = 3.28084 ft');

  // The same-unit identity is live behaviour: 2.5 m to m returns 2.5.
  await page.goto(ROUTE);
  const sameUnit = cases.get('same unit 2.5 m to m')!;
  await convert(page, sameUnit.input);
  await expectExactConverter(page, sameUnit);
});

test('unit-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for unit-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/unit-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.uc-section')).toHaveCount(0);
});
