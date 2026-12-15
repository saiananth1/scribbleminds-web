import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The studio code (src/components/interactive/HttpClientStudio.astro)
// parses Headers one per line at the first colon (index > 0, trimmed),
// trims the URL and body, sends fetch(url, { method, headers }) plus a
// body only when the trimmed body is non-empty and the method is not
// GET/DELETE, and renders `${status} ${statusText}`, one
// `${name}: ${value}` line per response header, a blank line, then the
// body text reprinted with two-space indent when it parses as JSON and
// raw otherwise. An empty trimmed URL sets the status to
// 'Enter a URL first.' before any fetch; any fetch rejection shows
// 'Fetch failed: …' plus the equivalent cURL built with JSON.stringify.
// Expected strings come from
// tests/fixtures/examples/http-client/cases.json, written by replicating
// that code in .scratch/http-client-probe/probe.mjs over fixed synthetic
// responses — no external network is used here. Live cases are replayed
// against intercepted same-origin probe paths, and the real same-origin
// cases fetch the test server's own '/' and a missing path.
test.use({ serviceWorkers: 'block' });

const ROUTE = '/developer-tools/http-client/';
const TITLE = 'HTTP Client';
const casesFile = fileURLToPath(new URL('./fixtures/examples/http-client/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface HttpInput {
  method: string;
  url: string;
  headersText: string;
  body: string;
}

interface HttpRequest {
  method: string;
  headers: Record<string, string>;
  body: string | null;
  hasBody: boolean;
  curl: string;
}

interface HttpResponse {
  status: number;
  statusText: string;
  headers: [string, string][];
  text: string;
}

interface HttpCase {
  name: string;
  kind: string;
  live: boolean;
  input: HttpInput;
  request: HttpRequest | null;
  response: HttpResponse | null;
  errorMessage: string | null;
  expectedOutput: string | null;
  expectedMeta: string | null;
  expectedStatus: string | null;
}

async function loadCases(): Promise<HttpCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: HttpCase[] };
  return book.cases;
}

