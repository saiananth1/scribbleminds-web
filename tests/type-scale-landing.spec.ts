import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/design-suite.ts, type-scale branch at
// lines 109-119) reads base via num('base', 16) floored at 10
// (Math.max(10, num('base', 16))) and ratio via num('ratio', 1.25)
// floored at 1.05 (Math.max(1.05, num('ratio', 1.25))). It builds 8
// steps (xs, sm, base, lg, xl, 2xl, 3xl, 4xl) at exponents idx - 2
// (-2..5), formatting px with toFixed(2) and rem as px / 16 with
// toFixed(3) — always dividing by 16 regardless of base. Meta is
// `Base ${base}px · Ratio ${ratio}` and there is no error/refusal path
// and no text/copy/download output. Empty number inputs collect as null
// (Number(null) === 0, floored to 10); missing or non-numeric values
// fall back to 16 and 1.25. Every expected meta and row below comes
// from tests/fixtures/examples/type-scale/cases.json, written by
// replicating that branch verbatim in .scratch/type-scale-probe/probe.mjs.
const ROUTE = '/design-tools/type-scale/';
const TITLE = 'Modular Type Scale Calculator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/type-scale/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface TypeScaleCase {
  name: string;
  input: { base?: number | string | null; ratio?: string };
  live: boolean;
  meta: string;
  rows: string[][];
}

async function loadCases(): Promise<TypeScaleCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: TypeScaleCase[] };
  return book.cases;
}

function byName(cases: TypeScaleCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// On the landing stage only Base font size (px) (the primary field) is
// visible; Scale ratio is secondary and revealed after the first
// Generate Scale click opens the workspace. Runs go through [data-wb-run]
// because the action text is also quoted in the guide steps.
const workbench = (page: Page) => page.locator('form.wb-form');
const baseField = (page: Page) => workbench(page).getByRole('spinbutton', { name: 'Base font size (px)', exact: true });
const ratioField = (page: Page) => workbench(page).getByRole('combobox', { name: 'Scale ratio', exact: true });
const runButton = (page: Page) => workbench(page).locator('[data-wb-run]');

async function generateScale(page: Page, input: { base?: number | string | null; ratio?: string }) {
  const baseValue = input.base === null || input.base === undefined ? '' : String(input.base);
  await baseField(page).fill(baseValue);
  if (!(await ratioField(page).isVisible())) {
    await runButton(page).click();
    await expect(ratioField(page)).toBeVisible();
  }
  await baseField(page).fill(baseValue);
  if (input.ratio !== undefined) {
    await ratioField(page).selectOption(input.ratio);
  }
  await runButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return workbench(page).evaluate((form) => form.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return workbench(page)
    .locator('[data-wb-output] table tr')
    .evaluateAll((trs) =>
      trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
    );
}

async function expectExactScale(page: Page, entry: TypeScaleCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.rows);
  await expect(workbench(page).locator('[data-wb-error]')).toBeHidden();
}

test('type-scale landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('defaults-16-1.25')!.meta).toBe('Base 16px · Ratio 1.25');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/design-tools\/type-scale\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['generate-scale', 'worked-examples', 'how-the-steps-work', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and output structure; there is no example download.
  const steps = page.locator('section[aria-labelledby="generate-scale"]');
  await expect(steps.locator('.tscale-steps')).toContainText('Base font size (px)');
  await expect(steps.locator('.tscale-steps')).toContainText('Scale ratio');
  await expect(steps.locator('.tscale-steps')).toContainText('1.250 (Major Third)');
  await expect(steps.locator('.tscale-steps')).toContainText('Generate Scale');
  await expect(steps.locator('.tscale-steps')).toContainText('Base 16px · Ratio 1.25');
  await expect(steps.locator('.tscale-steps')).toContainText('Step/px/rem');
  await expect(steps).toContainText('no CSS variable declarations');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs across defaults, Golden Ratio, and larger base.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Base 16px · Ratio 1.25');
  await expect(examples).toContainText('25.00px');
  await expect(examples).toContainText('1.563rem');
  await expect(examples).toContainText('48.83px');
  await expect(examples).toContainText('3.052rem');
  await expect(examples).toContainText('Base 16px · Ratio 1.618');
  await expect(examples).toContainText('177.42px');
  await expect(examples).toContainText('11.089rem');
  await expect(examples).toContainText('Base 20px · Ratio 1.25');
  await expect(examples).toContainText('20.00px');
  await expect(examples).toContainText('1.250rem');

  // How section explains the formula, fixed 16px rem divisor, and all 7 ratio choices.
  const how = page.locator('section[aria-labelledby="how-the-steps-work"]');
  await expect(how).toContainText('base × ratio');
  await expect(how).toContainText('px ÷ 16');
  await expect(how).toContainText('1.125 (Major Second)');
  await expect(how).toContainText('1.618 (Golden Ratio)');

  // Limits quote the 10px floor, unrounded fractional base, and nine-row table only.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  await expect(limits).toContainText('Base 10px · Ratio 1.25');
  await expect(limits).toContainText('0.625rem');
  await expect(limits).toContainText('Base 16.5px · Ratio 1.25');
  await expect(limits).toContainText('1.031rem');
  await expect(limits).toContainText('no CSS text block');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('section[aria-labelledby="limits-and-output"] .tscale-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText("Math.max(10, num('base', 16))");
  await expect(details).toContainText('Number(null) is 0');
  await expect(details).toContainText('512.00px');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('type-scale replay: every live fixture case produces the exact meta line and table rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await generateScale(page, entry.input);
    await expectExactScale(page, entry);
  }
});

test('type-scale selects every named ratio and asserts processor-only fallback shapes from the fixture', async ({ page }) => {
  const cases = byName(await loadCases());

  const emptyString = cases.get('base-empty-string-processor')!;
  expect(emptyString.live).toBe(false);
  expect(emptyString.meta).toBe('Base 10px · Ratio 1.25');

  const missingBase = cases.get('base-missing-fallback-16')!;
  expect(missingBase.live).toBe(false);
  expect(missingBase.rows).toEqual(cases.get('defaults-16-1.25')!.rows);

  const nonNumeric = cases.get('non-numeric-fallback')!;
  expect(nonNumeric.live).toBe(false);
  expect(nonNumeric.rows).toEqual(cases.get('defaults-16-1.25')!.rows);

  const ratio2 = cases.get('ratio-unknown-numeric-2-processor-only')!;
  expect(ratio2.live).toBe(false);
  expect(ratio2.meta).toBe('Base 16px · Ratio 2');
  expect(ratio2.rows.at(-1)).toEqual(['4xl', '512.00px', '32.000rem']);

  const ratioFloor = cases.get('ratio-below-floor-0.5-processor-only')!;
  expect(ratioFloor.live).toBe(false);
  expect(ratioFloor.meta).toBe('Base 16px · Ratio 1.05');

  await page.goto(ROUTE);
  for (const ratio of ['1.125', '1.2', '1.25', '1.333', '1.414', '1.5', '1.618']) {
    await generateScale(page, { base: 16, ratio });
    await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(`Base 16px · Ratio ${Number(ratio)}`);
  }
});

test('type-scale landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for type-scale stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/type-scale/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tscale-section')).toHaveCount(0);
});
