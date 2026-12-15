import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-studio is a jelly workbench tool (suite 'data', registry.ts:3905):
// textarea input (label "Input text"), select mode with values
// format/minify/path (label "Mode"), text path initial "$" (label
// "JSONPath"), run button [data-wb-run] labelled "JSON Studio". The
// processor (src/tools/suite/data-extras.ts:198-219) parses with JSON.parse
// inside try/catch: format prints JSON.stringify(parsed, null, 2) with meta
// "Formatted JSON (2-space indent).", minify prints JSON.stringify(parsed)
// with meta "Minified JSON.", path strips a leading "$." / "$", splits the
// rest on dots and walks key-plus-one-bracket segments (its own walk, not
// the json-path tool's tokenizer), printing the found value pretty with
// meta "Value at <path>" and the literal word "undefined" on a miss. Any
// parse failure, including an unsupported path segment, returns the same
// envelope in every mode: meta "JSON error." with the thrown message as the
// output text and no alert. It returns no downloads, so the workbench
// offers Copy output only. Every expected string below comes from
// tests/fixtures/examples/json-studio/cases.json, written by replicating
// that branch verbatim in .scratch/json-studio-probe/probe.mjs. Probe-only
// cases not replayed live: an unknown or empty Mode value (the select
// cannot produce them; both fall through to format) and the "$owner" path
// spelling asserted in the probe output recorded in cases.json.
const ROUTE = '/data-tools/json-studio/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-studio/cases.json', import.meta.url));

interface StudioCase {
  name: string;
  live: boolean;
  input: string;
  mode: string;
  path: string;
  meta: string;
  text: string;
}

interface ErrorCase {
  name: string;
  input: string;
  meta: string;
  nodeText: string;
  modes: string[];
}

interface CaseBook {
  metas: { format: string; minify: string; error: string };
  worked: { input: string; formatText: string; minifyText: string };
  cases: StudioCase[];
  errorCases: ErrorCase[];
}

// Scoped to .tool-marketing-stack (the guide sections plus the rendered
// subtitle): shared workbench chrome outside that stack carries its own
// status wording and is not part of this landing copy.
const BANNED_PHRASES =
  /runs in your browser|running locally|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|not uploaded/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: StudioCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('Input text', { exact: true });
