import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, hex-decoder branch) removes
// every 0x/0X, then removes every character that is not a hex digit, refuses
// an odd remaining count with the verbatim message 'Hex string must have an
// even number of hex digits.', reads pairs with parseInt(pair, 16), and
// decodes with a default (lossy UTF-8) TextDecoder. Every expected output
// below comes from tests/fixtures/examples/hex-decoder/cases.json, generated
// by replicating that branch in .scratch/hex-decoder-probe/probe.mjs. The
// fixture is a test asset holding the processor's own outputs for fixed
// inputs, not a published example download.
const ROUTE = '/developer-tools/hex-decoder/';
const ACTION = 'Decode Hex';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/hex-decoder/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;
const ERROR_MESSAGE = 'Hex string must have an even number of hex digits.';

interface DecodeCase {
  name: string;
  input: string;
  expected?: string;
  error?: string;
}

interface CaseBook {
  decode: DecodeCase[];
  refusals: DecodeCase[];
}

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

// Raw textContent, not toContainText: whitespace normalisation would hide
// the tab, line feed and NUL characters the decoded bytes produce. Null
// until the first run renders a <pre>, so an expected empty output cannot
// pass on the placeholder that is present before any run.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function runDecode(page: Page, input: string) {
  await page.getByRole('textbox', { name: 'Hex input', exact: true }).fill(input);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

async function expectRefusal(page: Page, entry: DecodeCase) {
  await page.getByRole('textbox', { name: 'Hex input', exact: true }).fill(entry.input);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect
    .poll(async () => page.locator('[data-wb-error]').textContent(), { timeout: 20_000 })
    .toBe(ERROR_MESSAGE);
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  expect(entry.error).toBe(ERROR_MESSAGE);
}

test('hex-decoder landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/hex-decoder/');
});

test('hex-decoder replay: spaced, prefixed, UTF-8, lossy and empty-cleaning cases decode exactly', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();

  await page.goto(ROUTE);
  // Empty-output cases run last so an empty result cannot be mistaken for a
  // previous run's output.
  const ordered = [
    ...book.decode.filter((entry) => entry.expected !== ''),
    ...book.decode.filter((entry) => entry.expected === ''),
  ];
  for (const entry of ordered) {
    await runDecode(page, entry.input);
    await expectExactOutput(page, entry.expected!);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('hex-decoder replay: an odd cleaned digit count is refused with the verbatim error', async ({ page }) => {
  test.setTimeout(120_000);
  const book = await loadCases();

  await page.goto(ROUTE);
  // One successful run first, so the error assertions run against a workspace
  // that has already rendered output once.
  await runDecode(page, '48656c6c6f');
  await expectExactOutput(page, 'Hello');

  for (const entry of book.refusals) {
    await expectRefusal(page, entry);
  }
});

test('hex-decoder landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for hex-decoder stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/hex-decoder/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hd-section')).toHaveCount(0);
});
