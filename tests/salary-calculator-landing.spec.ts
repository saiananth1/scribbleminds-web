import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, salary-calculator branch)
// breaks an entered annual salary into gross-pay periods:
//   hourly = annual / (hours * 52); weekly = annual / 52;
//   bi-weekly = annual / 26; monthly = annual / 12.
// The 52 is hard-coded: there is no weeks-per-year field and no hourly-rate
// input field. Inputs are floored with Math.max before that arithmetic:
// annual at 0, hours at 1. It has no refusal path: an empty field parses to
// 0 and is then floored, and zero hours divide by 1 * 52 rather than
// erroring. All amounts display as bare two-decimal numbers with no
// currency prefix (money(n, '')), each row divided directly from the
// entered annual salary. The registry defaults are 80000 annual / 40 hours
// (src/tools/suite/registry.ts). Expected outputs below were verified by
// replicating that arithmetic exactly in
// .scratch/salary-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/salary-calculator/';
const ACTION = 'Convert Salary';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(page: Page, values: { annual: string; hours: string }) {
  await page.getByRole('spinbutton', { name: 'Annual salary', exact: true }).fill(values.annual);
  // On the landing stage only the primary Annual salary field shows;
  // Hours per week is a secondary field, so open the workspace first when
  // hidden. This is a live text tool: the landing-stage button already
  // carries the action label, so clicking it runs the conversion directly.
  if (!(await page.getByRole('spinbutton', { name: 'Hours per week', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await expect(page.getByRole('spinbutton', { name: 'Hours per week', exact: true })).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Annual salary', exact: true }).fill(values.annual);
  await page.getByRole('spinbutton', { name: 'Hours per week', exact: true }).fill(values.hours);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('salary-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/salary-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'Hourly ↔ Annual Salary Converter', level: 1 })).toBeVisible();

  for (const id of ['enter-annual-salary-and-weekly-hours', 'worked-examples', 'how-salary-breakdown-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.sc-steps');
  await expect(steps).toContainText('Annual salary');
  await expect(steps).toContainText('Hours per week');
  await expect(steps).toContainText('Convert Salary');
  await expect(steps).toContainText('/hr');
  await expect(steps).toContainText('Hourly');
  await expect(steps).toContainText('Weekly');
  await expect(steps).toContainText('Bi-weekly');
  await expect(steps).toContainText('Monthly');
  await expect(steps).toContainText('Annual');
  await expect(steps).toContainText('Gross Pay');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // fractional-hours case and the hours-only rescaling note.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('38.46/hr');
  await expect(examples).toContainText('1,538.46');
  await expect(examples).toContainText('6,666.67');
  await expect(examples).toContainText('50.00/hr');
  await expect(examples).toContainText('2,000.00');
  await expect(examples).toContainText('8,666.67');
  await expect(examples).toContainText('35.90/hr');
  await expect(examples).toContainText('1,346.15');
  await expect(examples).toContainText('30.5');
  await expect(examples).toContainText('50.44');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.sc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('1,538.46/hr');
  await details.locator('summary').click();
  await expect(details).toContainText('1,153.85');
  await expect(details).toContainText('2,307.69');
  await expect(details).toContainText('0.02');
  await expect(details).toContainText('37.5');
  await expect(details).toContainText('50.44');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Hourly ↔ Annual Salary Converter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('salary-calculator replay with the defaults: 80000 / 40 is 38.46/hr over 2,080 default hours', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('38.46/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '38.46'],
    ['Weekly', '1,538.46'],
    ['Bi-weekly', '3,076.92'],
    ['Monthly', '6,666.67'],
    ['Annual', '80,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('salary-calculator replay: exact division 104000 / 40 is 50.00/hr', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { annual: '104000', hours: '40' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('50.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '50.00'],
    ['Weekly', '2,000.00'],
    ['Bi-weekly', '4,000.00'],
    ['Monthly', '8,666.67'],
    ['Annual', '104,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('salary-calculator replay: non-even division 60000 / 40 displays 28.85/hr with each row divided directly from the annual salary', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { annual: '60000', hours: '40' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('28.85/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '28.85'],
    ['Weekly', '1,153.85'],
    ['Bi-weekly', '2,307.69'],
    ['Monthly', '5,000.00'],
    ['Annual', '60,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('salary-calculator replay: fractional hours 70000 / 37.5 is 35.90/hr while weekly rows ignore the hours entry', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { annual: '70000', hours: '37.5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('35.90/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '35.90'],
    ['Weekly', '1,346.15'],
    ['Bi-weekly', '2,692.31'],
    ['Monthly', '5,833.33'],
    ['Annual', '70,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('salary-calculator defines no refusal: zero, empty or negative hours floor to 1, and zero or negative annual salary floors to 0', async ({ page }) => {
  await page.goto(ROUTE);
  // Zero hours: floored to 1, so the hourly figure equals the weekly row.
  await calculateFromLanding(page, { annual: '80000', hours: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('1,538.46/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '1,538.46'],
    ['Weekly', '1,538.46'],
    ['Bi-weekly', '3,076.92'],
    ['Monthly', '6,666.67'],
    ['Annual', '80,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty hours field reads as 0, then floors to 1 the same way.
  await calculateFromLanding(page, { annual: '80000', hours: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('1,538.46/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '1,538.46'],
    ['Weekly', '1,538.46'],
    ['Bi-weekly', '3,076.92'],
    ['Monthly', '6,666.67'],
    ['Annual', '80,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative hours entry is floored to 1 the same way.
  await calculateFromLanding(page, { annual: '80000', hours: '-5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('1,538.46/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '1,538.46'],
    ['Weekly', '1,538.46'],
    ['Bi-weekly', '3,076.92'],
    ['Monthly', '6,666.67'],
    ['Annual', '80,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty annual salary reads as 0, not as the 80000 starting value.
  await calculateFromLanding(page, { annual: '', hours: '40' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('0.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '0.00'],
    ['Weekly', '0.00'],
    ['Bi-weekly', '0.00'],
    ['Monthly', '0.00'],
    ['Annual', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative annual salary is floored to 0 in the same way.
  await calculateFromLanding(page, { annual: '-5000', hours: '40' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('0.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '0.00'],
    ['Weekly', '0.00'],
    ['Bi-weekly', '0.00'],
    ['Monthly', '0.00'],
    ['Annual', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A genuine zero annual salary also shows 0.00 in every row.
  await calculateFromLanding(page, { annual: '0', hours: '40' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('0.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '0.00'],
    ['Weekly', '0.00'],
    ['Bi-weekly', '0.00'],
    ['Monthly', '0.00'],
    ['Annual', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // All empty: annual reads as 0 and hours floor to 1.
  await calculateFromLanding(page, { annual: '', hours: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('0.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Period', 'Gross Pay'],
    ['Hourly', '0.00'],
    ['Weekly', '0.00'],
    ['Bi-weekly', '0.00'],
    ['Monthly', '0.00'],
    ['Annual', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('salary-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for salary-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/salary-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sc-section')).toHaveCount(0);
});
