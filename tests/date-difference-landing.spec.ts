import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}

// The date-difference branch (src/tools/suite/calc-suite.ts) reads no current
// date: both fields are parsed at midnight UTC, silently sorted earlier-first,
// and Calendar days is Math.round(msGap / 86,400,000) while the working/weekend
// rows count the inclusive dates. The frozen clock below therefore only pins
// the stage timers; every expected row comes from
// tests/fixtures/examples/date-difference/cases.json, replicated in
// .scratch/date-difference-probe/probe.mjs (run under TZ=UTC; the explicit Z
// suffix makes the same cases identical under other time zones).
const ROUTE = '/utilities-tools/date-difference/';
const ACTION = 'Compare Dates';
const ERROR_TEXT = 'Select valid start and end dates.';
const casesFile = fileURLToPath(new URL('./fixtures/examples/date-difference/cases.json', import.meta.url));

interface DdCase {
  name: string;
  start: string;
  end: string;
  meta: string | null;
  rows: string[][] | null;
  error: string | null;
}

async function loadCases(): Promise<DdCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: DdCase[] };
  return book.cases;
}

function byName(cases: DdCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Both date fields are primary (landing-stage) fields, but guard anyway: if
// the End date field is hidden, the first Compare Dates click opens the
// workspace stage that reveals it. Locators use the name/type attributes,
// matching the rendered inputs rather than the guide prose.
const startInput = (page: Page) => page.locator('input[name="start"][type="date"]');
const endInput = (page: Page) => page.locator('input[name="end"][type="date"]');
const compareButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function compare(page: Page, entry: DdCase) {
  await startInput(page).fill(entry.start);
  if (!(await endInput(page).isVisible())) {
    await compareButton(page).click();
    await expect(endInput(page)).toBeVisible();
    await startInput(page).fill(entry.start);
  }
  await endInput(page).fill(entry.end);
  await compareButton(page).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectCase(page: Page, entry: DdCase) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta ?? '');
  expect(await outputRows(page)).toEqual(entry.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('date-difference landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/date-difference\/$/);
  await expect(page.getByRole('heading', { name: 'Date Difference Calculator', level: 1 })).toBeVisible();

  for (const id of ['compare-dates', 'worked-examples', 'how-days-are-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and output rows; there is no example download.
  const steps = page.locator('.dd-steps');
  await expect(steps).toContainText('Start date');
  await expect(steps).toContainText('End date');
  await expect(steps).toContainText('Compare Dates');
  await expect(steps).toContainText('Calendar days');
  await expect(steps).toContainText('Working days (Mon–Fri, inclusive)');
  await expect(steps).toContainText('Weekend days');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified outputs.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Monday 6 January 2025');
  await expect(examples).toContainText('14 calendar day(s) · 11 weekday(s)');
  await expect(examples).toContainText('2.00 weeks');
  await expect(examples).toContainText('28 February 2024');
  await expect(examples).toContainText('29 February 2024');
  await expect(examples).toContainText('16 March 2026');
  await expect(examples).toContainText('0 calendar day(s) · 1 weekday(s)');

  // The counting method is stated in words, with technical detail closed away.
  await expect(page.locator('section[aria-labelledby="how-days-are-counted"]')).toContainText('midnight UTC');
  const details = page.locator('.dd-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText(ERROR_TEXT);

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Date Difference Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('date-difference replay under a frozen clock: 2025-01-06 to 2025-01-20 is 14 calendar days, 11 working, 4 weekend', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const entry = cases.get('two-week sprint Monday to Monday')!;
  await compare(page, entry);
  await expectCase(page, entry);
});

test('date-difference reversed fields are silently swapped: identical rows, no negative count', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const entry = cases.get('reversed fields give the same rows')!;
  await compare(page, entry);
  await expectCase(page, entry);
  expect(entry.rows).toEqual(cases.get('two-week sprint Monday to Monday')!.rows);
});

test('date-difference replay: leap February 2024 spans 2 calendar days where 2023 spans 1', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const leap = cases.get('leap February 28 to March 1 in 2024')!;
  await compare(page, leap);
  await expectCase(page, leap);

  const plain = cases.get('non-leap February 28 to March 1 in 2023')!;
  await compare(page, plain);
  await expectCase(page, plain);
});

test('date-difference replay: the same date twice is 0 calendar days but still one inclusive named date', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const monday = cases.get('same Monday twice')!;
  await compare(page, monday);
  await expectCase(page, monday);

  const saturday = cases.get('same Saturday twice')!;
  await compare(page, saturday);
  await expectCase(page, saturday);
});

test('date-difference replay: whole-year spans count the leap day (366 in 2024, 365 in 2023)', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const leap = cases.get('leap year span 2024')!;
  await compare(page, leap);
  await expectCase(page, leap);

  const plain = cases.get('non-leap year span 2023')!;
  await compare(page, plain);
  await expectCase(page, plain);
});

test('date-difference replay: US daylight-saving transition weekends still read 2 calendar days', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const spring = cases.get('US daylight-saving spring-forward weekend 2026')!;
  await compare(page, spring);
  await expectCase(page, spring);

  const fall = cases.get('US daylight-saving fall-back weekend 2026')!;
  await compare(page, fall);
  await expectCase(page, fall);
});

test('date-difference refuses an empty end date with the published message', async ({ page }) => {
  const cases = byName(await loadCases());
  await page.goto(ROUTE);
  await compare(page, cases.get('empty end date')!);
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
});

test('date-difference refuses an empty start date with the published message', async ({ page }) => {
  const cases = byName(await loadCases());
  await page.goto(ROUTE);
  await compare(page, cases.get('empty start date')!);
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
});

test('date-difference landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for date-difference stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/date-difference/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dd-section')).toHaveCount(0);
});
