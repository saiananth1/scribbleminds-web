import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-viewer is a jelly workbench tool (suite 'data'): its only field is
// the single "Input text" textarea (jelly label for field id `input`,
// src/tools/suite/registry.ts FIELD_LABELS_JELLY line 68, registry entry
// line 3914) and it runs via [data-wb-run] labelled "JSON Viewer". The
// processor (src/tools/suite/data-extras.ts json-viewer branch, lines
// 173-196) parses with JSON.parse and walks the value from root path $:
// containers print `${path} — object{n}` / `${path} — array[n]` (two spaces
// of indent per depth, children capped at the first 200 per container;
// arrays add a "… N more items" line, objects drop the rest silently) and
// scalars print `${path} = ${JSON.stringify(value)}`. It returns plain text
// with meta `Tree view, N node(s).`, no format, rows or downloads, which
// the workbench renders as a static <pre> (workbench-client.ts lines
// 134-136) — so despite the registry description's "Collapsible" wording
// there are no <details> nodes or controls in the output, and the replay
// below asserts their absence along with the exact text. On invalid JSON
// (including empty input) the branch throws `Invalid JSON: ` plus this
// browser's own JSON.parse message, shown in [data-wb-error]; invalid
// expectations are therefore recomputed in-page from this browser's own
// JSON.parse message rather than hard-coding one engine's wording. Every
// valid expectation and the guide's worked-example text come from
// tests/fixtures/examples/json-viewer/cases.json, written by replicating
// the branch verbatim in .scratch/json-viewer-probe/probe.mjs.
const ROUTE = '/data-tools/json-viewer/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-viewer/cases.json', import.meta.url));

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
  expectedError: string;
}

interface CaseBook {
  source: string;
  nodeVersion: string;
  workedInput: string;
  workedOutput: string;
  workedMeta: string;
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
// empty input, which errors and is then replaced), after which the field is
// visible to fill.
async function runViewer(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space-per-level indent this tool prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

// Recompute the expected error in this browser: this browser's own
// JSON.parse message for the same text behind the branch's fixed prefix.
async function expectedErrorText(page: Page, input: string): Promise<string | null> {
  return page.evaluate((src: string) => {
    try {
      JSON.parse(src);
      return null;
    } catch (err) {
      return `Invalid JSON: ${(err as Error).message}`;
    }
  }, input);
}

test('json-viewer landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-viewer\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('JSON Viewer');

  for (const id of ['read-the-tree', 'worked-example', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download (the processor returns no download either).
  const steps = page.locator('section[aria-labelledby="read-the-tree"]').locator('.jvw-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('JSON Viewer');
  await expect(steps).toContainText('Tree view, 10 node(s).');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.jvw-guide a[href^="/examples/"], .jvw-guide [download]')).toHaveCount(0);
  await expect(page.locator('.jvw-guide')).not.toContainText(BANNED_PHRASES);

  // The worked example carries the probe-verified input and tree exactly.
  const inputs = await page.locator('.jvw-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput]);
  const outputs = await page.locator('.jvw-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedOutput]);

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('$.server.tls.cert = null');
  await expect(worked).toContainText('$.routes[1] = "/health"');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Not collapsible');
  await expect(limits).toContainText('static text tree');
  await expect(limits).toContainText('first 200 children');
  await expect(limits).toContainText('5 more items');
  await expect(limits).toContainText('dropped');
  await expect(limits).toContainText('stitched into paths unquoted');
  await expect(limits).toContainText('There is no depth limit');
  await expect(limits).toContainText('Invalid JSON:');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.jvw-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('data-extras.ts');
  expect(detailsText).toContain('3914');
  expect(detailsText).toContain('600 lines');
  expect(detailsText).toContain('120,000 characters');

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

test('json-viewer replay: every live valid case produces the exact static tree and meta through the real controls', async ({ page }) => {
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
    await runViewer(page, entry.input);
    await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
    await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
    // The output is a static <pre> of text: no collapsible nodes exist.
    await expect(page.locator('[data-wb-output] details')).toHaveCount(0);
    await expect(page.locator('[data-wb-output] pre')).toHaveCount(1);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-viewer refuses invalid and empty JSON with this browser recomputed Invalid JSON message', async ({ page }) => {
  test.setTimeout(240_000);
  const book = await loadCases();
  const cases = book.invalidCases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    const expected = await expectedErrorText(page, entry.input);
    expect(expected, entry.name).toBeTruthy();
    await runViewer(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-wb-error]')).toHaveText(expected!);
    await expect(inputField(page)).toHaveValue(entry.input);
  }
});

test('json-viewer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-viewer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-viewer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jvw-guide')).toHaveCount(0);
});
