import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, gcd-lcm branch at lines
// 170-180) reads exactly two numbers, Integer A (field a, initial 48) and
// Integer B (field b, initial 18) in the registry
// (src/tools/suite/registry.ts lines 1091-1102, min 1 / step 1, action
// "Compute GCD & LCM"). It truncates both toward zero and takes absolute
// values, refuses either truncated field reading 0 with
// "Enter two non-zero integers.", finds g = gcd(a, b) with the Euclidean
// remainder helper (lines 15-22, on absolute values), then forms the LCM
// as (a / g) * b — divide first, then multiply — and returns the meta
// line `GCD = ${g} · LCM = ${l}` plus a Metric / Value header row and
// three rows: GCD (Greatest Common Divisor),
// LCM (Least Common Multiple) and Simplified Fraction (`${a / g} / ${b / g}`
// with spaces around the slash). There is no list field for a third
// number. Empty fields arrive as null (workbench-client collectValues)
// and read as 0, so they are refused; non-finite parsed values fall back
// to 48 / 18. The form carries novalidate, so min/step do not block a
// zero, negative or fractional entry from reaching the processor. Every
// expected meta line and row below comes from
// tests/fixtures/examples/gcd-lcm/cases.json, written by replicating
// that branch verbatim in .scratch/gcd-lcm-probe/probe.mjs.
const ROUTE = '/utilities-tools/gcd-lcm/';
const ACTION = 'Compute GCD & LCM';
const TITLE = 'GCD & LCM Calculator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/gcd-lcm/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface GcdInput {
  a: string;
  b: string;
}

interface GcdExpected {
  meta: string;
  rows: string[][];
}

interface GcdCase {
  name: string;
  input: GcdInput;
  expected: GcdExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<GcdCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: GcdCase[] };
  return book.cases;
}

function byName(cases: GcdCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only Integer A (the primary field) shows; Integer B is secondary
// and hidden until the first Compute GCD & LCM click opens the workspace,
// so open the stage first and wait for the spinbutton signal before
// touching it. This is a live text tool: the landing-stage submit opens the
// workspace and runs the calculation with the values entered so far.
const integerAField = (page: Page) => page.getByRole('spinbutton', { name: 'Integer A', exact: true });
const integerBField = (page: Page) => page.getByRole('spinbutton', { name: 'Integer B', exact: true });
const computeButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function compute(page: Page, input: GcdInput) {
  await integerAField(page).fill(input.a);
  if (!(await integerBField(page).isVisible())) {
    await computeButton(page).click();
    await expect(integerBField(page)).toBeVisible();
  }
  await integerAField(page).fill(input.a);
  await integerBField(page).fill(input.b);
  await computeButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactGcd(page: Page, entry: GcdCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('gcd-lcm landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('defaults unchanged 48 and 18')!.expected!.meta).toBe('GCD = 6 · LCM = 144');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/gcd-lcm\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['enter-two-integers', 'worked-examples', 'how-gcd-and-lcm-work', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.gl-steps');
  await expect(steps).toContainText('Integer A');
  await expect(steps).toContainText('Integer B');
  await expect(steps).toContainText('Compute GCD & LCM');
  await expect(steps).toContainText('GCD = 6 · LCM = 144');
  await expect(steps).toContainText('GCD (Greatest Common Divisor)');
  await expect(steps).toContainText('LCM (Least Common Multiple)');
  await expect(steps).toContainText('Simplified Fraction');
  await expect(page.locator('section[aria-labelledby="worked-examples"]')).toContainText('8 / 3');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: the defaults with
  // GCD 6 and LCM 144, a coprime pair, and equal integers reducing to 1 / 1.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('(48 ÷ 6) × 18 = 8 × 18 = 144');
  await expect(examples).toContainText('GCD (Greatest Common Divisor): 6');
  await expect(examples).toContainText('share no divisor above 1');
  await expect(examples).toContainText('GCD = 1 · LCM = 91');
  await expect(examples).toContainText('GCD = 12 · LCM = 12');
  await expect(examples).toContainText('6 × 144 = 864');
  await expect(examples).toContainText('3 / 8');
  await expect(examples).toContainText('1 / 2');

  // The how section states the divide-first LCM order and the two-field limit.
  const how = page.locator('section[aria-labelledby="how-gcd-and-lcm-work"]');
  await expect(how).toContainText('(48, 18) → (18, 12) → (12, 6) → (6, 0)');
  await expect(how).toContainText('(a / g) × b');
  await expect(how).toContainText('three or more numbers sits outside a single run');

  // Limits rows quote the refusal and the truncated-decimal behaviour.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Enter two non-zero integers.');
  await expect(limits).toContainText('48.9 and 18.9');
  await expect(limits).toContainText('−48.9 becomes 48');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.gl-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('999999866000004500');
  await expect(details).toContainText('999999866000004473');
  await expect(details).toContainText('9007199254740992');
  await expect(details).toContainText('100 / 101');
  await expect(details).toContainText('Infinity cannot be typed');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('gcd-lcm replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await compute(page, entry.input);
    await expectExactGcd(page, entry);
  }
});

test('gcd-lcm refuses zero, empty or fractional-to-zero entries with the published message', async ({ page }) => {
  const cases = (await loadCases()).filter((entry) => entry.error !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await compute(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
  }
});

test('gcd-lcm processor-only shapes are asserted from the fixture, not replayed live', async ({ page }) => {
  const cases = await loadCases();
  const byCaseName = byName(cases);

  // Past 2^53 the entered 9007199254740993 is held as the double
  // 9007199254740992, a typed Infinity cannot be entered into the number
  // fields (it takes the 48 / 18 fallback in the processor instead), and
  // the large coprime pair's LCM is a rounded double past the exact
  // product 999999866000004473.
  const beyondSafe = byCaseName.get('beyond safe integer precision')!;
  expect(beyondSafe.live).toBe(false);
  expect(beyondSafe.expected!.meta).toBe('GCD = 2 · LCM = 9007199254740992');
  const nonFinite = byCaseName.get('non-finite values take the 48 over 18 fallback')!;
  expect(nonFinite.live).toBe(false);
  expect(nonFinite.expected).toEqual({
    meta: 'GCD = 6 · LCM = 144',
    rows: [
      ['Metric', 'Value'],
      ['GCD (Greatest Common Divisor)', '6'],
      ['LCM (Least Common Multiple)', '144'],
      ['Simplified Fraction', '8 / 3'],
    ],
  });
  const largeCoprime = byCaseName.get('large coprime pair past safe integer product')!;
  expect(largeCoprime.live).toBe(false);
  expect(largeCoprime.expected).toEqual({
    meta: 'GCD = 1 · LCM = 999999866000004500',
    rows: [
      ['Metric', 'Value'],
      ['GCD (Greatest Common Divisor)', '1'],
      ['LCM (Least Common Multiple)', '999999866000004500'],
      ['Simplified Fraction', '999999937 / 999999929'],
    ],
  });

  // The sign cases are live behaviour: a minus sign on either or both
  // fields is removed, so the outputs match the unsigned pairs exactly.
  await page.goto(ROUTE);
  for (const name of [
    'negative A -48 and 18',
    'negative B 48 and -18',
    'both negative -12 and -18',
  ]) {
    const entry = byCaseName.get(name)!;
    await compute(page, entry.input);
    await expectExactGcd(page, entry);
  }
});

test('gcd-lcm landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gcd-lcm stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gcd-lcm/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gl-section')).toHaveCount(0);
});
