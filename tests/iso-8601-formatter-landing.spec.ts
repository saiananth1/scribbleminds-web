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

// The processor (src/tools/suite/calc-suite.ts, iso-8601-formatter branch
// at lines 792-803) reads the single text field `input` labelled
// "Date string or Unix timestamp" with action "Format Date"
// (src/tools/suite/registry.ts lines 3608-3619). It trims the value, then:
// exactly 10 digits are read as Unix seconds (x1000), exactly 13 digits as
// milliseconds (as-is), and everything else goes to new Date(raw). An
// unparseable result is refused with "Enter a valid date string or Unix
// timestamp.". It returns meta = d.toISOString() and rows ISO 8601 UTC
// (toISOString), Date only (first 10 chars), RFC 2822 (toUTCString, GMT
// suffix) and Relative (Intl relative phrasing against Date.now()). An
// empty field never reaches the parser: line 793 falls back to
// new Date().toISOString(), so empty formats the current moment.
//
// Every expected meta and row below comes from
// tests/fixtures/examples/iso-8601-formatter/cases.json, written by
// replicating that branch in .scratch/iso-8601-formatter-probe/probe.mjs
// under TZ=UTC with the clock frozen at the fixture's frozenNow. The spec
// installs that same instant via page.clock, which also pins the
// Relative row; the frozen instant sits hours away from every day-rounding
// boundary in the live cases, so the clock's real-time advance cannot flip
// a row. Cases marked live:false in the fixture are probe-only: the bare
// "0", negative and 11-digit numbers fall through to the engine date
// parser, the zone-less datetime is read as local time, and the empty
// input reads the advancing clock. The empty case is asserted
// structurally in its own test instead. Every live case carries an
// explicit zone (Z, a numeric offset, a date-only string, or digits), so
// the exact ISO and RFC 2822 strings are timezone-independent.
const ROUTE = '/utilities-tools/iso-8601-formatter/';
const TITLE = 'ISO 8601 & RFC 2822 Date Formatter';
const FIELD_LABEL = 'Date string or Unix timestamp';
const ERROR_TEXT = 'Enter a valid date string or Unix timestamp.';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/iso-8601-formatter/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface IsoExpected {
  meta: string;
  rows: string[][];
}

interface IsoCase {
  name: string;
  input: string;
  expected: IsoExpected | null;
  error: string | null;
  live: boolean;
  note: string | null;
}

interface CasesBook {
  frozenNow: string;
  cases: IsoCase[];
}

async function loadCases(): Promise<CasesBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CasesBook;
}

