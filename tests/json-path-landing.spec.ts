import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-path is a workbench tool (suite 'data'): the "JSON document" textarea
// is primary, while the "Path expression" text field is secondary and hidden
// behind the landing stage, so the first Query JSON click opens the workspace
// before the path can be filled. The processor (src/tools/suite/data-suite.ts
// json-path branch) parses with JSON.parse (no try/catch, so parse failures
// surface the engine message verbatim with no tool prefix), strips a leading
// "$" plus at most one dot, splits the rest on ".", "[" and "]", looks each
// piece up in turn, and prints the single match with
// JSON.stringify(value, null, 2) — or the literal text undefined on a miss.
// Every expected string below comes from
// tests/fixtures/examples/json-path/cases.json, written by replicating that
// branch verbatim in .scratch/json-path-probe/probe.mjs.
const ROUTE = '/data-tools/json-path/';
const ACTION = 'Query JSON';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-path/cases.json', import.meta.url));

interface PathCase {
  name: string;
  live: boolean;
  input: string;
  path: string;
  expected: string;
  meta: string;
}

interface ErrorCase {
  name: string;
  input: string;
  path: string;
  nodeError?: string;
}

interface CaseBook {
  workedInput: string;
  workedPath: string;
  workedOutput: string;
  secondPath: string;
  secondOutput: string;
  cases: PathCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: PathCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const jsonField = (page: Page) => page.getByLabel('JSON document', { exact: true });
const pathField = (page: Page) => page.getByLabel('Path expression', { exact: true });
const queryButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// Staging guard: the Path expression field is secondary, so on the landing
// stage it is hidden. The first Query JSON click opens the workspace (running
// the empty document, which errors and is then replaced); afterwards both
// fields are visible to fill.
async function query(page: Page, input: string, path: string) {
  if (!(await pathField(page).isVisible())) {
    await queryButton(page).click();
    await expect(pathField(page)).toBeVisible();
  }
  await jsonField(page).fill(input);
  await pathField(page).fill(path);
  await queryButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space indent this tool always prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent ?? null);
}

async function expectExactResult(page: Page, entry: PathCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-path landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);
  const objectCase = cases.get('object result is pretty-printed with a two-space indent')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-path\/$/);
  await expect(page.getByRole('heading', { name: 'JSON Dot-Path Query Evaluator', level: 1 })).toBeVisible();

  for (const id of ['query-json', 'worked-examples', 'supported-paths', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The path field starts filled with the registry default, even while it is
  // stage-hidden on the landing view.
  await expect(pathField(page)).toHaveValue('$.users[0].name');

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('.jp-steps');
  await expect(steps).toContainText('JSON document');
  await expect(steps).toContainText('Path expression');
  await expect(steps).toContainText('Query JSON');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.jp-guide a[href^="/examples/"], .jp-guide [download]')).toHaveCount(0);
  await expect(page.locator('.jp-guide')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified before/after text exactly.
  const inputs = await page.locator('.jp-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput, book.workedInput]);
  const outputs = await page.locator('.jp-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedOutput, objectCase.expected]);
  expect(book.workedPath).toBe('$.users[0].name');
  expect(book.secondPath).toBe(objectCase.path);
  expect(book.secondOutput).toBe(objectCase.expected);

  const paths = page.locator('section[aria-labelledby="supported-paths"]');
  await expect(paths).toContainText('$.users[0].address.city');
  await expect(paths).toContainText('$.catalog.items[1].sku');
  await expect(paths).toContainText('$.odd key');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Wildcards, filters, slices and friends print undefined');
  await expect(limits).toContainText('does not search every depth');
  await expect(limits).toContainText('Quoted keys and dotted keys cannot be written');
  await expect(limits).toContainText('JSON.parse');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.jp-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('JSON.stringify(cur, null, 2)');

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

test('json-path replay: every live case produces the exact matched JSON through the real controls', async ({ page }) => {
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
    await query(page, entry.input, entry.path);
    await expectExactResult(page, entry);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-path refuses invalid JSON with the browser JSON.parse message verbatim and no prefix', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases) {
    await query(page, entry.input, entry.path);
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
    await expect(jsonField(page)).toHaveValue(entry.input);
  }
});

test('json-path landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-path stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-path/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jp-section')).toHaveCount(0);
});