const modeField = (page: Page) => page.getByLabel('Mode', { exact: true });
const pathField = (page: Page) => page.getByLabel('JSONPath', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging: Input text is the primary field (WorkbenchWorkflow sourceIds =
// the textareas), so Mode and JSONPath stay hidden on the landing stage
// until the first run click opens the workspace (running the empty input,
// its JSON error output is then replaced by each replayed case).
async function openStage(page: Page) {
  await runButton(page).click();
  await expect(inputField(page)).toBeVisible();
  await expect(modeField(page)).toBeVisible();
  await expect(pathField(page)).toBeVisible();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space indent or the single-line minified output.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string, meta: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta, { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

async function runCase(page: Page, entry: StudioCase) {
  await inputField(page).fill(entry.input);
  await modeField(page).selectOption(entry.mode);
  await pathField(page).fill(entry.path);
  await runButton(page).click();
  await expectExactOutput(page, entry.text, entry.meta);
}

test('json-studio landing presents the guide without trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-studio\/$/);
  await expect(page.getByRole('heading', { name: 'JSON Studio', level: 1 })).toBeVisible();
  // The rendered description is the registry copy ("Format or minify JSON,
  // or look up a value by its path.", registry.ts:3905 via
  // UtilityLayout copy.description) with no marketing override for this
  // slug — it carries no trust phrase (see the scoped scan below).
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Format or minify JSON, or look up a value by its path.',
  );

  for (const id of ['one-box-three-modes', 'worked-examples', 'how-each-mode-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('.jstudio-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Mode');
  await expect(steps).toContainText('JSONPath');
  await expect(steps).toContainText('JSON Studio');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.jstudio-guide a[href^="/examples/"], .jstudio-guide [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);
  await expect(page.locator('[data-wb-import]')).toHaveCount(0);

  // Secondary controls start at format / "$" defaults behind the stage.
  const defaults = await page.evaluate(() => ({
    mode: document.querySelector<HTMLSelectElement>('select[name="mode"]')?.value ?? null,
    path: document.querySelector<HTMLInputElement>('input[name="path"]')?.value ?? null,
  }));
  expect(defaults).toEqual({ mode: 'format', path: '$' });

  // The format worked example carries the probe-verified before/after text.
  const inputs = await page.locator('.jstudio-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.worked.input]);
  const outputs = await page.locator('.jstudio-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.worked.formatText]);

  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(worked).toContainText('Minified JSON.');
  await expect(worked).toContainText('$.owner.name');
  await expect(worked).toContainText('"Ada"');
  await expect(worked).toContainText('$.tags[1]');
  await expect(worked).toContainText('Value at $.missing');
  await expect(worked).toContainText('undefined');

  const how = page.locator('section[aria-labelledby="how-each-mode-works"]');
  await expect(how).toContainText('Formatted JSON (2-space indent).');
  await expect(how).toContainText('JSONPath field is ignored');
  await expect(how).toContainText('owner.name');
  await expect(how).toContainText('literal word undefined');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('JSON error.');
  await expect(limits).toContainText('Unsupported path segment: [0]');
  await expect(limits).toContainText('no download link');

  // Detail stays in closed disclosures.
  const details = page.locator('.jstudio-technical');
  await expect(details).toHaveCount(2);
  expect(await details.nth(0).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.nth(1).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.nth(0).evaluate((el) => el.textContent ?? '')).toContain('$.site.length');
  expect(await details.nth(0).evaluate((el) => el.textContent ?? '')).toContain('1.50');
  expect(await details.nth(1).evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.nth(1).evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // Visible FAQs and structured data align 1:1 when FAQs exist.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'JSON Studio', isAccessibleForFree: true });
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

test('json-studio replay: every live case in all three modes produces the exact text and meta through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);

  await page.goto(ROUTE);
  await openStage(page);

  // Worked examples first: format, minify (formatted input), then path hits.
  await runCase(page, cases.get('format pretty-prints a compact object with two-space indent')!);
  await runCase(page, cases.get('minify compacts the formatted worked document to one line')!);
  await runCase(page, cases.get('path looks up a nested string value')!);
  await runCase(page, cases.get('path looks up an array element with one bracket index')!);
  await runCase(page, cases.get('path root dollar returns the whole document formatted')!);
  await runCase(page, cases.get('path miss prints the literal word undefined')!);

  // Every remaining live case, in fixture order.
  for (const entry of book.cases.filter((c) => c.live)) {
    await runCase(page, entry);
  }
  expect(book.metas).toEqual({
    format: 'Formatted JSON (2-space indent).',
    minify: 'Minified JSON.',
    error: 'JSON error.',
  });

  // Text result in every mode: Copy output is offered, no download link.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-studio invalid JSON answers with the JSON error meta and the browser parser message in every mode', async ({ page }) => {
  test.setTimeout(180_000);
  const book = await loadCases();

  await page.goto(ROUTE);
  await openStage(page);

  for (const entry of book.errorCases) {
    // The processor catches the parse failure and returns it as output text
    // (data-extras.ts:216-218), so the message is recomputed in-page from
    // this browser's JSON.parse rather than hard-coding one engine phrasing;
    // the probe recorded the same envelope from Node for all three modes.
    const expectedMessage = await page.evaluate((src: string) => {
      try {
        JSON.parse(src);
        return null;
      } catch (err) {
        return (err as Error).message;
      }
    }, entry.input);
    expect(expectedMessage, entry.name).toBeTruthy();
    for (const mode of entry.modes) {
      await inputField(page).fill(entry.input);
      await modeField(page).selectOption(mode);
      await pathField(page).fill('$.owner.name');
      await runButton(page).click();
      await expectExactOutput(page, expectedMessage!, entry.meta);
    }
  }
});

test('json-studio path unsupported segments keep the JSON error envelope with the segment named', async ({ page }) => {
  const book = await loadCases();
  const cases = byName(book.cases);

  await page.goto(ROUTE);
  await openStage(page);
  for (const name of [
    'path unsupported bare bracket segment is a JSON error envelope',
    'path unsupported double bracket segment is a JSON error envelope',
  ]) {
    await runCase(page, cases.get(name)!);
  }
});

test('json-studio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-studio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-studio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jstudio-guide')).toHaveCount(0);
});
