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

// The processor (src/tools/suite/calc-suite.ts, week-number branch at
// lines 778-790) reads the single date field `date` labelled
// "Calendar date" with action "Check Week Number"
// (src/tools/suite/registry.ts lines 3597-3607). It parses YYYY-MM-DD
// as UTC, shifts to the Thursday of the same week (getUTCDay() || 7,
// then +4 - dayNum), counts whole weeks from 1 January of that
// Thursday's year, and counts day-of-year from 1 January of the
// calendar year. It returns the meta line
// `ISO Week ${week} · Day ${dayOfYear} of ${calendarYear}` (plain,
// unpadded week; calendar year, never the ISO week-year) plus rows
// ISO Week / Day of Year / Weekday (long en-US name in UTC). An empty
// field falls back to today's UTC date; an unparsable value throws
// "Enter a valid date." — unreachable through the native date picker,
// which only yields a valid date or empty, so that message is quoted
// in the guide only. Every expected meta and row below comes from
// tests/fixtures/examples/week-number/cases.json, written by
// replicating that branch verbatim in
// .scratch/week-number-probe/probe.mjs and cross-checking against an
// independent Thursday-rule implementation. The empty case is live
// under the frozen clock (2026-05-20), matching the probe's
// frozenToday.
const ROUTE = '/utilities-tools/week-number/';
const TITLE = 'ISO Week Number & Day-of-Year Lookup';
const FIELD_LABEL = 'Calendar date';
const FROZEN_NOW = '2026-05-20T12:00:00Z';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/week-number/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface WeekNumberExpected {
  meta: string;
  rows: string[][];
}

interface WeekNumberCase {
  name: string;
  date: string;
  frozenToday?: string;
  isoWeekYear: number;
  isoLabel: string;
  expected: WeekNumberExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<WeekNumberCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: WeekNumberCase[] };
  return book.cases;
}

function byName(cases: WeekNumberCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// The single date field is the primary (landing-stage) field and
// renders as input[type=date], so fill it by its exact label with a
// YYYY-MM-DD value and run via [data-wb-run], the workbench submit
// selector (the action name "Check Week Number" is also quoted in the
// guide steps, so the attribute selector avoids ambiguity).
async function calculate(page: Page, date: string) {
  await page.getByLabel(FIELD_LABEL, { exact: true }).fill(date);
  await page.locator('[data-wb-run]').click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactWeek(page: Page, entry: WeekNumberCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('week-number landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  // The boundary flag, pinned in the fixture: 2021-01-01 is ISO
  // 2020-W53, but the tool prints plain 53 with the calendar year 2021.
  const jan2021 = cases.get('2021-01-01 belongs to ISO 2020 week 53')!;
  expect(jan2021.isoWeekYear).toBe(2020);
  expect(jan2021.isoLabel).toBe('2020-W53');
  expect(jan2021.expected!.meta).toBe('ISO Week 53 · Day 1 of 2021');
  const dec2019 = cases.get('2019-12-30 belongs to ISO 2020 week 1')!;
  expect(dec2019.isoWeekYear).toBe(2020);
  expect(dec2019.expected!.meta).toBe('ISO Week 1 · Day 364 of 2019');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/week-number\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['pick-a-date', 'worked-examples', 'how-the-week-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real field, action, meta line and row labels; there
  // is no example download.
  const steps = page.locator('section[aria-labelledby="pick-a-date"] .wn-steps');
  await expect(steps).toContainText(FIELD_LABEL);
  await expect(steps).toContainText('Check Week Number');
  await expect(steps).toContainText('ISO Week 53 · Day 1 of 2021');
  await expect(steps).toContainText('ISO Week');
  await expect(steps).toContainText('Day of Year');
  await expect(steps).toContainText('Weekday');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // two ISO week-year boundaries the tool itself does not print.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('2021-01-01');
  await expect(examples).toContainText('2020-W53');
  await expect(examples).toContainText('ISO Week 53 · Day 1 of 2021');
  await expect(examples).toContainText('Friday');
  await expect(examples).toContainText('2020-W01');
  await expect(examples).toContainText('ISO Week 1 · Day 364 of 2019');
  await expect(examples).toContainText('Monday');
  await expect(examples).toContainText('ISO Week 53 · Day 366 of 2020');
  await expect(examples).toContainText('ISO Week 9 · Day 60 of 2024');
  await expect(examples).toContainText('Thursday');
  await expect(examples).toContainText('ISO Week 25 · Day 166 of 2026');

  // The how section states the Thursday rule in words.
  const how = page.locator('section[aria-labelledby="how-the-week-is-counted"]');
  await expect(how).toContainText('first Thursday');
  await expect(how).toContainText('4 January');
  await expect(how).toContainText('day 60');

  // Limits: the empty-field today fallback is stated in the open rows;
  // the verbatim invalid-date refusal stays in the closed disclosure.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('today');
  await expect(limits).toContainText('ISO week-year is not printed');
  const details = page.locator('section[aria-labelledby="limits-and-errors"] .wn-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('Enter a valid date.');
  await expect(details).toContainText('ISO Week 9 · Day 60 of 2024');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('week-number replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await installFrozenClock(page, FROZEN_NOW);
  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.date);
    await expectExactWeek(page, entry);
  }
});

test('week-number replay: empty date falls back to today under the frozen clock', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());
  const entry = cases.get('empty date uses today (frozen 2026-05-20)')!;
  expect(entry.date).toBe('');
  expect(entry.frozenToday).toBe('2026-05-20');

  await installFrozenClock(page, FROZEN_NOW);
  await page.goto(ROUTE);
  await calculate(page, entry.date);
  await expectExactWeek(page, entry);
});

test('week-number landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for week-number stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/week-number/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wn-section')).toHaveCount(0);
});
