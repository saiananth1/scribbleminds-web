import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, fraction-calculator branch
// at lines 758-767) truncates both fields toward zero, refuses a truncated
// denominator of 0 with "Denominator cannot be zero.", divides both entries
// by gcd(n, d) (the Euclidean remainder helper at lines 15-22, on absolute
// values, so the divisor is always positive and signs stay on the field
// they were entered in), and returns a meta line
// `${n}/${d} = ${n/g}/${d/g} (${(n/d).toFixed(4)})` plus three rows:
// Simplified Fraction, Decimal ((n/d).toFixed(6)) and Percentage
// (((n/d)*100).toFixed(4) + '%'). There is no second fraction, no arithmetic
// between fractions, no mixed-number split and no decimal input field:
// improper results stay improper and a denominator of 1 stays "3/1".
// Registry defaults are numerator 36 / denominator 48 with no min or max
// (src/tools/suite/registry.ts). Empty fields arrive as null and read as 0;
// non-finite parsed values fall back to 36 / 48. Every expected meta line
// and row below comes from tests/fixtures/examples/fraction-calculator/
// cases.json, written by replicating that branch verbatim in
// .scratch/fraction-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/fraction-calculator/';
const ACTION = 'Simplify Fraction';
const TITLE = 'Fraction Simplifier & Decimal Converter';
const casesFile = fileURLToPath(new URL('./fixtures/examples/fraction-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface FractionInput {
  numerator: string;
  denominator: string;
}

interface FractionExpected {
  meta: string;
  rows: string[][];
}

interface FractionCase {
  name: string;
  input: FractionInput;
  expected: FractionExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<FractionCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: FractionCase[] };
  return book.cases;
}

function byName(cases: FractionCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only Numerator (the primary field) shows; Denominator is secondary
// and hidden until the first Simplify Fraction click opens the workspace,
// so open the stage first and wait for the spinbutton signal before
// touching it. This is a live text tool: the landing-stage submit opens the
// workspace and runs the calculation with the values entered so far.
const numeratorField = (page: Page) => page.getByRole('spinbutton', { name: 'Numerator', exact: true });
const denominatorField = (page: Page) => page.getByRole('spinbutton', { name: 'Denominator', exact: true });
const simplifyButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function simplify(page: Page, input: FractionInput) {
  await numeratorField(page).fill(input.numerator);
  if (!(await denominatorField(page).isVisible())) {
    await simplifyButton(page).click();
    await expect(denominatorField(page)).toBeVisible();
  }
  await numeratorField(page).fill(input.numerator);
  await denominatorField(page).fill(input.denominator);
  await simplifyButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactFraction(page: Page, entry: FractionCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('fraction-calculator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('defaults unchanged 36 over 48')!.expected!.meta).toBe('36/48 = 3/4 (0.7500)');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/fraction-calculator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['simplify-fraction', 'worked-examples', 'how-simplification-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.fc-steps');
  await expect(steps).toContainText('Numerator');
  await expect(steps).toContainText('Denominator');
  await expect(steps).toContainText('Simplify Fraction');
  await expect(steps).toContainText('36/48 = 3/4 (0.7500)');
  await expect(steps).toContainText('Simplified Fraction');
  await expect(steps).toContainText('Decimal');
  await expect(steps).toContainText('Percentage');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: the defaults with
  // divisor 12, an improper fraction that stays improper, and a repeating
  // decimal shown to fixed places with no repeating bar.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('36 ÷ 12 = 3');
  await expect(examples).toContainText('Simplified Fraction: 3/4');
  await expect(examples).toContainText('54 ÷ 6 = 9');
  await expect(examples).toContainText('Simplified Fraction: 9/2');
  await expect(examples).toContainText('0.333333');
  await expect(examples).toContainText('33.3333%');
  await expect(examples).toContainText('0.636364');
  await expect(examples).toContainText('3/1');

  // The how section states the positive divisor keeps signs in place.
  const how = page.locator('section[aria-labelledby="how-simplification-works"]');
  await expect(how).toContainText('Signs are not moved around');
  await expect(how).toContainText('no second fraction to set');
  await expect(how).toContainText('1/7 = 1/7 (0.1429)');

  // Limits rows quote the refusal and the truncated-decimal behaviour.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Denominator cannot be zero.');
  await expect(limits).toContainText('36.9 over 48.9');
  await expect(limits).toContainText('0/48 = 0/1 (0.0000)');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.fc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('0.666667');
  await expect(details).toContainText('1/3000000');
  await expect(details).toContainText('9007199254740992');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('fraction-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await simplify(page, entry.input);
    await expectExactFraction(page, entry);
  }
});

test('fraction-calculator refuses a zero, empty or fractional-to-zero denominator with the published message', async ({ page }) => {
  const cases = (await loadCases()).filter((entry) => entry.error !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await simplify(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
  }
});

test('fraction-calculator processor-only shapes are asserted from the fixture, not replayed live', async ({ page }) => {
  const cases = await loadCases();
  const byCaseName = byName(cases);

  // Past 2^53 the entered 9007199254740993 is held as the double
  // 9007199254740992, and a typed Infinity cannot be entered into the number
  // fields (it takes the 36 / 48 fallback in the processor instead).
  const beyondSafe = byCaseName.get('beyond safe integer precision')!;
  expect(beyondSafe.live).toBe(false);
  expect(beyondSafe.expected!.meta).toBe('9007199254740992/2 = 4503599627370496/1 (4503599627370496.0000)');
  const nonFinite = byCaseName.get('non-finite values take the 36 over 48 fallback')!;
  expect(nonFinite.live).toBe(false);
  expect(nonFinite.expected).toEqual({
    meta: '36/48 = 3/4 (0.7500)',
    rows: [
      ['Simplified Fraction', '3/4'],
      ['Decimal', '0.750000'],
      ['Percentage', '75.0000%'],
    ],
  });

  // The sign cases are live behaviour: a negative denominator keeps its
  // sign in the simplified row rather than being moved to the numerator.
  await page.goto(ROUTE);
  for (const name of [
    'negative denominator 6 over -8 keeps its sign',
    'both negative -6 over -8',
    'zero numerator negative denominator 0 over -5',
  ]) {
    const entry = byCaseName.get(name)!;
    await simplify(page, entry.input);
    await expectExactFraction(page, entry);
  }
});

test('fraction-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for fraction-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/fraction-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fc-section')).toHaveCount(0);
});
