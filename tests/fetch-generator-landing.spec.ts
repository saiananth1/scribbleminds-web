import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, fetch-generator branch at
// lines 629-641) builds `const response = await fetch(${url}, {...});` plus
// `const data = await response.json();` with no trailing newline. The options
// always carry the method (upper-cased, JSON-quoted) and the fixed
// `headers: { "Content-Type": "application/json" }` line — no Accept header —
// plus a `body: JSON.stringify(${body})` line only when the method is not
// GET/HEAD and the trimmed body is non-empty. The body is inserted verbatim:
// never parsed, re-printed or validated, so invalid JSON is emitted raw.
// A blank URL throws 'Enter a URL.'; there is no meta line, no async wrapper,
// no .then chain and no try/catch. Every expected snippet below comes from
// tests/fixtures/examples/fetch-generator/cases.json, written by replicating
// that branch in .scratch/fetch-generator-probe/probe.mjs. Processor-only
// cases (live:false — missing/lowercase method and HEAD, which is not in the
// select) are documented there, not replayed.
const ROUTE = '/developer-tools/fetch-generator/';
const ACTION = 'Build Fetch Code';
const TITLE = 'JavaScript Fetch Snippet Builder';
const ERROR_TEXT = 'Enter a URL.';
const casesFile = fileURLToPath(new URL('./fixtures/examples/fetch-generator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface FetchInput {
  url: string;
  method: string;
  body: string;
}

interface FetchCase {
  name: string;
  input: FetchInput;
  expected: string | null;
  error: string | null;
  format: string;
  live: boolean;
}

async function loadCases(): Promise<FetchCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: FetchCase[] };
  return book.cases;
}

function byName(cases: FetchCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only the primary Endpoint URL field shows (WorkbenchWorkflow lists
// 'url' as this tool's primary field); HTTP method and the payload field are
// secondary fields hidden until the first run opens the workspace, so open
// the stage via [data-wb-run] first and wait for the combobox signal before
// touching them.
const urlField = (page: Page) => page.getByRole('textbox', { name: 'Endpoint URL', exact: true });
const methodSelect = (page: Page) => page.getByRole('combobox', { name: 'HTTP method', exact: true });
const bodyField = (page: Page) => page.getByRole('textbox', { name: 'JSON payload (optional)', exact: true });
const buildButton = (page: Page) => page.locator('[data-wb-run]');

async function build(page: Page, input: FetchInput) {
  await urlField(page).fill(input.url);
  if (!(await methodSelect(page).isVisible())) {
    await buildButton(page).click();
    await expect(methodSelect(page)).toBeVisible();
  }
  await methodSelect(page).selectOption(input.method);
  await bodyField(page).fill(input.body);
  await buildButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// spacing slip in the two-space indents, the verbatim payload lines or the
// closing lines.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: FetchCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch returns code text with no meta line, so no meta row is shown.
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('fetch-generator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'POST with pretty JSON body',
    'GET without a body',
    'GET with body typed but omitted',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/fetch-generator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['build-the-snippet', 'worked-examples', 'how-the-snippet-is-assembled', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.fg-steps');
  await expect(steps).toContainText('Endpoint URL');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText('HTTP method');
  await expect(steps).toContainText('JSON payload (optional)');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified snippets exactly, including
  // the verbatim pretty-payload lines that are not re-indented.
  const snippets = await page.locator('.fg-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expected));

  // Assembly rows state the verified template, header and body rules.
  const assembly = page.locator('section[aria-labelledby="how-the-snippet-is-assembled"]');
  await expect(assembly).toContainText('const response = await fetch(');
  await expect(assembly).toContainText('headers:');
  await expect(assembly).toContainText('"Content-Type": "application/json"');
  await expect(assembly).toContainText('body: JSON.stringify(');
  await expect(assembly).toContainText('const data = await response.json();');
  await expect(assembly).toContainText('no trailing newline');
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(ERROR_TEXT);
  await expect(limits).toContainText('emitted verbatim');
  await expect(limits).toContainText('Fixed shape');

  // Technical detail stays in a closed disclosure, and the template
  // placeholders render with a single $ each.
  const details = page.locator('.fg-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('${method}');
  expect(detailsText).toContain('${url}');
  expect(detailsText).toContain('${body}');
  expect(detailsText).not.toContain('$${');
  expect(detailsText).toContain('no meta line');
  expect(detailsText).toContain('Copy output button');
  expect(detailsText).toContain('120,000 characters');
  expect(detailsText).toContain('HEAD');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('fetch-generator replay: every method, body on/off, GET omission, trimming and URL edges produce the exact snippet', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await build(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Code text result: Copy output is offered, no meta line, no download link.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('fetch-generator replay: invalid JSON payload is emitted verbatim, not refused', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());
  const entry = cases.get('POST with invalid JSON body inserted verbatim')!;

  await page.goto(ROUTE);
  await build(page, entry.input);
  // The branch never parses the payload: an error here would contradict the
  // published verbatim rule. expectExactOutput also asserts no visible error.
  await expectExactOutput(page, entry);
});

test('fetch-generator refuses an empty or whitespace-only URL with the exact error', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of ['empty URL refused', 'whitespace-only URL refused']) {
    const entry = cases.get(name)!;
    await build(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
  }
});

test('fetch-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for fetch-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/fetch-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fg-section')).toHaveCount(0);
});
