import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}


// The calculator has no reference-date field: it always counts up to the current
// date (UTC components, src/tools/suite/calc-suite.ts age-calculator branch).
// The replay tests therefore freeze the page clock at noon UTC on a stated date
// and assert the exact outputs that date produces for a fixed birth date.
// Those outputs were verified by replicating the code arithmetic in
// .scratch/age-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/age-calculator/';

async function calculateFromLanding(page: Page, birthDate: string) {
  await page.getByLabel('Date of birth').fill(birthDate);
  // Live text tools run directly on the landing stage: one click calculates.
  await page.getByRole('button', { name: 'Calculate Age', exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('age-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/age-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'Age Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-age', 'worked-examples', 'how-age-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.ac-steps');
  await expect(steps).toContainText('Date of birth');
  await expect(steps).toContainText('Calculate Age');
  await expect(steps).toContainText('Exact Age');
  await expect(steps).toContainText('Total Days');
  await expect(steps).toContainText('Total Weeks');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified outputs, including the leap-day case.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('15 March 1990');
  await expect(examples).toContainText('36 years, 2 months, 5 days');
  await expect(examples).toContainText('13,215');
  await expect(examples).toContainText('19 years, 3 months, 23 days');
  await expect(examples).toContainText('7,055');
  await expect(examples).toContainText('29 February 2000');
  await expect(examples).toContainText('26 years, 0 months, 0 days');
  await expect(examples).toContainText('9,497');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.ac-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('Select a valid birth date.');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Age Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('age-calculator replay with today frozen at 2026-05-20: 1990-03-15 is 36y 2m 5d', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '1990-03-15');
  await expect(page.locator('[data-wb-meta]')).toHaveText('36 years, 2 months, 5 days');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Exact Age', '36y 2m 5d'],
    ['Total Days', '13,215'],
    ['Total Weeks', '1,887'],
  ]);
});

test('age-calculator replay with today frozen at 2026-03-10: birthday not yet reached borrows a month', async ({ page }) => {
  await installFrozenClock(page, '2026-03-10T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2006-11-15');
  await expect(page.locator('[data-wb-meta]')).toHaveText('19 years, 3 months, 23 days');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Exact Age', '19y 3m 23d'],
    ['Total Days', '7,055'],
    ['Total Weeks', '1,007'],
  ]);
});

test('age-calculator replay with today frozen in a non-leap year: 2000-02-29 completes a year on 1 March', async ({ page }) => {
  await installFrozenClock(page, '2026-03-01T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2000-02-29');
  await expect(page.locator('[data-wb-meta]')).toHaveText('26 years, 0 months, 0 days');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Exact Age', '26y 0m 0d'],
    ['Total Days', '9,497'],
    ['Total Weeks', '1,356'],
  ]);

  // One day earlier the same birth date still reads a day short of 26 years.
  await page.clock.setSystemTime(new Date('2026-02-28T12:00:00Z'));
  await page.getByLabel('Date of birth').fill('2000-02-29');
  await page.getByRole('button', { name: 'Calculate Age', exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('25 years, 11 months, 30 days');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Exact Age', '25y 11m 30d'],
    ['Total Days', '9,496'],
    ['Total Weeks', '1,356'],
  ]);
});

test('age-calculator refuses an empty birth date with the published message', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, '');
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Select a valid birth date.');
});

test('age-calculator defines no future-date refusal: a birth date one day ahead yields negative years', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2026-05-21');
  await expect(page.locator('[data-wb-meta]')).toHaveText('-1 years, 11 months, 29 days');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Exact Age', '-1y 11m 29d'],
    ['Total Days', '-1'],
    ['Total Weeks', '-1'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('age-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for age-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/age-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ac-section')).toHaveCount(0);
});
