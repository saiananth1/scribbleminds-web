import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-validator is a jelly workbench tool (suite 'data'): its only field is
// the single "Input text" textarea (jelly label for field id `input`,
// registry line 3913) and it runs via [data-wb-run] labelled "JSON
// Validator". The processor (src/tools/suite/data-extras.ts json-validator
// branch, lines 153-171) parses with JSON.parse: on success it returns meta
// `Valid JSON (kind).` (array/null special-cased, otherwise the JS type
// name) and the parsed value re-printed with JSON.stringify(parsed, null,
// 2) — duplicate keys collapse to the last value and number spellings are
// re-rendered. On failure it returns meta 'Invalid JSON.' and text made of
// the engine's message verbatim, plus — only when that message matches
// /position\s+(\d+)/i — an `Error at line L, column C (offset N): …snippet…`
// line derived from the offset (lines 160-167). Many current V8 messages
// (quoted-token errors, empty input, NaN) carry no position, and Firefox /
// WebKit messages generally carry none either, so the line/column line is
// engine-dependent. Invalid expectations are therefore recomputed in-page
// from this browser's own JSON.parse message using that same algorithm
// rather than hard-coding one engine's wording; the Node messages are
// recorded in the fixture for reference. The BOM case is live:false
// (documented in the probe) because a pasted BOM may not survive textarea
// fill identically in every browser. Every valid expectation and the
// guide's worked-example text come from
// tests/fixtures/examples/json-validator/cases.json, written by replicating
// the branch verbatim in .scratch/json-validator-probe/probe.mjs.
const ROUTE = '/data-tools/json-validator/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-validator/cases.json', import.meta.url));

interface ValidCase {
  name: string;
  live: boolean;
  input: string;
  expected: string;
  meta: string;
}

interface InvalidCase {
  name: string;
  live: boolean;
  input: string;
  nodeError: string;
  nodeText: string;
  meta: string;
}

interface CaseBook {
  source: string;
  nodeVersion: string;
  workedInput: string;
  workedNodeError: string;
  workedNodeText: string;
  validCases: ValidCase[];
  invalidCases: InvalidCase[];
}

const BANNED_PHRASES =
  /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|not uploaded/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

const inputField = (page: Page) => page.getByRole('textbox', { name: 'Input text', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Input text field is primary, but if it is hidden behind
// the landing stage, the first run click opens the workspace (running the
// empty input, which reports Invalid JSON. and is then replaced), after
// which the field is visible to fill.
async function runValidator(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space echo or in the flattened error snippet.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

// Recompute the expected invalid output in this browser: this browser's own
// JSON.parse message for the same text, plus the tool's second line derived
// from the offset exactly as data-extras.ts lines 160-167 do it (present
// only when the message carries a position number).
async function expectedInvalidText(page: Page, input: string): Promise<string | null> {
  return page.evaluate((src: string) => {
    try {
      JSON.parse(src);
      return null;
    } catch (err) {
      const message = (err as Error).message;
      const posMatch = /position\s+(\d+)/i.exec(message);
      let where = '';
      if (posMatch) {
        const pos = Number(posMatch[1]);
        const before = src.slice(0, pos);
        const line = before.split('\n').length;
        const col = pos - before.lastIndexOf('\n');
        where = `Error at line ${line}, column ${col} (offset ${pos}): …${src.slice(Math.max(0, pos - 20), pos + 20).replace(/\n/g, ' ')}…`;
      }
      return [message, where].filter(Boolean).join('\n');
    }
  }, input);
}

test('json-validator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-validator\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('JSON Validator');

  for (const id of ['validate-json', 'worked-example', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download (the processor returns no download either).
  const steps = page.locator('section[aria-labelledby="validate-json"]').locator('.jv-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('JSON Validator');
  await expect(steps).toContainText('Valid JSON (object).');
  await expect(steps).toContainText('Invalid JSON.');
  await expect(page.locator('.jv-guide a[href^="/examples/"], .jv-guide [download]')).toHaveCount(0);
  await expect(page.locator('.jv-guide')).not.toContainText(BANNED_PHRASES);

  // The worked example carries the probe-verified input and the Node/V8
  // invalid output exactly (the guide labels that wording as V8's).
  const inputs = await page.locator('.jv-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput]);
  const outputs = await page.locator('.jv-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedNodeText]);

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('line 4, column 1');
  await expect(worked).toContainText('offset 32');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Syntax only');
  await expect(limits).toContainText('only when the browser');
  await expect(limits).toContainText('contains a position number');
  await expect(limits).toContainText('Duplicate keys pass');
  await expect(limits).toContainText('Empty, whitespace-only and BOM-prefixed text are invalid');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.jv-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('data-extras.ts');
  expect(detailsText).toContain('3913');
  expect(detailsText).toContain('/position\\s+');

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

test('json-validator replay: every live valid case produces the exact meta and re-printed JSON through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).validCases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await runValidator(page, entry.input);
    await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
    await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-validator replay: every live invalid case matches this browser recomputed message and derived line/column', async ({ page }) => {
  test.setTimeout(240_000);
  const book = await loadCases();
  const cases = book.invalidCases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await runValidator(page, entry.input);
    const expected = await expectedInvalidText(page, entry.input);
    expect(expected, entry.name).toBeTruthy();
    await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
    await expect(page.locator('[data-wb-meta]')).toHaveText('Invalid JSON.');
    await expect(page.locator('[data-wb-error]')).toBeHidden();
    await expect(inputField(page)).toHaveValue(entry.input);
  }
});

test('json-validator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-validator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-validator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jv-guide')).toHaveCount(0);
});
