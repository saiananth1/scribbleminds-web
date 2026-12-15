import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, golden-ratio branch at
// lines 743-752) reads the single Value field through the shared num()
// reader (lines 96-99: Number(values[k]), finite ? value : fallback 100),
// floors the whole at 0.0001 with Math.max, computes
// phi = (1 + Math.sqrt(5)) / 2 at full double precision, then
// larger = value / phi and smaller = value - larger. It returns the meta
// line `φ ≈ ${phi.toFixed(6)} — larger ${larger.toFixed(4)}, smaller
// ${smaller.toFixed(4)}.` plus a Part/Value table: Whole, Larger part,
// Smaller part (all toFixed(4)) and two ratio rows that are both
// phi.toFixed(4) written twice. There is one field and one direction:
// the entry is always the whole, never a known part, and no input is
// refused — zero, negative, below-floor and empty (null, hence 0) values
// all clamp to the 0.0001 floor. Registry default is value 100 with no
// min or max (src/tools/suite/registry.ts line 3965). Every expected meta
// line and row below comes from
// tests/fixtures/examples/golden-ratio/cases.json, written by replicating
// that branch verbatim in .scratch/golden-ratio-probe/probe.mjs.
const ROUTE = '/developer-tools/golden-ratio/';
const ACTION = 'Golden Ratio Calculator';
const TITLE = 'Golden Ratio Calculator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/golden-ratio/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface GoldenInput {
  value: string;
}

interface GoldenExpected {
  meta: string;
  rows: string[][];
}

interface GoldenCase {
  name: string;
  input: GoldenInput;
  expected: GoldenExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<GoldenCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: GoldenCase[] };
  return book.cases;
}

function byName(cases: GoldenCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. Value is the
// only field; if it is not showing on the landing stage, the action click
// opens the workspace, so open the stage first and wait for the spinbutton
// signal before touching it. This is a live tool: the landing-stage submit
// opens the workspace and runs the calculation with the values entered.
const valueField = (page: Page) => page.getByRole('spinbutton', { name: 'Value', exact: true });
const actionButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function calculate(page: Page, input: GoldenInput) {
  if (!(await valueField(page).isVisible())) {
    await actionButton(page).click();
    await expect(valueField(page)).toBeVisible();
  }
  await valueField(page).fill(input.value);
  await actionButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactGolden(page: Page, entry: GoldenCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('golden-ratio landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('defaults unchanged whole 100')!.expected!.meta).toBe(
    'φ ≈ 1.618034 — larger 61.8034, smaller 38.1966.',
  );

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/golden-ratio\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['split-a-whole', 'worked-examples', 'how-the-split-works', 'limits-and-edges']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real control and outputs; there is no example download.
  const steps = page.locator('.gr-steps');
  await expect(steps).toContainText('Value');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText('φ ≈ 1.618034 — larger 61.8034, smaller 38.1966.');
  await expect(steps).toContainText('Whole');
  await expect(steps).toContainText('Larger part');
  await expect(steps).toContainText('Smaller part');
  await expect(steps).toContainText('Ratio larger:smaller');
  await expect(steps).toContainText('Ratio whole:larger');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: the defaults, a
  // larger integer whole, and a decimal whole kept as typed.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Larger part: 61.8034');
  await expect(examples).toContainText('889.9689');
  await expect(examples).toContainText('550.0311');
  await expect(examples).toContainText('Larger part: 7.7254');
  await expect(examples).toContainText('4.7746');
  await expect(examples).toContainText('0.6180');
  await expect(examples).toContainText('3.8197');

  // The how section states the coded phi and the one-direction input.
  const how = page.locator('section[aria-labelledby="how-the-split-works"]');
  await expect(how).toContainText('const phi = (1 + Math.sqrt(5)) / 2;');
  await expect(how).toContainText('always treated as the whole');
  await expect(how).toContainText('same φ written twice');

  // Limits rows quote the clamp instead of any refusal.
  const limits = page.locator('section[aria-labelledby="limits-and-edges"]');
  await expect(limits).toContainText('clamp to 0.0001');
  await expect(limits).toContainText('Whole 0.0001');
  await expect(limits).toContainText('there is no error message');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.gr-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('1.5451');
  await expect(details).toContainText('9007199254740992');
  await expect(details).toContainText('5566755282872655.0000');
  await expect(details).toContainText('falls back to 100');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('golden-ratio replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.input);
    await expectExactGolden(page, entry);
  }
});

test('golden-ratio edge cases clamp to the 0.0001 floor instead of erroring, as the code defines', async ({ page }) => {
  const all = await loadCases();
  // No fixture case is an error: the branch floors the whole and returns rows.
  expect(all.every((entry) => entry.error === null && entry.expected !== null)).toBe(true);
  const byCaseName = byName(all);
  const floor = byCaseName.get('whole exactly at the floor 0.0001')!;
  expect(floor.expected!.rows).toContainEqual(['Whole', '0.0001']);
  expect(floor.expected!.rows).toContainEqual(['Smaller part', '0.0000']);

  await page.goto(ROUTE);
  for (const name of [
    'zero clamps to the floor',
    'negative whole -50 clamps to the floor',
    'whole below the floor 0.00001 clamps',
    'empty field clamps to the floor',
    'whole exactly at the floor 0.0001',
  ]) {
    const entry = byCaseName.get(name)!;
    await calculate(page, entry.input);
    await expectExactGolden(page, entry);
  }
});

test('golden-ratio processor-only shapes are asserted from the fixture, not replayed live', async ({ page }) => {
  const cases = await loadCases();
  const byCaseName = byName(cases);

  // Past 2^53 the entered 9007199254740993 is held as the double
  // 9007199254740992, and a typed Infinity cannot be entered into the number
  // field (it takes the 100 fallback in the processor instead).
  const beyondSafe = byCaseName.get('beyond safe integer precision')!;
  expect(beyondSafe.live).toBe(false);
  expect(beyondSafe.expected!.meta).toBe(
    'φ ≈ 1.618034 — larger 5566755282872655.0000, smaller 3440443971868337.0000.',
  );
  expect(beyondSafe.expected!.rows).toContainEqual(['Whole', '9007199254740992.0000']);
  const nonFinite = byCaseName.get('non-finite value takes the 100 fallback')!;
  expect(nonFinite.live).toBe(false);
  expect(nonFinite.expected).toEqual({
    meta: 'φ ≈ 1.618034 — larger 61.8034, smaller 38.1966.',
    rows: [
      ['Part', 'Value'],
      ['Whole', '100.0000'],
      ['Larger part', '61.8034'],
      ['Smaller part', '38.1966'],
      ['Ratio larger:smaller', '1.6180'],
      ['Ratio whole:larger', '1.6180'],
    ],
  });

  // The tiny-but-live shapes are real behaviour: a whole of 0.001 still
  // shows both parts at four places, unlike the floored 0.0001 split.
  await page.goto(ROUTE);
  for (const name of ['tiny whole above the floor 0.001', 'decimal whole 0.5', 'large whole 1000000']) {
    const entry = byCaseName.get(name)!;
    await calculate(page, entry.input);
    await expectExactGolden(page, entry);
  }
});

test('golden-ratio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for golden-ratio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/golden-ratio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gr-section')).toHaveCount(0);
});
