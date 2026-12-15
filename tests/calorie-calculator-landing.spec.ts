import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Exact outputs are the strings the calorie-calculator branch returns
// (src/tools/suite/calc-extras.ts lines 359-380): the headline meta is
// `BMR ${fmt(bmr, 0)} kcal · maintenance ≈ ${fmt(tdee, 0)} kcal/day.`, the rows
// are BMR (Mifflin-St Jeor), TDEE (maintenance), Cutting (−500) = TDEE − 500,
// Bulking (+300) = TDEE + 300 and Protein viewed as 30% of TDEE = (TDEE × 0.3) / 4 g,
// all rounded to whole numbers with fmt(n, 0). BMR is Mifflin-St Jeor
// (10 × weightKg + 6.25 × heightCm − 5 × age + 5 male / − 161 female), TDEE is the
// unrounded BMR × activity, and activity (a free number field, starting value
// 1.375) is clamped to [1, 1.9]. The cases in
// tests/fixtures/examples/calorie-calculator/cases.json were verified by
// replicating that code in .scratch/calorie-calculator-probe/probe.mjs,
// including both sexes at identical inputs, typed factors 1.2 / 1.55 / 1.725 /
// 1.9 used as typed, and factors outside [1, 1.9] clamped to the bounds.
// Field labels come from the registry jelly copy: Age, Sex (male/female
// select), Weight (kg), Height (centimetres, label carries no unit) and
// Activity factor. Age is the primary (first scalar) field; the rest are
// secondary and need the first click that opens the workspace.
const ROUTE = '/utilities-tools/calorie-calculator/';
const ACTION = 'Calorie Calculator (TDEE)';

interface CalorieCase {
  name: string;
  age: string;
  sex: string;
  weight: string;
  height: string;
  activity: string;
  meta: string;
  bmr: string;
  tdee: string;
  cutting: string;
  bulking: string;
  protein: string;
}

async function loadCases(): Promise<CalorieCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/calorie-calculator/cases.json', import.meta.url)), 'utf8'),
  ) as CalorieCase[];
}

interface CalorieInputs {
  age: string;
  sex: string;
  weight: string;
  height: string;
  activity: string;
}

// Live text tools run directly on the landing stage: one click calculates.
// Sex, Weight (kg), Height and Activity factor are secondary fields: the first
// click opens the workspace (and runs with the current values), then all five
// fields can be set and calculated again.
async function calculateFromLanding(page: Page, inputs: CalorieInputs) {
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await page.getByLabel('Activity factor', { exact: true }).waitFor({ state: 'visible' });
  await page.getByLabel('Age', { exact: true }).fill(inputs.age);
  await page.getByLabel('Sex', { exact: true }).selectOption(inputs.sex);
  await page.getByLabel('Weight (kg)', { exact: true }).fill(inputs.weight);
  await page.getByLabel('Height', { exact: true }).fill(inputs.height);
  await page.getByLabel('Activity factor', { exact: true }).fill(inputs.activity);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

function expectedRows(expected: CalorieCase) {
  return [
    ['Metric', 'kcal / day'],
    ['BMR (Mifflin-St Jeor)', expected.bmr],
    ['TDEE (maintenance)', expected.tdee],
    ['Cutting (−500)', expected.cutting],
    ['Bulking (+300)', expected.bulking],
    ['Protein viewed as 30% of TDEE', expected.protein],
  ];
}

test('calorie-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/calorie-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'Calorie Calculator (TDEE)', level: 1 })).toBeVisible();

  for (const id of ['calculate-calories', 'worked-examples', 'how-calories-are-estimated', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.cal-steps');
  await expect(steps).toContainText('Age');
  await expect(steps).toContainText('Sex');
  await expect(steps).toContainText('male');
  await expect(steps).toContainText('female');
  await expect(steps).toContainText('Weight (kg)');
  await expect(steps).toContainText('Height');
  await expect(steps).toContainText('Activity factor');
  await expect(steps).toContainText('Calorie Calculator (TDEE)');
  await expect(steps).toContainText('BMR (Mifflin-St Jeor)');
  await expect(steps).toContainText('TDEE (maintenance)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Health honesty: the rows are formula estimates, not measurements or advice.
  const intro = page.locator('section[aria-labelledby="calculate-calories"]');
  await expect(intro).toContainText('estimate');
  await expect(intro).toContainText('measures nothing');
  await expect(intro).toContainText('not medical advice');

  // Worked examples carry the probe-verified outputs for both sexes and typed factors.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('BMR 1,649 kcal');
  await expect(examples).toContainText('2,267 kcal/day');
  await expect(examples).toContainText('BMR 1,483 kcal');
  await expect(examples).toContainText('2,039 kcal/day');
  await expect(examples).toContainText('1,898 kcal/day');
  await expect(examples).toContainText('2,190 kcal/day');
  await expect(examples).toContainText('2,759 kcal/day');
  await expect(examples).toContainText('170 g');
  await expect(examples).toContainText('166 kcal');

  // Formula section names the Mifflin-St Jeor terms and the activity clamp table.
  const how = page.locator('section[aria-labelledby="how-calories-are-estimated"]');
  await expect(how).toContainText('6.25');
  await expect(how).toContainText('Mifflin-St Jeor');
  await expect(how).toContainText('0.5');
  await expect(how).toContainText('3,133');

  // Visible limits name the clamped blank-field behaviour and the missing floor.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('BMR 16 kcal');
  await expect(limits).toContainText('BMR -150 kcal');
  await expect(limits).toContainText('-650');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.cal-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('149.75');
  await expect(details).toContainText('-11 g');
  await expect(details).toContainText('153 g');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Calorie Calculator (TDEE)', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('calorie-calculator replay through the real controls: fixture cases produce the exact headline and rows', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(ROUTE);
  for (const expected of await loadCases()) {
    await calculateFromLanding(page, expected);
    await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
    expect(await outputRows(page)).toEqual(expectedRows(expected));
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('calorie-calculator defines no refusal: blank fields clamp to 1 instead of erroring, with no floor under the rows', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { age: '', sex: 'male', weight: '', height: '', activity: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('BMR 16 kcal · maintenance ≈ 16 kcal/day.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'kcal / day'],
    ['BMR (Mifflin-St Jeor)', '16'],
    ['TDEE (maintenance)', '16'],
    ['Cutting (−500)', '-484'],
    ['Bulking (+300)', '316'],
    ['Protein viewed as 30% of TDEE', '1 g'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // With Sex female the same cleared fields produce negative rows: no zero floor exists.
  await calculateFromLanding(page, { age: '', sex: 'female', weight: '', height: '', activity: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('BMR -150 kcal · maintenance ≈ -150 kcal/day.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'kcal / day'],
    ['BMR (Mifflin-St Jeor)', '-150'],
    ['TDEE (maintenance)', '-150'],
    ['Cutting (−500)', '-650'],
    ['Bulking (+300)', '150'],
    ['Protein viewed as 30% of TDEE', '-11 g'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('calorie-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for calorie-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/calorie-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cal-section')).toHaveCount(0);
});
