import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-to-typescript is a workbench tool (suite 'data'): the "JSON payload"
// textarea is primary, while the "Root interface name" text field (initial
// 'Root') is secondary and hidden behind the landing stage, so the first
// Generate Types click opens the workspace before the root name can be
// filled. It runs via [data-wb-run]. The processor
// (src/tools/suite/data-suite.ts lines 353-368, jsonToTs lines 92-122) parses
// with JSON.parse in try/catch and throws `Invalid JSON: ${err.message}`,
// trims the root name (blank falls back to 'Root'), and returns meta
// `Generated TypeScript definitions for ${rootName}.` plus a
// `${rootName.toLowerCase()}.d.ts` download. Inference: null is null, every
// number is number, arrays de-duplicate element types (empty is unknown[]),
// nested objects become named interfaces (first character of the key
// uppercased, then non-alphanumerics stripped; Item appended for array
// elements) with the first shape winning on a name collision, no property
// is ever optional, and a scalar or object-free top level becomes an
// `export type` alias using the root name verbatim. Every expected string
// below comes from tests/fixtures/examples/json-to-typescript/cases.json,
// written by replicating that branch verbatim in
// .scratch/json-to-typescript-probe/probe.mjs. The guide itself carries no
// example download; the workbench .d.ts download is asserted in replay.
const ROUTE = '/data-tools/json-to-typescript/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/json-to-typescript/cases.json', import.meta.url),
);

interface TsCase {
  name: string;
  live: boolean;
  input: string;
  rootName: string;
  expected: string;
  meta: string;
  downloadFilename: string;
}

interface ErrorCase {
  name: string;
  input: string;
}

interface CaseBook {
  source: string;
  errorPrefix: string;
  workedInput: string;
  workedOutput: string;
  secondInput: string;
  secondOutput: string;
  cases: TsCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES =
  /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|not uploaded/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: TsCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('JSON payload', { exact: true });
const rootField = (page: Page) => page.getByLabel('Root interface name', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Root interface name field is secondary, so fill the
// primary payload first, then if the root field is not visible the first
// run click opens the workspace (running the filled payload with the
// default root name, which the explicit second run replaces).
async function generate(page: Page, input: string, rootName: string) {
  await inputField(page).fill(input);
  if (!(await rootField(page).isVisible())) {
    await runButton(page).click();
    await expect(rootField(page)).toBeVisible();
  }
  await rootField(page).fill(rootName);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the blank line inside an empty interface or the exact spacing of
// the generated declarations.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactResult(page: Page, entry: TsCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta, { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(
    page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true }),
  ).toBeVisible();
  const download = page
    .locator('[data-wb-actions]')
    .getByRole('link', { name: `Download ${entry.downloadFilename}`, exact: true });
  await expect(download).toBeVisible();
  await expect(download).toHaveAttribute('download', entry.downloadFilename);
}

test('json-to-typescript landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);
  const worked = cases.get('flat and nested object becomes named interfaces, root first')!;
  const second = cases.get(
    'array of objects with differing keys keeps only the first element shape, no optional markers',
  )!;
  const customRoot = cases.get('custom root name names the root interface')!;
  expect(worked.input).toBe(book.workedInput);
  expect(worked.expected).toBe(book.workedOutput);
  expect(second.input).toBe(book.secondInput);
  expect(second.expected).toBe(book.secondOutput);
  expect(customRoot.rootName).toBe('UserProfile');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-to-typescript\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('JSON to TypeScript');

  for (const id of ['generate-types', 'worked-examples', 'inference-rules', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The root name field starts filled with the registry default, even while
  // it is stage-hidden on the landing view.
  await expect(rootField(page)).toHaveValue('Root');

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download (the workbench .d.ts download offered after a
  // run is asserted in the replay test below).
  const steps = page.locator('.jt-steps');
  await expect(steps).toContainText('JSON payload');
  await expect(steps).toContainText('Root interface name');
  await expect(steps).toContainText('Generate Types');
  await expect(steps).toContainText('Generated TypeScript definitions for Root.');
  await expect(steps).toContainText('userprofile.d.ts');
  await expect(page.locator('.jt-guide a[href^="/examples/"], .jt-guide [download]')).toHaveCount(0);
  await expect(page.locator('.jt-guide')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified before/after text exactly.
  const inputs = await page.locator('.jt-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput, book.secondInput]);
  const outputs = await page.locator('.jt-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedOutput, book.secondOutput]);

  const inference = page.locator('section[aria-labelledby="inference-rules"]');
  await expect(inference).toContainText('no integer distinction');
  await expect(inference).toContainText('Billing_address');
  await expect(inference).toContainText('Firstname');
  await expect(inference).toContainText('(number | string | boolean | null)[]');
  await expect(inference).toContainText('unknown[]');
  await expect(inference).toContainText('LinesItem');
  await expect(inference).toContainText('RootItem');
  await expect(inference).toContainText('"first-name": string;');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('No optional properties are inferred');
  await expect(limits).toContainText('giftWrap');
  await expect(limits).toContainText('first shape wins');
  await expect(limits).toContainText('myroot');
  await expect(limits).toContainText('export type my root = string;');
  await expect(limits).toContainText('Invalid JSON:');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.jt-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('.d.ts');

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

test('json-to-typescript replay: every live case produces the exact TypeScript through the real controls, including a custom root name', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = book.cases.filter((entry) => entry.live);
  expect(cases.some((entry) => entry.rootName === 'UserProfile')).toBe(true);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await generate(page, entry.input, entry.rootName);
    await expectExactResult(page, entry);
  }
  expect(uploads).toEqual([]);
});

test('json-to-typescript refuses invalid JSON with the Invalid JSON prefix and the browser parser message verbatim', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases) {
    await generate(page, entry.input, 'Root');
    // The branch prefixes the JSON.parse engine message with "Invalid JSON: "
    // (data-suite.ts:358); recompute this browser's message in-page rather
    // than hard-coding one engine version's phrasing.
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
    await expect(page.locator('[data-wb-error]')).toHaveText(`${book.errorPrefix}${expectedMessage!}`);
    await expect(inputField(page)).toHaveValue(entry.input);
  }
});

test('json-to-typescript landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-to-typescript stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-to-typescript/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jt-section')).toHaveCount(0);
});
