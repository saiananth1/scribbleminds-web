import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, curl-converter branch at
// lines 562-593) tokenises the pasted command with
// /"([^"]*)"|'([^']*)'|\S+/g (one surrounding quote stripped per token),
// then scans once: -X/--request upper-cases the next token into the
// method, -H/--header splits the next token at its first colon, -d/
// --data/--data-raw/--data-binary sets the data (flipping a still-GET
// method to POST), and the last http-looking token becomes the URL.
// fetch/axios/python/go print their fixed shapes (axios inserts the data
// raw; python prints data= inside the headers braces; go keeps a blank
// line when there are no headers) and any other target falls through to
// a normalised curl command. The branch never throws: it always returns
// code text plus a `Converted cURL to ${target} (${method} ${url}).`
// meta line, with `(no URL found)` when no token qualified as a URL.
// Every expected string below comes from
// tests/fixtures/examples/curl-converter/cases.json, written by
// replicating that branch in .scratch/curl-converter-probe/probe.mjs.
// The processor-only cases (live:false — an unknown 'php' target and a
// missing target, neither selectable) are documented there, not replayed.
const ROUTE = '/developer-tools/curl-converter/';
const ACTION = 'cURL Converter';
const TITLE = 'cURL Converter';
const casesFile = fileURLToPath(new URL('./fixtures/examples/curl-converter/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface ConverterInput {
  input: string;
  target: string;
}

interface ConverterCase {
  name: string;
  input: ConverterInput;
  expected: string | null;
  meta: string | null;
  error: string | null;
  format: string;
  live: boolean;
}

async function loadCases(): Promise<ConverterCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: ConverterCase[] };
  return book.cases;
}

function byName(cases: ConverterCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only the primary Input text field shows; Target is a secondary
// field hidden until the first cURL Converter click opens the workspace,
// so open the stage first and wait for the combobox signal before touching it.
const inputField = (page: Page) => page.getByRole('textbox', { name: 'Input text', exact: true });
const targetSelect = (page: Page) => page.getByRole('combobox', { name: 'Target', exact: true });
const runButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function convert(page: Page, input: ConverterInput) {
  await inputField(page).fill(input.input);
  if (!(await targetSelect(page).isVisible())) {
    await runButton(page).click();
    await expect(targetSelect(page)).toBeVisible();
  }
  await targetSelect(page).selectOption(input.target);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space indents, the blank lines or the quoting.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: ConverterCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toBeVisible();
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta!);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('curl-converter landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'GET simple to fetch',
    'line continuations with backslash joins',
    'POST with header and JSON body to python',
    'method inferred from -d without -X',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/curl-converter\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['paste-the-command', 'worked-examples', 'how-the-command-is-converted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.cc-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('cURL Converter');
  await expect(steps).toContainText('Target');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified code exactly.
  const snippets = await page.locator('.cc-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expected));

  // Conversion rows state the verified tokenising, method, URL and shape rules.
  const assembly = page.locator('section[aria-labelledby="how-the-command-is-converted"]');
  await expect(assembly).toContainText('-X post');
  await expect(assembly).toContainText('(no URL found)');
  await expect(assembly).toContainText('data: hello world');
  await expect(assembly).toContainText('last value replaces');
  await expect(assembly).toContainText('nil');
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('(no URL found)');
  await expect(limits).toContainText('-dname=sample');
  await expect(limits).toContainText('data: hello world');
  await expect(limits).toContainText('no PHP target');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.cc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('${method}');
  expect(detailsText).toContain('${url}');
  expect(detailsText).toContain('Copy output button');
  expect(detailsText).toContain('no file');
  expect(detailsText).toContain('fall through');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('curl-converter replay: every target, quoting, method inference and drop rule produces the exact code and meta line', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await convert(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Code text result: Copy output is offered, the meta line shows, no download link.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-meta]')).toBeVisible();
  expect(uploads).toEqual([]);
});

test('curl-converter never refuses: empty, URL-less and scheme-less commands still emit code with (no URL found) in the meta line', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of ['empty input still emits fetch', 'command without a URL still emits', 'URL without a scheme is not found']) {
    const entry = cases.get(name)!;
    await convert(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
    await expectExactOutput(page, entry);
    await expect(page.locator('[data-wb-meta]')).toContainText('(no URL found)');
  }
});

test('curl-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for curl-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/curl-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cc-section')).toHaveCount(0);
});