function byName(cases: IsoCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// The single text field is the primary (landing-stage) field, so fill it
// by its exact label and run via [data-wb-run], the workbench submit
// selector (the action name "Format Date" is also quoted in the guide
// steps, so the attribute selector avoids ambiguity).
async function formatDate(page: Page, input: string) {
  await page.getByRole('textbox', { name: FIELD_LABEL, exact: true }).fill(input);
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

// One atomic read of meta plus rows, for the empty-input case where the
// advancing frozen clock means two separate reads could straddle a rerun.
async function outputSnapshot(page: Page): Promise<{ meta: string | null; rows: string[][] }> {
  return page.evaluate(() => {
    const meta = document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null;
    const rows = [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) =>
      [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? ''),
    );
    return { meta, rows };
  });
}

async function expectExactIso(page: Page, entry: IsoCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('iso-8601-formatter landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);
  expect(cases.get('ten-digit seconds timestamp 1715779200')!.expected!.meta).toBe(
    '2024-05-15T13:20:00.000Z',
  );

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/iso-8601-formatter\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['format-a-date', 'worked-examples', 'how-the-input-is-read', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real field, action and output rows; there is no
  // example download and no Unix timestamp row to promise.
  const steps = page.locator('section[aria-labelledby="format-a-date"] .iso-steps');
  await expect(steps).toContainText(FIELD_LABEL);
  await expect(steps).toContainText('Format Date');
  await expect(steps).toContainText('ISO 8601 UTC');
  await expect(steps).toContainText('Date only');
  await expect(steps).toContainText('RFC 2822');
  await expect(steps).toContainText('Relative');
  await expect(steps).toContainText('Wed, 15 May 2024 13:20:00 GMT');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verbatim outputs: the ten-digit
  // seconds value, the same instant as thirteen-digit milliseconds, and
  // the +05:30 offset shifted back to UTC.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('1715779200');
  await expect(examples).toContainText('2024-05-15T13:20:00.000Z');
  await expect(examples).toContainText('Date only: 2024-05-15');
  await expect(examples).toContainText('Wed, 15 May 2024 13:20:00 GMT');
  await expect(examples).toContainText('1715779200000');
  await expect(examples).toContainText('2024-02-29T12:34:56+05:30');
  await expect(examples).toContainText('2024-02-29T07:04:56.000Z');
  await expect(examples).toContainText('Thu, 29 Feb 2024 07:04:56 GMT');
  await expect(examples).toContainText('2024-02-29T00:00:00.000Z');

  // The how section states the exact-length detection and the local-time
  // reading of zone-less datetimes.
  const how = page.locator('section[aria-labelledby="how-the-input-is-read"]');
  await expect(how).toContainText('exactly ten digits');
  await expect(how).toContainText('exactly thirteen digits');
  await expect(how).toContainText('midnight UTC');
  await expect(how).toContainText('read as local');

  // Limits quote the verbatim refusal and the coded fall-through cases.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(ERROR_TEXT);
  await expect(limits).toContainText('not-a-date');
  await expect(limits).toContainText('0000000000');
  await expect(limits).toContainText('2024-02-29T12:00:00');

  // Technical detail stays in a closed disclosure until opened, and
  // carries the wrong-unit check and the zone-less shift.
  const details = page.locator('section[aria-labelledby="limits-and-errors"] .iso-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('1970-01-20T20:36:19.200Z');
  await expect(details).toContainText('year 56340');
  await expect(details).toContainText('17:00:00 UTC');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('iso-8601-formatter replay under a frozen clock: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const book = await loadCases();
  const liveCases = book.cases.filter((entry) => entry.live && entry.expected !== null);

  await installFrozenClock(page, book.frozenNow);
  await page.goto(ROUTE);
  for (const entry of liveCases) {
    await formatDate(page, entry.input);
    await expectExactIso(page, entry);
  }
});

test('iso-8601-formatter refuses garbage and whitespace-only input with the verbatim alert message', async ({ page }) => {
  test.setTimeout(240_000);
  const book = await loadCases();
  const cases = byName(book.cases);
  const errorCases = book.cases.filter((entry) => entry.live && entry.error !== null);

  await installFrozenClock(page, book.frozenNow);
  await page.goto(ROUTE);
  // One successful run first, so the error assertions run against a
  // workspace that has already rendered output once.
  await formatDate(page, '1715779200');
  await expectExactIso(page, cases.get('ten-digit seconds timestamp 1715779200')!);

  for (const entry of errorCases) {
    await formatDate(page, entry.input);
    const alert = page.getByRole('alert');
    await expect
      .poll(async () => alert.textContent(), { timeout: 20_000 })
      .toBe(entry.error!);
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(entry.error!);
  }
});

test('iso-8601-formatter empty input formats the current moment (structural: ISO shape, today, relative now)', async ({ page }) => {
  test.setTimeout(120_000);
  const book = await loadCases();

  await installFrozenClock(page, book.frozenNow);
  await page.goto(ROUTE);
  // The empty fallback reads the advancing frozen clock, so no exact
  // timestamp can be asserted: only the ISO shape, the rows derived from
  // that same meta string, and a Relative row of "now" (both clock reads
  // happen inside one processor call, well under a second apart).
  await formatDate(page, '');
  await expect.poll(
    async () => {
      const snap = await outputSnapshot(page);
      if (!snap.meta || snap.rows.length !== 4) return false;
      return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(snap.meta)
        && snap.rows[0]![0] === 'ISO 8601 UTC'
        && snap.rows[0]![1] === snap.meta
        && snap.rows[1]![0] === 'Date only'
        && snap.rows[1]![1] === snap.meta.slice(0, 10)
        && snap.rows[2]![0] === 'RFC 2822'
        && snap.rows[3]![0] === 'Relative'
        && snap.rows[3]![1] === 'now';
    },
    { timeout: 20_000 },
  ).toBe(true);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('iso-8601-formatter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for iso-8601-formatter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/iso-8601-formatter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.iso-section')).toHaveCount(0);
});