function byName(cases: HttpCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Attribute locators: the studio (HttpClientStudio.astro) exposes
// data-entry-for="url" on the landing stage, and data-method /
// data-url / data-headers / data-body / data-action / data-meta /
// data-output / data-status in the workspace it opens. Role locators
// would collide with the guide text repeating the same words.
const entryField = (page: Page) => page.locator('[data-entry-for="url"]');
const launchButton = (page: Page) => page.locator('[data-studio-launch]');
const methodSelect = (page: Page) => page.locator('select[data-method]');
const urlField = (page: Page) => page.locator('input[data-url]');
const headersField = (page: Page) => page.locator('textarea[data-headers]');
const bodyField = (page: Page) => page.locator('textarea[data-body]');
const sendButton = (page: Page) => page.locator('[data-action="send"]');
const statusBar = (page: Page) => page.locator('[data-status]');
const metaLine = (page: Page) => page.locator('[data-meta]');
const outputBox = (page: Page) => page.locator('[data-output]');

async function openStudio(page: Page, entryUrl?: string) {
  await page.goto(ROUTE);
  if (entryUrl !== undefined) await entryField(page).fill(entryUrl);
  await expect(methodSelect(page)).toBeHidden();
  await launchButton(page).click();
  await expect(methodSelect(page)).toBeVisible();
  if (entryUrl !== undefined) await expect(urlField(page)).toHaveValue(entryUrl);
}

// Raw textContent, not toContainText: the blank-line separator and the
// two-space JSON indent are part of the rendering under test.
async function outputText(page: Page): Promise<string> {
  return outputBox(page).evaluate((el) => el.textContent ?? '');
}

async function metaText(page: Page): Promise<string> {
  return metaLine(page).evaluate((el) => el.textContent ?? '');
}

async function fillAndSend(page: Page, values: { url: string; method: string; headersText: string; body: string }) {
  await urlField(page).fill(values.url);
  await methodSelect(page).selectOption(values.method);
  await headersField(page).fill(values.headersText);
  await bodyField(page).fill(values.body);
  await sendButton(page).click();
}

function bodySegment(output: string): string {
  const separator = output.indexOf('\n\n');
  return separator === -1 ? '' : output.slice(separator + 2);
}

function expectedPretty(entry: HttpCase): string {
  const expected = entry.expectedOutput ?? '';
  const separator = expected.indexOf('\n\n');
  return separator === -1 ? '' : expected.slice(separator + 2);
}

test('http-client landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'GET same-origin JSON response',
    'POST with JSON headers and body',
    'GET with body typed but omitted, plain text kept raw',
    '404 response shown the same way',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/http-client\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['send-a-request', 'worked-examples', 'how-the-request-is-built', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.hc-steps');
  await expect(steps).toContainText('Request URL');
  await expect(steps).toContainText('Open HTTP Client');
  await expect(steps).toContainText('Send Request');
  await expect(steps).toContainText('Copy as cURL');
  await expect(steps).toContainText('Headers (one per line');
  await expect(steps).toContainText('Body (POST, PUT or PATCH)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified output-box text exactly.
  const snippets = await page.locator('.hc-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expectedOutput));

  // Assembly rows state the verified fetch, header, body and rendering rules.
  const assembly = page.locator('section[aria-labelledby="how-the-request-is-built"]');
  await expect(assembly).toContainText('fetch(url, init)');
  await expect(assembly).toContainText('10:30:00');
  await expect(assembly).toContainText('two-space indent');
  await expect(assembly).toContainText('JSON.stringify');
  await expect(assembly).toContainText('Response received.');
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Enter a URL first.');
  await expect(limits).toContainText('Request blocked (usually CORS)');
  await expect(limits).toContainText('Fetch failed:');
  await expect(limits).toContainText('Equivalent cURL:');
  await expect(limits).toContainText('No timeout');
  await expect(limits).toContainText('CORS policy');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.hc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('${status}');
  expect(detailsText).toContain('toLocaleString()');
  expect(detailsText).toContain('X-Duplicate');
  expect(detailsText).toContain('before the body text is read');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('http-client live replay on intercepted same-origin paths: status, headers, body, sent headers and body', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());
  const liveNames = [
    'GET same-origin JSON response',
    'POST with JSON headers and body',
    'GET with body typed but omitted, plain text kept raw',
    'DELETE with body typed but omitted, empty body',
    '404 response shown the same way',
  ];
  const liveCases = liveNames.map((name) => cases.get(name)!);
  const byPath = new Map(liveCases.map((entry) => [new URL(entry.input.url, 'http://probe.invalid').pathname, entry]));

  interface Captured {
    method: string;
    url: string;
    headers: Record<string, string>;
    postData: string | null;
  }
  const captured: Captured[] = [];

  await page.route('**/http-client-probe/**', async (route) => {
    const request = route.request();
    captured.push({ method: request.method(), url: request.url(), headers: request.headers(), postData: request.postData() });
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/blocked')) return route.abort();
    const entry = byPath.get(path);
    if (!entry?.response) return route.fulfill({ status: 500, body: 'unexpected probe path' });
    return route.fulfill({
      status: entry.response.status,
      headers: Object.fromEntries(entry.response.headers),
      body: entry.response.text || undefined,
    });
  });

  // First case enters the URL on the landing stage; Open HTTP Client must
  // hand it to the workspace URL field without sending anything yet.
  await page.goto(ROUTE);
  await openStudio(page, new URL(liveCases[0].input.url, page.url()).href);
  expect(captured).toEqual([]);

  for (const [index, entry] of liveCases.entries()) {
    const absoluteUrl = index === 0 ? await urlField(page).inputValue() : new URL(entry.input.url, page.url()).href;
    expect(absoluteUrl.endsWith(entry.input.url)).toBe(true);
    await fillAndSend(page, { url: absoluteUrl, method: entry.input.method, headersText: entry.input.headersText, body: entry.input.body });

    await expect(statusBar(page)).toHaveText('Response received.');
    await expect.poll(() => outputText(page), { timeout: 20_000 }).not.toBe('The response will appear here.');

    const output = await outputText(page);
    const [firstLine] = output.split('\n');
    expect(firstLine).toBe(`${entry.response!.status} ${entry.response!.statusText}`);
    for (const [name, value] of entry.response!.headers) {
      expect(output.split('\n')).toContain(`${name}: ${value}`);
    }
    expect(bodySegment(output)).toBe(expectedPretty(entry));

    const meta = await metaText(page);
    expect(meta).toMatch(new RegExp(`^${entry.response!.status} ${entry.response!.statusText} · \\d+ ms · ${entry.response!.text.length} chars$`));

    const sent = captured[captured.length - 1];
    expect(sent.method).toBe(entry.input.method);
    expect(new URL(sent.url).pathname).toBe(new URL(entry.input.url, 'http://probe.invalid').pathname);
    expect(sent.postData ?? '').toBe(entry.request!.body ?? '');
    for (const [name, value] of Object.entries(entry.request!.headers)) {
      expect(sent.headers[name.toLowerCase()]).toBe(value);
    }
  }

  // Error path: an aborted same-origin request rejects fetch, so the
  // output must be the Fetch failed box with the equivalent cURL. The
  // browser's own message after the colon differs by browser, so only
  // the fixed framing and the built command are asserted exactly.
  const errorCase = cases.get('fetch rejection shows Fetch failed and equivalent cURL')!;
  const blockedUrl = new URL('/http-client-probe/blocked', page.url()).href;
  await fillAndSend(page, { url: blockedUrl, method: 'GET', headersText: 'Accept: application/json', body: '' });
  await expect(statusBar(page)).toHaveText(errorCase.expectedStatus!);
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toContain('Fetch failed: ');
  const errorOutput = await outputText(page);
  expect(errorOutput.startsWith('Fetch failed: ')).toBe(true);
  expect(errorOutput).toContain('\n\nThe server likely blocks cross-origin browser requests (CORS) or requires authentication.\n\nEquivalent cURL:\n');
  expect(errorOutput.endsWith(`curl -X GET ${JSON.stringify(blockedUrl)} \\\n  -H "Accept: application/json"`)).toBe(true);
  expect(await metaText(page)).toBe('');
});

test('http-client fetches the same-origin home page and a same-origin 404 without interception', async ({ page }) => {
  test.setTimeout(120_000);

  await page.goto(ROUTE);
  await openStudio(page, new URL('/', page.url()).href);
  await sendButton(page).click();
  await expect(statusBar(page)).toHaveText('Response received.');
  await expect.poll(async () => (await outputText(page)).split('\n')[0], { timeout: 20_000 }).toBe('200 OK');
  const homeOutput = await outputText(page);
  expect(homeOutput.split('\n').some((line) => line.startsWith('content-type: text/html'))).toBe(true);
  expect(bodySegment(homeOutput).toLowerCase()).toContain('<html');
  await expect(metaLine(page)).toHaveText(/^200 OK · \d+ ms · [\d,]+ chars$/);

  const missingUrl = new URL('/http-client-probe-missing-xyz', page.url()).href;
  await fillAndSend(page, { url: missingUrl, method: 'GET', headersText: '', body: '' });
  await expect(statusBar(page)).toHaveText('Response received.');
  await expect.poll(async () => (await outputText(page)).split('\n')[0] ?? '', { timeout: 20_000 }).toMatch(/^404 /);
  const missingOutput = await outputText(page);
  expect(missingOutput.split('\n').some((line) => line.startsWith('content-type:'))).toBe(true);
  expect(bodySegment(missingOutput).length).toBeGreaterThan(0);
  await expect(metaLine(page)).toHaveText(/^404 [^·]+ · \d+ ms · [\d,]+ chars$/);
});

test('http-client refuses an empty or whitespace-only URL before any fetch', async ({ page }) => {
  const cases = byName(await loadCases());
  await openStudio(page);

  // The send handler returns before fetch on an empty trimmed URL, so the
  // output box must keep its initial text through both refusals.
  for (const name of ['empty URL refused', 'whitespace-only URL refused']) {
    const entry = cases.get(name)!;
    await fillAndSend(page, { url: entry.input.url, method: entry.input.method, headersText: entry.input.headersText, body: entry.input.body });
    await expect(statusBar(page)).toHaveText('Enter a URL first.');
    await expect(outputBox(page)).toHaveText('The response will appear here.');
  }
});

test('http-client landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for http-client stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/http-client/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hc-section')).toHaveCount(0);
});
