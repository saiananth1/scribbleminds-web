import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-minifier is a workbench tool (suite 'data'): its only field is the
// "Formatted JSON" textarea and its run button is [data-wb-run] labelled
// "Minify JSON". The processor (src/tools/suite/data-suite.ts lines
// 438-442, input coerced with String(values.input || '') at line 238 and
// never trimmed) parses with JSON.parse (no try/catch, so parse failures
// surface the engine message verbatim with no tool prefix) and prints with
// JSON.stringify(parsed) and no indent argument. It returns text plus a
// `${out.length.toLocaleString()} chars` meta line — output length only, in
// characters not bytes — and no downloads, so the workbench offers Copy
// output. Every expected string below comes from
// tests/fixtures/examples/json-minifier/cases.json, written by replicating
// that branch verbatim in .scratch/json-minifier-probe/probe.mjs. The
// live:false error case (BOM-prefixed text, refused because nothing strips
// the BOM before JSON.parse) is documented in the probe and not replayed
// through the textarea.
const ROUTE = '/data-tools/json-minifier/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-minifier/cases.json', import.meta.url));

interface MinCase {
  name: string;
  live: boolean;
  input: string;
  expected: string;
  meta: string;
  inputChars: number;
  outputChars: number;
  inputBytes: number;
  outputBytes: number;
}

interface ErrorCase {
  name: string;
  input: string;
  live?: boolean;
  nodeError?: string;
}

interface CaseBook {
  workedInput: string;
  workedOutput: string;
  workedMeta: string;
  workedInputChars: number;
  workedOutputChars: number;
  workedInputBytes: number;
  workedOutputBytes: number;
  cases: MinCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: MinCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('Formatted JSON', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Formatted JSON field is primary, but if it is hidden
// behind the landing stage, the first run click opens the workspace
// (running the empty input, which errors and is then replaced), after
// which the field is visible to fill.
async function minify(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the single-line compact output this tool always prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: MinCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-minifier landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);
  const nested = cases.get('nested arrays and arrays of objects lose only between-token space')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-minifier\/$/);
  await expect(page.getByRole('heading', { name: 'JSON Minifier', level: 1 })).toBeVisible();

  for (const id of ['minify-json', 'worked-examples', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('section[aria-labelledby="minify-json"]').locator('.jm-steps');
  await expect(steps).toContainText('Formatted JSON');
  await expect(steps).toContainText('Minify JSON');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('99 chars');
  await expect(page.locator('.jm-guide a[href^="/examples/"], .jm-guide [download]')).toHaveCount(0);
  await expect(page.locator('.jm-guide')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified before/after text exactly, and
  // the fixture counts behind the guide's measured numbers agree with the
  // strings (plain ASCII, so chars and UTF-8 bytes are the same numbers).
  expect(book.workedInput.length).toBe(book.workedInputChars);
  expect(book.workedOutput.length).toBe(book.workedOutputChars);
  expect(book.workedInputChars).toBe(book.workedInputBytes);
  expect(book.workedOutputChars).toBe(book.workedOutputBytes);
  expect(book.workedMeta).toBe('99 chars');
  const inputs = await page.locator('.jm-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput, nested.input]);
  const outputs = await page.locator('.jm-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedOutput, nested.expected]);

  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(worked).toContainText('156 in, 99 out');
  await expect(worked).toContainText('123 chars in and 100 out');
  await expect(worked).toContainText('New York');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Duplicate keys');
  await expect(limits).toContainText('9007199254740992');
  await expect(limits).toContainText('JSON.parse');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.jm-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('438');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('toLocaleString()');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('59 UTF-8 bytes');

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

test('json-minifier replay: every live case produces the exact compact JSON through the real controls', async ({ page }) => {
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
    await minify(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-minifier refuses invalid JSON with the browser JSON.parse message verbatim and no prefix', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases.filter((e) => e.live !== false)) {
    await minify(page, entry.input);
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

test('json-minifier landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-minifier stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-minifier/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jm-guide')).toHaveCount(0);
});
