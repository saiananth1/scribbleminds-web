import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-flatten is a workbench tool (suite 'data'): its only field is the
// "Nested JSON" textarea and its run button is "Flatten JSON". The processor
// (src/tools/suite/data-suite.ts json-flatten branch) parses with JSON.parse
// (no try/catch, so parse failures surface the engine message verbatim with
// no tool prefix), walks objects joining keys with ".", appends "[index]"
// for arrays with no escaping of dotted or bracketed literal keys, stores
// leaves depth-first in Object.entries order, and prints the flat object
// with JSON.stringify(flat, null, 2). Empty containers produce no key. Every
// expected string below comes from
// tests/fixtures/examples/json-flatten/cases.json, written by replicating
// that branch verbatim in .scratch/json-flatten-probe/probe.mjs.
const ROUTE = '/data-tools/json-flatten/';
const ACTION = 'Flatten JSON';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-flatten/cases.json', import.meta.url));

interface FlatCase {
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
  cases: FlatCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: FlatCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('Nested JSON', { exact: true });
const flattenButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// Staging guard: the Nested JSON field is primary, but if it is hidden
// behind the landing stage, the first Flatten JSON click opens the workspace
// (running the empty input, which errors and is then replaced), after which
// the field is visible to fill.
async function flatten(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await flattenButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await flattenButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space indent this tool always prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-flatten landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);
  const arrays = cases.get('arrays use bracket indexes, including arrays of objects and nested arrays')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-flatten\/$/);
  await expect(page.getByRole('heading', { name: 'Flatten Nested JSON (Dot Notation)', level: 1 })).toBeVisible();

  for (const id of ['flatten-json', 'worked-examples', 'how-paths-are-built', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('.jf-steps');
  await expect(steps).toContainText('Nested JSON');
  await expect(steps).toContainText('Flatten JSON');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.jf-guide a[href^="/examples/"], .jf-guide [download]')).toHaveCount(0);
  await expect(page.locator('.jf-guide')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified before/after text exactly.
  const inputs = await page.locator('.jf-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput, arrays.input]);
  const outputs = await page.locator('.jf-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedOutput, arrays.expected]);

  const paths = page.locator('section[aria-labelledby="how-paths-are-built"]');
  await expect(paths).toContainText('matrix[0][1]');
  await expect(paths).toContainText('items[1].sku');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Empty objects and arrays disappear');
  await expect(limits).toContainText('are not escaped');
  await expect(limits).toContainText('JSON.parse');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.jf-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('JSON.stringify(flat, null, 2)');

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

test('json-flatten replay: every live case produces the exact flattened JSON through the real controls', async ({ page }) => {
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
    await flatten(page, entry.input);
    await expectExactOutput(page, entry.expected);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-flatten refuses invalid JSON with the browser JSON.parse message verbatim and no prefix', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases) {
    await flatten(page, entry.input);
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

test('json-flatten landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-flatten stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-flatten/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jf-section')).toHaveCount(0);
});
