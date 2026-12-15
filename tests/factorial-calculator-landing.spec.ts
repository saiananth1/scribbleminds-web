import { expectPublicGuide } from './public-guide';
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

test('factorial-calculator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/factorial-calculator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['compute-factorial', 'worked-examples', 'how-the-product-is-built', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real control and outputs; there is no example download.
  const steps = page.locator('.fc-steps');
  await expect(steps).toContainText('n (0–170)');
  await expect(steps).toContainText('Compute n!');
  await expect(steps).toContainText('10! = 3628800');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: defaults, 0! = 1! = 1,
  // and the precision boundary between 21!, 22! and 23!.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('10! = 3628800');
  await expect(examples).toContainText('0! = 1! = 1');
  await expect(examples).toContainText('21! = 51090942171709440000');
  await expect(examples).toContainText('22! = 1.1240007277776077e+21');
  await expect(examples).toContainText('25852016738884976640000');
  await expect(examples).toContainText('23! = 2.585201673888498e+22');

  // The product is a plain ascending Number loop with no exact-integer path.
  await expect(page.locator('section[aria-labelledby="how-the-product-is-built"]')).toContainText('res *= i');
  await expect(page.locator('section[aria-labelledby="how-the-product-is-built"]')).toContainText('5.9 becomes 5');

  // Visible limits name the verbatim refusal and the exact-digits boundary;
  // the rest stays in a closed disclosure until opened.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(ERROR_TEXT);
  await expect(limits).toContainText('171 does not overflow to Infinity');
  await expect(limits).toContainText('Exact digits end at 21!');
  const details = page.locator('.fc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('1124000727777607680000');
  await expect(details).toContainText('9.33262154439441e+157');
  await expect(details).toContainText('7.257415615307994e+306');
  await expect(details).toContainText('158-digit');
  await expect(details).toContainText('307-digit');
  await expect(details).toContainText('Infinity');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
