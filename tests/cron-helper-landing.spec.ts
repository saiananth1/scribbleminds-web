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

// The processor (src/tools/suite/dev-suite.ts, cron-helper branch at lines
// 261-274) only splits the input into five fields and returns a meta line
// plus a Field / Expression / Meaning table. It reads no clock, computes no
// next runs and applies no day-of-month/day-of-week combination rule, so
// freezing the page clock cannot change any output; the replay below freezes
// it anyway and re-checks two cases at a second instant to prove the
// outputs are identical. Every expected meta line and table comes from
// tests/fixtures/examples/cron-helper/cases.json, written by replicating
// that branch in .scratch/cron-helper-probe/probe.mjs. The one
// processor-only case (live:false — tab-separated fields, which the
// single-line field is not asked to replay) is documented there, not
// replayed here.
const ROUTE = '/developer-tools/cron-helper/';
const ACTION = 'Explain Cron';
const TITLE = 'Cron Expression Parser';
const ERROR_TEXT = 'Enter a 5-field cron expression (minute hour day month weekday).';
const casesFile = fileURLToPath(new URL('./fixtures/examples/cron-helper/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface CronInput {
  input: string;
}

interface CronExpected {
  meta: string;
  rows: string[][];
}

interface CronCase {
  name: string;
  input: CronInput;
  expected: CronExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<CronCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: CronCase[] };
  return book.cases;
}

function byName(cases: CronCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. The tool has a
// single primary text field, so it is expected to show on the landing stage
// directly; the visibility guard only fires if the stage ever hides it
// until the first Explain Cron click.
const expressionField = (page: Page) => page.getByRole('textbox', { name: /5-field cron expression/ });
const explainButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function explain(page: Page, input: CronInput) {
  if (!(await expressionField(page).isVisible())) {
    await explainButton(page).click();
    await expect(expressionField(page)).toBeVisible();
  }
  await expressionField(page).fill(input.input);
  await explainButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactBreakdown(page: Page, entry: CronCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('cron-helper landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'every 15 minutes',
    'weekday 9am',
    'registry example business hours',
    'dom and dow both restricted',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/cron-helper\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['parse-the-expression', 'worked-examples', 'how-each-field-is-read', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.ch-steps');
  await expect(steps).toContainText('5-field cron expression');
  await expect(steps).toContainText('Explain Cron');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified meta lines exactly.
  const snippets = await page.locator('.ch-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expected!.meta));

  // Field-reading rows state the verified wording and pass-through rules.
  const howRead = page.locator('section[aria-labelledby="how-each-field-is-read"]');
  await expect(howRead).toContainText('Every 15');
  await expect(howRead).toContainText('9-17/2');
  await expect(howRead).toContainText('MON-FRI');
  await expect(howRead).toContainText('listed, never combined');
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(ERROR_TEXT);
  await expect(limits).toContainText('99 25 32 13 7');
  await expect(limits).toContainText('not range-checked');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.ch-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('field.slice(2)');
  expect(detailsText).toContain('reads no clock');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('cron-helper replay under a frozen clock: every field shape produces the exact breakdown', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const live = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  for (const entry of live) {
    await explain(page, entry.input);
    await expectExactBreakdown(page, entry);
  }

  // The branch reads no clock, so moving the frozen instant years ahead
  // must reproduce byte-identical output for the same expressions.
  await page.clock.setSystemTime(new Date('2030-12-31T23:59:59Z'));
  for (const name of ['every 15 minutes', 'dom and dow both restricted']) {
    const entry = cases.get(name)!;
    await explain(page, entry.input);
    await expectExactBreakdown(page, entry);
  }

  expect(uploads).toEqual([]);
});

test('cron-helper refuses anything but exactly five fields with the exact error', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of ['four fields refused', 'six fields refused', 'empty input refused', 'whitespace only refused', 'nickname refused']) {
    const entry = cases.get(name)!;
    await explain(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
  }
});

test('cron-helper landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for cron-helper stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/cron-helper/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ch-section')).toHaveCount(0);
});
