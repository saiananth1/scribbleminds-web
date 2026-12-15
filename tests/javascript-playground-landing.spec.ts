import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts slug 'javascript-playground'
// branch, lines 233-256, reached via processDevSuite in
// src/tools/suite/dev-suite.ts lines 94-95) wraps the textarea code as
// `return (async () => { <code> })();` through the Function constructor with
// a capture console (log/info plain, warn:/error: prefixes, table formats its
// first argument), races it against a 3-second timer, appends `=> value` only
// for a non-undefined top-level return, renders throws and syntax errors as
// `Error: <message>` with no stack, and falls back to
// '(No output — use console.log(...).)' when nothing is captured. Every
// expected output below comes from
// tests/fixtures/examples/javascript-playground/cases.json, written by
// replicating that branch verbatim in
// .scratch/javascript-playground-probe/probe.mjs. Cases marked live:false
// (syntax-error wording, the 3-second timeout) are Node-verified but not
// replayed here. Replayed snippets are safe and offline: arithmetic, strings,
// objects, Promise.resolve and short timers only — no fetch, no DOM access.
const ROUTE = '/developer-tools/javascript-playground/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/javascript-playground/cases.json', import.meta.url),
);

const BANNED_PHRASES =
  /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|no network access|100% local/i;

// The rows shown in the guide's worked-example table, cell for cell.
const workedRows = [
  ['console.log(1 + 2);', '3'],
  ["console.log('first');\nconsole.log('second');", 'first\nsecond'],
  ["console.log('sum:', 1 + 2);", 'sum: 3'],
  ['console.log({ a: 1, b: [2, 3] });', '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}'],
  ["console.warn('careful');", 'warn: careful'],
  ['1 + 2;', '(No output — use console.log(...).)'],
  ['return 1 + 2;', '=> 3'],
  ["throw new Error('boom');", 'Error: boom'],
  ['console.log(await Promise.resolve(7));', '7'],
] as const;

// Names replayed in the dedicated empty-input test rather than the main loop.
const EMPTY_NAMES = ['empty input', 'whitespace only input'] as const;

interface PlaygroundCase {
  name: string;
  input: string;
  expected: string;
  live: boolean;
}

async function loadBook(): Promise<{ meta: string; noOutput: string; cases: PlaygroundCase[] }> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as {
    meta: string;
    noOutput: string;
    cases: PlaygroundCase[];
  };
}

// Raw textContent comparison: toContainText would normalise whitespace and
// could hide a stray space or line break in the captured output.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(() => page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? ''), {
      timeout: 20_000,
    })
    .toBe(expected);
}

async function fillAndRun(page: Page, input: string) {
  await page.getByLabel('Input text').fill(input);
  await page.locator('[data-wb-run]').click();
}

test('javascript-playground landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({
  page,
}) => {
  const book = await loadBook();
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer())
      uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/developer-tools\/javascript-playground\/$/,
  );
  await expect(page.getByRole('heading', { name: 'JavaScript Playground', level: 1 })).toBeVisible();

  for (const id of ['run-code', 'worked-example', 'how-output-is-captured', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.jp-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('JavaScript Playground');
  await expect(steps).toContainText('Copy output');
  await expect(
    page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]'),
  ).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The tool defines a single textarea and nothing else.
  await expect(page.locator('textarea[name="input"]')).toHaveCount(1);
  await expect(page.locator('.wb-shell select')).toHaveCount(0);

  // The guide states the mechanism plainly: code runs on this page with the
  // page's globals; it must not claim isolation or blocked network access.
  const limits = page.locator('section[aria-labelledby="limits-and-edge-cases"]');
  await expect(limits).toContainText("page's globals");
  await expect(limits).toContainText('are not blocked by this processor');
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(/sandbox/i);

  // The worked example carries the probe-verified inputs and outputs in the
  // table, cell for cell, and every table row is a fixture case.
  const byInput = new Map(book.cases.map((entry) => [entry.input, entry.expected]));
  const rows = page.locator('.jp-table tbody tr');
  await expect(rows).toHaveCount(workedRows.length);
  for (const [index, [input, output]] of workedRows.entries()) {
    expect(byInput.get(input)).toBe(output);
    const cells = rows.nth(index).locator('td');
    expect(await cells.nth(0).textContent()).toBe(input);
    expect(await cells.nth(1).textContent()).toBe(output);
  }
  await expect(page.locator('section[aria-labelledby="how-output-is-captured"]')).toContainText(
    'Five console methods are captured',
  );
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText(
    'Top-level await is awaited',
  );

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.jp-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('Timed out after 3 seconds.');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('(No output — use console.log(...).)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'JavaScript Playground', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('javascript-playground fixture snippets replay through the real controls with exact output', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const book = await loadBook();
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer())
      uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  const liveCases = book.cases.filter(
    (entry) => entry.live && !(EMPTY_NAMES as readonly string[]).includes(entry.name),
  );
  expect(liveCases.length).toBeGreaterThan(0);

  const isWebKit = test.info().project.name.includes('webkit');
  for (const [index, entry] of liveCases.entries()) {
    await fillAndRun(page, entry.input);
    // The TypeError wording for a missing console method is engine-specific:
    // V8 says "console.debug is not a function", JavaScriptCore appends the
    // call-site detail. Branch that one case; every other case is exact.
    const expected =
      isWebKit && entry.name === 'unsupported console method'
        ? "Error: console.debug is not a function. (In 'console.debug('hidden')', 'console.debug' is undefined)"
        : entry.expected;
    await expectExactOutput(page, expected);
    if (index === 0) {
      // The meta line above the output is the processor's, verbatim.
      await expect(page.locator('[data-wb-meta]')).toHaveText(book.meta);
    }
    // The processor catches snippet errors itself: they render as an
    // `Error:` line in the output, never in the workbench error slot.
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }

  // Text result with Copy output and no download link inside the output.
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-output] a[download]')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('javascript-playground empty and whitespace-only input produce the no-output line', async ({ page }) => {
  const book = await loadBook();
  await page.goto(ROUTE);

  const byName = new Map(book.cases.map((entry) => [entry.name, entry]));

  // Run a non-empty value first so the empty assertions below cannot pass
  // against a stale or never-rendered output.
  await fillAndRun(page, 'console.log(1 + 2);');
  await expectExactOutput(page, '3');

  for (const name of EMPTY_NAMES) {
    const entry = byName.get(name)!;
    expect(entry.expected).toBe(book.noOutput);
    await fillAndRun(page, entry.input);
    await expectExactOutput(page, book.noOutput);
  }

  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('javascript-playground landing reflows at tablet and desktop widths without horizontal scroll', async ({
  page,
}) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for javascript-playground stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/javascript-playground/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jp-section')).toHaveCount(0);
});
