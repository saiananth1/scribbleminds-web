import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

// The duration-calculator branch (src/tools/suite/calc-extras.ts) reads no
// current time: both text fields are trimmed and passed to Date.parse, the
// absolute millisecond gap is floored to whole seconds, then split into
// 86,400-second days and h/m/s remainders. The frozen clock below therefore
// only pins the stage timers. Every duration number comes from
// tests/fixtures/examples/duration-calculator/cases.json, replicated in
// .scratch/duration-calculator-probe/probe.mjs (run under TZ=UTC;
// offset-less inputs parse in the running timezone, while the explicit
// Z/offset cases are identical in any timezone).
// The Start and End rows are the processor's toLocaleString() rendering of
// the parsed instants, so their expected text is computed in the page from
// the same instants; every duration row and the meta line are asserted
// exactly as stored in the fixture.
const ROUTE = '/utilities-tools/duration-calculator/';
const ACTION = 'Duration Calculator';
const ERROR_TEXT = 'Enter both start and end date/times.';
const casesFile = fileURLToPath(new URL('./fixtures/examples/duration-calculator/cases.json', import.meta.url));

interface DurationCase {
  name: string;
  start: string;
  end: string;
  meta: string | null;
  days: string | null;
  hoursTotal: string | null;
  minutesTotal: string | null;
  secondsTotal: string | null;
  error: string | null;
}

async function loadCases(): Promise<DurationCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: DurationCase[] };
  return book.cases;
}

function byName(cases: DurationCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Both fields are primary (landing-stage) text fields (registry labels
// Start / End, no initial values), but guard anyway: if the End field is
// hidden, the first Duration Calculator click opens the workspace stage
// that reveals it. Locators use the name/type attributes, matching the
// rendered text inputs rather than the guide prose.
const startInput = (page: Page) => page.locator('input[name="start"][type="text"]');
const endInput = (page: Page) => page.locator('input[name="end"][type="text"]');
const calculateButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function calculate(page: Page, entry: DurationCase) {
  await startInput(page).fill(entry.start);
  if (!(await endInput(page).isVisible())) {
    await calculateButton(page).click();
    await expect(endInput(page)).toBeVisible();
    await startInput(page).fill(entry.start);
  }
  await endInput(page).fill(entry.end);
  await calculateButton(page).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectedRows(page: Page, entry: DurationCase) {
  const [startText, endText] = await page.evaluate(([start, end]: string[]) => [
    new Date(Date.parse(start)).toLocaleString(),
    new Date(Date.parse(end)).toLocaleString(),
  ], [entry.start, entry.end]);
  return [
    ['Metric', 'Value'],
    ['Start', startText],
    ['End', endText],
    ['Days', entry.days ?? ''],
    ['Hours (total)', entry.hoursTotal ?? ''],
    ['Minutes (total)', entry.minutesTotal ?? ''],
    ['Seconds (total)', entry.secondsTotal ?? ''],
  ];
}

async function expectCase(page: Page, entry: DurationCase) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta ?? '');
  // Poll rows too: consecutive cases can share a meta shape while rows lag a render.
  const expected = await expectedRows(page, entry);
  await expect.poll(async () => outputRows(page)).toEqual(expected);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('duration-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/duration-calculator/');
});

test('duration-calculator replay under a frozen clock: two days, 6h 30m 30s from 2026-06-10 to 2026-06-12', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const entry = cases.get('multi-day span with seconds')!;
  await calculate(page, entry);
  await expectCase(page, entry);
});

test('duration-calculator replay: crossing midnight reads 45 minutes, and 56.50 decimal hours shows as 56.5', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const midnight = cases.get('crossing midnight 45 minutes')!;
  await calculate(page, midnight);
  await expectCase(page, midnight);

  const twoDays = cases.get('two days and eight and a half hours')!;
  await calculate(page, twoDays);
  await expectCase(page, twoDays);
});

test('duration-calculator reversed fields give the same duration numbers with Start and End rows as entered', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  const reversed = cases.get('reversed fields give the same duration numbers')!;
  await calculate(page, reversed);
  await expectCase(page, reversed);

  const forward = cases.get('multi-day span with seconds')!;
  expect(reversed.meta).toBe(forward.meta);
  expect([reversed.days, reversed.hoursTotal, reversed.minutesTotal, reversed.secondsTotal])
    .toEqual([forward.days, forward.hoursTotal, forward.minutesTotal, forward.secondsTotal]);
  // The echoed rows keep the entered order: Start row is the later date here.
  const rows = await outputRows(page);
  expect(rows[1][0]).toBe('Start');
  expect(rows[2][0]).toBe('End');
  expect(rows[1][1]).not.toBe(rows[2][1]);
});

test('duration-calculator replay: milliseconds are dropped and the same instant twice reads zero', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  for (const name of [
    'same instant twice',
    'milliseconds dropped 0.8 seconds reads zero',
    'milliseconds dropped 1.9 seconds reads one',
    '30 seconds rounds decimal hours to 0.01',
  ]) {
    const entry = cases.get(name)!;
    await calculate(page, entry);
    await expectCase(page, entry);
  }
});

test('duration-calculator replay: whole year, date-only fields and explicit offsets', async ({ page }) => {
  const cases = byName(await loadCases());
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  for (const name of [
    'one whole non-leap year groups decimal hours only',
    'date only fields',
    'same instant written with two offsets',
    'explicit offsets around a clock change count elapsed time',
  ]) {
    const entry = cases.get(name)!;
    await calculate(page, entry);
    await expectCase(page, entry);
  }
});

test('duration-calculator refuses an empty end field with the published message', async ({ page }) => {
  const cases = byName(await loadCases());
  await page.goto(ROUTE);
  await calculate(page, cases.get('empty end')!);
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
});

test('duration-calculator refuses an empty start field with the published message', async ({ page }) => {
  const cases = byName(await loadCases());
  await page.goto(ROUTE);
  await calculate(page, cases.get('empty start')!);
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
});

test('duration-calculator refuses duration-looking text instead of adding it', async ({ page }) => {
  const cases = byName(await loadCases());
  await page.goto(ROUTE);
  await calculate(page, cases.get('duration-looking text is refused')!);
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
});

test('duration-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for duration-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/duration-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dur-section')).toHaveCount(0);
});
