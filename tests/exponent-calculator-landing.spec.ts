import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, exponent-calculator branch)
// is a single Math.pow with no refusal path: base = num('base', 2),
// exp = num('exponent', 10), res = Math.pow(base, exp), meta
// `${base}^${exp} = ${fmt(res, 6)}` and text String(res). fmt is Intl en-US
// with maximumFractionDigits only, so the meta result is grouped to at
// most six decimals while the plain text below it is the full ungrouped
// value. There is no rows array, no mode select and no root/log branch:
// num() falls back to 2 / 10 only for non-finite parsed values, empty
// number fields arrive as null and read as 0, and NaN / Infinity are
// returned as ordinary results (negative base with a fractional exponent,
// zero to a negative power, overflow past the finite double range).
// Registry defaults are base 2 / exponent 10 (src/tools/suite/registry.ts).
// Expected outputs below are the cases.json expectations, verified by
// replicating that branch exactly in
// .scratch/exponent-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/exponent-calculator/';
const ACTION = 'Compute Power';
const TITLE = 'Exponent & Power Calculator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/exponent-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface ExponentInput {
  base: string;
  exponent: string;
}

interface ExponentCase {
  name: string;
  input: ExponentInput;
  expected: { meta: string; text: string };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<ExponentCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: ExponentCase[] };
  return book.cases;
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only Base (the first number field) shows; Exponent is secondary and
// hidden until the first Compute Power click opens the workspace, so open
// the stage first and wait for the spinbutton signal before touching it.
// This is a live text tool: the landing-stage submit opens the workspace
// and runs the calculation with the values entered so far.
const baseField = (page: Page) => page.getByRole('spinbutton', { name: 'Base', exact: true });
const exponentField = (page: Page) => page.getByRole('spinbutton', { name: 'Exponent', exact: true });
const computeButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function computePower(page: Page, input: ExponentInput) {
  await baseField(page).fill(input.base);
  if (!(await exponentField(page).isVisible())) {
    await computeButton(page).click();
    await expect(exponentField(page)).toBeVisible();
  }
  await baseField(page).fill(input.base);
  await exponentField(page).fill(input.exponent);
  await computeButton(page).click();
}

// Raw textContent: the plain result is ungrouped, so assert it verbatim.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectOutput(page: Page, expected: { meta: string; text: string }) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('exponent-calculator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/exponent-calculator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['compute-power', 'worked-examples', 'how-power-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.ep-steps');
  await expect(steps).toContainText('Base');
  await expect(steps).toContainText('Exponent');
  await expect(steps).toContainText('Compute Power');
  await expect(steps).toContainText('2^10 = 1,024');
  await expect(steps).toContainText('1024');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: defaults, negative
  // exponent and fractional exponent as a root, plus negative-base parity.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('2^10 = 1,024');
  await expect(examples).toContainText('2^-3 = 0.125');
  await expect(examples).toContainText('9^0.5 = 3');
  await expect(examples).toContainText('-2^3 = -8');
  await expect(examples).toContainText('-2^4 = 16');
  await expect(examples).toContainText('0^0');

  // The power is a single Math.pow with no root mode: a cube root is a
  // typed decimal exponent.
  await expect(page.locator('section[aria-labelledby="how-power-is-counted"]')).toContainText('27^0.3333333333333333 = 3');
  await expect(page.locator('section[aria-labelledby="how-power-is-counted"]')).toContainText('Math.pow(Base, Exponent)');

  // Visible limits name the shown-not-refused results; the rest stays in a
  // closed disclosure until opened.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('two empty fields give 0^0 = 1');
  await expect(limits).toContainText('NaN');
  await expect(limits).toContainText('Infinity');
  const details = page.locator('.ep-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('0.000977');
  await expect(details).toContainText('0.0009765625');
  await expect(details).toContainText('1e-7');
  await expect(details).toContainText('3,325.25673');
  await expect(details).toContainText('3325.256730079651');
  await expect(details).toContainText('3.9999999999999996');
  await expect(details).toContainText('1e+308');
  await expect(details).toContainText('10^400');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('exponent-calculator replay with the defaults: 2 to the power of 10 is 1,024 with no results table', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await computeButton(page).click();
  await expectOutput(page, { meta: '2^10 = 1,024', text: '1024' });
  // The branch returns meta + plain text only; no table rows are produced.
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
});

test('exponent-calculator replay: every live fixture case yields its exact meta line and plain result', async ({ page }) => {
  test.setTimeout(180_000);
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await computePower(page, entry.input);
    await expectOutput(page, entry.expected);
  }
});

test('exponent-calculator defines no refusal: empty, NaN and overflow entries are shown as results, not errors', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  const byName = new Map(cases.map((entry) => [entry.name, entry]));

  // Processor-only shape verified by the probe: non-numeric values take the
  // 2 / 10 fallback. The numeric fields do not accept that typed input, so
  // this case is asserted from the fixture, not replayed live.
  const nonNumeric = cases.find((entry) => !entry.live)!;
  expect(nonNumeric.error).toBeNull();
  expect(nonNumeric.expected).toEqual({ meta: '2^10 = 1,024', text: '1024' });

  await page.goto(ROUTE);
  for (const name of [
    'empty fields read as 0, so both empty is 0 to the power of 0',
    'negative base fractional exponent -4 to the power of 0.5 is NaN, not an error',
    'zero to a negative exponent overflows to Infinity',
    'overflow 10 to the power of 400 shows Infinity, meta shows the infinity symbol',
  ]) {
    const entry = byName.get(name)!;
    expect(entry.error).toBeNull();
    await computePower(page, entry.input);
    await expectOutput(page, entry.expected);
    await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
  }
});

test('exponent-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for exponent-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/exponent-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ep-section')).toHaveCount(0);
});
