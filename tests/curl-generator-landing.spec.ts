import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, curl-generator branch at
// lines 629-637) builds two lines — `curl -X ${method} "${url}"` and a fixed
// `  -H "Content-Type: application/json"` — plus a `  -d '...'` line only
// when the method is not GET/HEAD and the trimmed body is non-empty, joined
// by ' \\\n'. The URL is inserted verbatim between double quotes (no
// escaping); in the body each single quote becomes '\'' and nothing else
// changes. A blank URL throws 'Enter a URL.'; there is no meta line. Every
// expected command below comes from
// tests/fixtures/examples/curl-generator/cases.json, written by replicating
// that branch in .scratch/curl-generator-probe/probe.mjs. The processor-only
// cases (live:false — missing/lowercase/untrimmed method and HEAD, which is
// not in the select) are documented there, not replayed.
const ROUTE = '/developer-tools/curl-generator/';
const ACTION = 'Build cURL';
const TITLE = 'cURL Command Builder';
const ERROR_TEXT = 'Enter a URL.';
const casesFile = fileURLToPath(new URL('./fixtures/examples/curl-generator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface CurlInput {
  url: string;
  method: string;
  body: string;
}

interface CurlCase {
  name: string;
  input: CurlInput;
  expected: string | null;
  error: string | null;
  format: string;
  live: boolean;
}

async function loadCases(): Promise<CurlCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: CurlCase[] };
  return book.cases;
}

function byName(cases: CurlCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only the primary Endpoint URL field shows; HTTP method and the body
// field are secondary fields hidden until the first Build cURL click opens
// the workspace, so open the stage first and wait for the combobox signal
// before touching them.
const urlField = (page: Page) => page.getByRole('textbox', { name: 'Endpoint URL', exact: true });
const methodSelect = (page: Page) => page.getByRole('combobox', { name: 'HTTP method', exact: true });
const bodyField = (page: Page) => page.getByRole('textbox', { name: 'JSON request body (optional)', exact: true });
const buildButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function build(page: Page, input: CurlInput) {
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
// spacing slip in the " \" line joins, the two-space indents or the quotes.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: CurlCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch returns code text with no meta line, so no meta row is shown.
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('curl-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/curl-generator/');
});

test('curl-generator replay: every method, body on/off, GET omission, trimming and quote edges produce the exact command', async ({ page }) => {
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

test('curl-generator refuses an empty or whitespace-only URL with the exact error', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of ['empty URL refused', 'whitespace-only URL refused']) {
    const entry = cases.get(name)!;
    await build(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
  }
});

test('curl-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for curl-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/curl-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cg-section')).toHaveCount(0);
});
