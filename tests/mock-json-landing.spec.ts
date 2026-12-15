import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// mock-json is a jelly workbench tool (suite 'developer', registry line
// 3947): its only field is the number field `count`, starting at 5, with no
// seed field. The processor (src/tools/suite/dev-extras.ts mock-json
// branch, lines 548-560) contains no Math.random and no seededRandom: every
// field is a fixed formula of the record index i — id i+1, name "User "
// plus the same number, email at example.com, active true unless the record
// is every third, score 50 + ((i * 37) % 50) in 50..99, and created_at the
// run's UTC date minus i days as YYYY-MM-DD. The same count on the same UTC
// day is therefore byte-identical; on a later UTC day only created_at
// changes. Count is Math.max(1, Math.min(200, Math.round(num('count', 5))))
// with num falling back to 5 for a non-finite value (lines 96-99).
// Output is JSON.stringify(rows, null, 2) with no trailing newline, meta
// `Generated <clamped count> mock record(s).`, and no downloads field. A
// 200-record run exceeds the 600-line on-screen preview, so the clamped-to-
// 200 cases are checked live by meta only. This branch does not use the
// seeded mockRows generator in data-extras.ts. Exact frozen expectations
// and clamp cases come from tests/fixtures/examples/mock-json/cases.json,
// written by replicating the branch verbatim in
// .scratch/mock-json-probe/probe.mjs; the live exact expectations below are
// recomputed from the current UTC date with the same formulas and pinned
// to those frozen texts.
const ROUTE = '/developer-tools/mock-json/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/mock-json/cases.json', import.meta.url));

const BANNED_PHRASES =
  /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|locally/i;

interface MockCase {
  name: string;
  input: { count: string };
  expectedCount: number;
  meta: string;
  live: boolean;
  liveMode?: string;
}

interface ExactFrozenCase {
  name: string;
  input: { count: string };
  expectedCount: number;
  expectedText: string;
  meta: string;
}

interface CaseBook {
  frozenNowIso: string;
  frozenNowDate: string;
  workedExample: {
    marked: string;
    name: string;
    input: { count: string };
    expectedCount: number;
    text: string;
    meta: string;
  };
  exactFrozenCases: ExactFrozenCase[];
  cases: MockCase[];
  schema: {
    keys: string[];
    scoreRange: [number, number];
    activePattern: boolean[];
  };
}

