import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, profit-margin /
// markup-calculator shared branch at lines 417-426) computes
// profit = price - cost, margin = profit / price * 100 and
// markup = cost > 0 ? profit / cost * 100 : 0, from floored inputs:
// price at 0.01 and cost at 0 (Math.max). The zero-cost guard returns
// Markup 0% instead of Infinity/NaN, and the price floor means margin
// never divides by zero. Percentages use fmt() (en-US, maximum two
// fraction digits, trailing zeros trimmed: 40% not 40.00%) and the
// money rows use money(n, '') (two decimals, no currency prefix).
// The meta line puts Margin first. Registry defaults are cost 60 /
// price 100 (src/tools/suite/registry.ts lines 1365-1376), action
// 'Calculate Markup'. Every expected meta line and row below comes
// from tests/fixtures/examples/markup-calculator/cases.json, written
// by replicating that branch verbatim in
// .scratch/markup-calculator-probe/probe.mjs.
const ROUTE = '/business-tools/markup-calculator/';
const TITLE = 'Markup Calculator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/markup-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface MarkupInput {
  cost: string;
  price: string;
}

interface MarkupCase {
  name: string;
  input: MarkupInput;
  expected: { meta: string; rows: string[][] } | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<MarkupCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: MarkupCase[] };
  return book.cases;
}

function byName(cases: MarkupCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators for the fields: the guide steps repeat the same words.
// On the landing stage only Cost shows; Sale price is secondary and
// hidden until the first run opens the workspace, and that first submit
// also runs the calculation with the values entered so far, so open the
// stage first and wait for the spinbutton signal before touching Sale
// price. The run control is [data-wb-run] (the WorkbenchWorkflow submit
// button); this is a live tool, so edits in the workspace also schedule
// a run, and assertions below poll the meta/rows text until they settle.
const costField = (page: Page) => page.getByRole('spinbutton', { name: 'Cost', exact: true });
const salePriceField = (page: Page) => page.getByRole('spinbutton', { name: 'Sale price', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function calculate(page: Page, input: MarkupInput) {
  await costField(page).fill(input.cost);
  if (!(await salePriceField(page).isVisible())) {
    await runButton(page).click();
    await expect(salePriceField(page)).toBeVisible();
  }
  await costField(page).fill(input.cost);
  await salePriceField(page).fill(input.price);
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

async function expectExact(page: Page, entry: MarkupCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('markup-calculator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('defaults unchanged cost 60 price 100')!.expected!.meta).toBe('Margin 40% · Markup 66.67%');
  expect(cases.get('zero cost 0 100')!.expected!.meta).toBe('Margin 100% · Markup 0%');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/markup-calculator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['calculate-markup', 'worked-examples', 'how-markup-and-margin-differ', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Staging: on the landing stage only the primary Cost field shows;
  // Sale price is secondary and stays hidden until the first run.
  await expect(costField(page)).toBeVisible();
  await expect(salePriceField(page)).toBeHidden();

  // Steps quote the real controls, meta line and rows; no example download.
  const steps = page.locator('.mc-steps');
  await expect(steps).toContainText('Cost');
  await expect(steps).toContainText('Sale price');
  await expect(steps).toContainText('Calculate Markup');
  await expect(steps).toContainText('Margin 40% · Markup 66.67%');
  await expect(steps).toContainText('Sale Price');
  await expect(steps).toContainText('Gross Profit');
  await expect(steps).toContainText('Gross Margin');
  await expect(steps).toContainText('Markup');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: the defaults, the
  // fractional-cents case and the below-cost case.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Margin 40% · Markup 66.67%');
  await expect(examples).toContainText('Margin 33.34% · Markup 50.02%');
  await expect(examples).toContainText('Margin -33.33% · Markup -25%');
  await expect(examples).toContainText('16.67');

  // The how section states both formulas against their different bases.
  const how = page.locator('section[aria-labelledby="how-markup-and-margin-differ"]');
  await expect(how).toContainText('Gross profit ÷ Cost × 100');
  await expect(how).toContainText('Gross profit ÷ Sale price × 100');
  await expect(how).toContainText('9,900%');

  // Limits rows quote the zero-cost guard and the refusal-free behaviour.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Markup 0%');
  await expect(limits).toContainText('Margin 100% · Markup 0%');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.mc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('-599,900%');
  await expect(details).toContainText('-99.98%');
  await expect(details).toContainText('50.02%');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('markup-calculator replay with untouched defaults: cost 60 sold for 100', async ({ page }) => {
  const cases = byName(await loadCases());
  const defaults = cases.get('defaults unchanged cost 60 price 100')!;

  await page.goto(ROUTE);
  // Landing-stage submit opens the workspace and runs with the defaults.
  await runButton(page).click();
  await expectExact(page, defaults);
});

test('markup-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.input);
    await expectExact(page, entry);
  }
});

test('markup-calculator zero cost is guarded to Markup 0%, never Infinity or an error', async ({ page }) => {
  const cases = byName(await loadCases());
  const zeroCost = cases.get('zero cost 0 100')!;

  await page.goto(ROUTE);
  await calculate(page, { cost: '0', price: '100' });
  await expectExact(page, zeroCost);
  await expect(page.locator('[data-wb-meta]')).not.toContainText('Infinity');
  await expect(page.locator('[data-wb-meta]')).not.toContainText('NaN');

  // An empty Cost reads as 0 and lands on the same guard.
  const emptyCost = cases.get('empty cost only 100 price')!;
  await calculate(page, { cost: '', price: '100' });
  await expectExact(page, emptyCost);
});

test('markup-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markup-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markup-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mc-section')).toHaveCount(0);
});
