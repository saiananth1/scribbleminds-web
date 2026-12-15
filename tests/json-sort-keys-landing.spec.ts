import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-sort-keys is a workbench tool (suite 'data'): its only field is the
// "JSON object" textarea and its run button is "Sort Keys". The processor
// (src/tools/suite/data-suite.ts sortJsonKeys helper lines 80-90 and the
// branch at lines 438-442) parses with JSON.parse (no try/catch, so parse
// failures surface the engine message verbatim with no tool prefix),
// recursively rebuilds every object with its keys in default .sort() order
// (UTF-16 code units, overriding nothing for integer-like keys, which
// JavaScript lists first in numeric order regardless of insertion), maps
// arrays through the same recursion without reordering their elements, and
// prints with JSON.stringify(sorted, null, 2) plus a "<length> chars" meta
// line. Every expected string below comes from
// tests/fixtures/examples/json-sort-keys/cases.json, written by replicating
// that branch verbatim in .scratch/json-sort-keys-probe/probe.mjs.
const ROUTE = '/data-tools/json-sort-keys/';
const ACTION = 'Sort Keys';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-sort-keys/cases.json', import.meta.url));

interface SortCase {
  name: string;
  live: boolean;
  input: string;
  expected: string;
}

interface ErrorCase {
  name: string;
  input: string;
  nodeError?: string;
}

interface CaseBook {
  workedInput: string;
  workedOutput: string;
  cases: SortCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: SortCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('JSON object', { exact: true });
const sortButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// Staging guard: the JSON object field is primary, but if it is hidden
// behind the landing stage, the first Sort Keys click opens the workspace
// (running the empty input, which errors and is then replaced), after which
// the field is visible to fill.
async function sortKeys(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await sortButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await sortButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space indent this tool always prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect.poll(async () => (await page.locator('[data-wb-meta]').textContent())?.trim() ?? '', { timeout: 20_000 })
    .toBe(`${expected.length.toLocaleString()} chars`);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-sort-keys landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);
  const arrays = cases.get('objects inside arrays are sorted but array element order is preserved')!;
  const integerKeys = cases.get('integer-like keys come first in numeric order, not alphabetical order')!;
  const mixedCase = cases.get('mixed-case keys use default UTF-16 code-unit order: uppercase before lowercase')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-sort-keys\/$/);
  await expect(page.getByRole('heading', { name: 'JSON Recursive Key Sorter', level: 1 })).toBeVisible();

  for (const id of ['sort-keys', 'worked-examples', 'how-sorting-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('.sk-steps');
  await expect(steps).toContainText('JSON object');
  await expect(steps).toContainText('Sort Keys');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.sk-guide a[href^="/examples/"], .sk-guide [download]')).toHaveCount(0);
  await expect(page.locator('.sk-guide')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified before/after text exactly.
  const inputs = await page.locator('.sk-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput, arrays.input]);
  const outputs = await page.locator('.sk-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedOutput, arrays.expected]);

  const how = page.locator('section[aria-labelledby="how-sorting-works"]');
  await expect(how).toContainText('Arrays keep their order');
  await expect(how).toContainText('two-space indent');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Duplicate keys keep the last value');
  await expect(limits).toContainText('JSON.parse');

  // Case and integer-key ordering truth stays in a single closed disclosure.
  const details = page.locator('.sk-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = (await details.evaluate((el) => el.textContent ?? '')).replace(/\s+/g, ' ');
  expect(detailsText).toContain('uppercase');
  expect(detailsText).toContain(mixedCase.input);
  expect(detailsText).toContain(integerKeys.input);
  expect(detailsText).toContain('"10"');
  expect(detailsText).toContain('numeric order, not the alphabetical');
  expect(detailsText).toContain('JSON.stringify(sorted, null, 2)');
  expect(detailsText).toContain('600 lines');
  expect(detailsText).toContain('120,000 characters');
  expect(detailsText).toContain(`${book.workedOutput.length.toLocaleString()} chars`);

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

test('json-sort-keys replay: every live case produces the exact sorted JSON through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).cases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await sortKeys(page, entry.input);
    await expectExactOutput(page, entry.expected);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-sort-keys refuses invalid JSON with the browser JSON.parse message verbatim and no prefix', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases) {
    await sortKeys(page, entry.input);
    // The processor adds no wording of its own: the alert is exactly the
    // message this browser's JSON.parse raises for the same text, recomputed
    // in-page rather than hard-coding one engine version's phrasing.
    const expectedMessage = await page.evaluate((src: string) => {
      try {
        JSON.parse(src);
        return null;
      } catch (err) {
        return (err as Error).message;
      }
    }, entry.input);
    expect(expectedMessage, entry.name).toBeTruthy();
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(expectedMessage!);
    await expect(inputField(page)).toHaveValue(entry.input);
  }
});

test('json-sort-keys landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-sort-keys stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-sort-keys/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sk-section')).toHaveCount(0);
});
