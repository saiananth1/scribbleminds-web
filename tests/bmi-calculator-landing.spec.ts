import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Exact outputs are the strings the bmi-calculator branch returns
// (src/tools/suite/calc-suite.ts lines 383-390): the headline meta is
// `BMI ${bmi.toFixed(1)} (${cat})`, the rows are BMI to 2 decimal places and
// Category, and the category is picked from the unrounded BMI with bands
// below 18.5 / below 25 / below 30 / 30 or more. The cases in
// tests/fixtures/examples/bmi-calculator/cases.json were verified by
// replicating that code in .scratch/bmi-calculator-probe/probe.mjs, including
// the exact band edges (81 kg at 180 cm = 25, 97.2 kg at 180 cm = 30) and a
// value just below an edge whose displayed BMI rounds up to it.
const ROUTE = '/utilities-tools/bmi-calculator/';
const ACTION = 'Calculate BMI';

interface BmiCase {
  name: string;
  weight: string;
  height: string;
  meta: string;
  bmi: string;
  category: string;
}

async function loadCases(): Promise<BmiCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/bmi-calculator/cases.json', import.meta.url)), 'utf8'),
  ) as BmiCase[];
}

// Live text tools run directly on the landing stage: one click calculates.
async function calculateFromLanding(page: Page, weight: string, height: string) {
  // Height is a secondary field: the first click opens the workspace (and runs
  // with the defaults), then both fields can be set and calculated again.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await page.getByLabel('Height (cm)', { exact: true }).waitFor({ state: 'visible' });
  await page.getByLabel('Weight (kg)', { exact: true }).fill(weight);
  await page.getByLabel('Height (cm)', { exact: true }).fill(height);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('bmi-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/bmi-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'BMI Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-bmi', 'worked-examples', 'how-bmi-is-calculated', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.bmi-steps');
  await expect(steps).toContainText('Weight (kg)');
  await expect(steps).toContainText('Height (cm)');
  await expect(steps).toContainText('Calculate BMI');
  await expect(steps).toContainText('Category');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Health honesty: the result is screening arithmetic and the tool's band only.
  const intro = page.locator('section[aria-labelledby="calculate-bmi"]');
  await expect(intro).toContainText('screening arithmetic');
  await expect(intro).toContainText('not a diagnosis');
  await expect(intro).toContainText('not medical advice');

  // Worked examples carry the probe-verified outputs, including both band edges.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('22.86');
  await expect(examples).toContainText('17.96');
  await expect(examples).toContainText('24.98');
  await expect(examples).toContainText('25.31');
  await expect(examples).toContainText('25.00');
  await expect(examples).toContainText('30.00');
  await expect(examples).toContainText('BMI 25.0 (Overweight)');
  await expect(examples).toContainText('BMI 25.0 (Normal range)');

  // Band table uses this tool's labels and edge ownership from the code.
  const how = page.locator('section[aria-labelledby="how-bmi-is-calculated"]');
  await expect(how).toContainText('Underweight');
  await expect(how).toContainText('Below 18.5');
  await expect(how).toContainText('18.5 to below 25');
  await expect(how).toContainText('25 to below 30');
  await expect(how).toContainText('30 or more');

  // Visible limits name the clamped blank-field behaviour.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('BMI 4.0 (Underweight)');
  await expect(limits).toContainText('BMI 280.0 (Obese)');
  await expect(limits).toContainText('not a diagnosis');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.bmi-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('18.50');
  await expect(details).toContainText('163.27');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'BMI Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('bmi-calculator replay through the real controls: fixture cases produce the exact headline and rows, including band edges', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  for (const expected of await loadCases()) {
    await calculateFromLanding(page, expected.weight, expected.height);
    await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
    expect(await outputRows(page)).toEqual([
      ['Metric', 'Result'],
      ['BMI', expected.bmi],
      ['Category', expected.category],
    ]);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('bmi-calculator defines no refusal: blank fields clamp to 1 kg and 50 cm instead of erroring', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, '', '');
  await expect(page.locator('[data-wb-meta]')).toHaveText('BMI 4.0 (Underweight)');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Result'],
    ['BMI', '4.00'],
    ['Category', 'Underweight'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A blank height alone clamps to 50 cm, so 70 kg produces a misleading 280.00.
  await calculateFromLanding(page, '70', '');
  await expect(page.locator('[data-wb-meta]')).toHaveText('BMI 280.0 (Obese)');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Result'],
    ['BMI', '280.00'],
    ['Category', 'Obese'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bmi-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bmi-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bmi-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bmi-section')).toHaveCount(0);
});