async function loadBook(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName<T extends { name: string }>(cases: T[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const countField = (page: Page) => page.getByRole('spinbutton', { name: 'Count', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// The recomputation used for live exact assertions. It is pinned to the
// hand-derived frozen texts in the first test below, so this cannot drift
// into a self-consistent rewrite of the branch.
function expectedText(count: number, nowMs: number): string {
  const rows = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `User ${i + 1}`,
    email: `user${i + 1}@example.com`,
    active: i % 3 !== 2,
    score: Math.round(50 + ((i * 37) % 50)),
    created_at: new Date(nowMs - i * 86_400_000).toISOString().slice(0, 10),
  }));
  return JSON.stringify(rows, null, 2);
}

// Raw textContent, not toContainText: the two-space pretty print and the
// absence of a trailing newline are part of the expected output.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

// Count is the sole, primary field, so it shows on the landing stage; guard
// anyway so a hidden field can never make the fill silently fail.
async function generate(page: Page, entry: MockCase): Promise<string> {
  if (!(await countField(page).isVisible())) {
    await runButton(page).click();
    await expect(countField(page)).toBeVisible();
  }
  await countField(page).fill(entry.input.count);
  const nowMs = Date.now();
  await runButton(page).click();
  return expectedText(entry.expectedCount, nowMs);
}

async function expectExact(page: Page, entry: MockCase, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('mock-json landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadBook();
  const frozen = byName(book.exactFrozenCases);

  // Pin the live recomputation to the hand-derived frozen texts.
  const frozenMs = Date.parse(book.frozenNowIso);
  expect(expectedText(frozen.get('count 3 frozen exact')!.expectedCount, frozenMs)).toBe(
    frozen.get('count 3 frozen exact')!.expectedText,
  );
  expect(expectedText(frozen.get('count 5 frozen exact')!.expectedCount, frozenMs)).toBe(
    frozen.get('count 5 frozen exact')!.expectedText,
  );

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/mock-json\/$/);
  await expect(page.getByRole('heading', { name: 'Mock JSON Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-mock-records', 'worked-example', 'record-schema', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrase
  // and no example download.
  const steps = page.locator('section[aria-labelledby="generate-mock-records"]').locator('.mj-steps');
  await expect(steps).toContainText('Count');
  await expect(steps).toContainText('Mock JSON Generator');
  await expect(steps).toContainText('Generated 3 mock record(s).');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.mj-guide a[href^="/examples/"], .mj-guide [download]')).toHaveCount(0);
  await expect(page.locator('.mj-guide')).not.toContainText(BANNED_PHRASES);

  // The worked example is the exact probe text for its stated frozen date.
  const outputs = await page.locator('.mj-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedExample.text]);
  expect(book.workedExample.marked).toBe('exact for the stated frozen date');
  expect(book.workedExample.meta).toBe('Generated 3 mock record(s).');
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('2026-12-15');
  await expect(worked).toContainText('50, 87, 74');

  // The schema section states every key, in order, with its rule.
  const schema = page.locator('section[aria-labelledby="record-schema"]');
  for (const key of book.schema.keys) {
    await expect(schema).toContainText(key);
  }
  await expect(schema).toContainText('starting at 1');
  await expect(schema).toContainText('true / true / false');
  await expect(schema).toContainText('50 to 99');
  await expect(schema).toContainText('YYYY-MM-DD');
  await expect(schema).not.toContainText('amount');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Deterministic apart from created_at');
  await expect(limits).toContainText('Count is rounded and clamped to 1–200');
  await expect(limits).toContainText('means one built-in schema');
  await expect(limits).toContainText('Plain placeholders, not realistic people');

  // Technical detail stays in a single closed disclosure.
  const details = page.locator('.mj-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('src/tools/suite/dev-extras.ts');
  expect(detailsText).toContain('548-560');
  expect(detailsText).toContain('3947');
  expect(detailsText).toContain('src/tools/suite/data-extras.ts');
  expect(detailsText).toContain('Math.max(1, Math.min(200, Math.round(...)))');
  expect(detailsText).toContain('Generated N mock record(s).');

  // Visible FAQs and structured data align 1:1 when FAQs exist.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (visibleQuestions.length > 0) {
    const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(faqNode).toBeUndefined();
  }

  expect(uploads).toEqual([]);
});

test('mock-json replay: every live case produces the exact recomputed text, meta and record structure through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadBook();
  const cases = byName(book.cases);

  await page.goto(ROUTE);
  await expect(countField(page)).toHaveValue('5');

  for (const entry of book.cases.filter((caseEntry) => caseEntry.live)) {
    const expected = await generate(page, entry);
    await expectExact(page, entry, expected);

    // Parsed structure, independent of today's date: array length, key
    // sets and order, types, id sequence, score formula and range, the
    // true/true/false active pattern, and one-day created_at steps.
    const parsed = JSON.parse((await outputText(page))!) as Record<string, unknown>[];
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(entry.expectedCount);
    parsed.forEach((record, i) => {
      expect(Object.keys(record)).toEqual(book.schema.keys);
      expect(record.id).toBe(i + 1);
      expect(record.name).toBe(`User ${i + 1}`);
      expect(record.email).toBe(`user${i + 1}@example.com`);
      expect(typeof record.active).toBe('boolean');
      expect(record.active).toBe(book.schema.activePattern[i % 3]);
      expect(Number.isInteger(record.score)).toBe(true);
      expect(record.score as number).toBeGreaterThanOrEqual(book.schema.scoreRange[0]);
      expect(record.score as number).toBeLessThanOrEqual(book.schema.scoreRange[1]);
      expect(record.score).toBe(50 + ((i * 37) % 50));
      expect(record.created_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (i > 0) {
        const prev = Date.parse(`${parsed[i - 1].created_at as string}T00:00:00Z`);
        const cur = Date.parse(`${record.created_at as string}T00:00:00Z`);
        expect(prev - cur).toBe(86_400_000);
      }
    });
  }

  // Processor-only shapes verified by the probe (the spinbutton cannot
  // supply these values faithfully, and 200-record previews truncate).
  for (const name of [
    'fractional 2.5 rounds to 3 (processor only)',
    'fractional 2.4 rounds to 2 (processor only)',
    'negative -5 clamps to 1 (processor only)',
    'empty count resolves to 0 then clamps to 1 (processor only)',
    'non-numeric count falls back to 5 (processor only)',
    'missing count falls back to 5 (processor only)',
  ]) {
    const entry = cases.get(name)!;
    expect(entry.live).toBe(false);
    expect(entry.meta).toBe(`Generated ${entry.expectedCount} mock record(s).`);
  }
  expect(cases.get('count 201 clamps to 200')!.expectedCount).toBe(200);
  expect(cases.get('count 999 clamps to 200')!.expectedCount).toBe(200);

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('mock-json replay: clamped counts hold at 200 (meta only, preview truncates) and a repeated run is identical', async ({ page }) => {
  test.setTimeout(180_000);
  const book = await loadBook();
  const cases = byName(book.cases);

  await page.goto(ROUTE);

  // 200 records run to roughly 1,600 lines, past the 600-line preview cut,
  // so the meta line is the live proof of the upper clamp.
  for (const name of ['count 201 clamps to 200', 'count 999 clamps to 200']) {
    const entry = cases.get(name)!;
    await generate(page, entry);
    await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }

  // Determinism verdict from the code: no Math.random and no seed, so
  // re-running Count 3 on the same UTC day returns the identical text.
  const three = cases.get('count 3')!;
  const expected = await generate(page, three);
  await expectExact(page, three, expected);
  const first = await outputText(page);
  await runButton(page).click();
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(first);
  await expect(page.locator('[data-wb-meta]')).toHaveText(three.meta);
});

test('mock-json landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for mock-json stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/mock-json/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mj-guide')).toHaveCount(0);
});
