import { expectPublicGuide } from './public-guide';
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

test('hex-decoder landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/hex-decoder\/$/);
  await expect(page.getByRole('heading', { name: 'Hex to Text Decoder', level: 1 })).toBeVisible();

  for (const id of ['decode-hex', 'worked-examples', 'how-decoding-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.hd-steps');
  await expect(steps).toContainText('Hex input');
  await expect(steps).toContainText('Decode Hex');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified before/after pairs exactly.
  const pairText = await page.locator('.hd-case .hd-pair pre').evaluateAll((pres) =>
    pres.map((pre) => pre.textContent ?? ''),
  );
  expect(pairText).toEqual([
    '48 65 6c 6c 6f',
    'Hello',
    '0x48 0x65 0x6c 0x6c 0x6f',
    'Hello',
    '636166c3a9',
    'café',
  ]);

  // The internal-0x rule, the stripped-G behaviour and the verbatim refusal
  // are stated in the guide.
  await expect(page.locator('section[aria-labelledby="how-decoding-works"]')).toContainText('410x42');
  await expect(page.locator('section[aria-labelledby="how-decoding-works"]')).toContainText('e282ac');
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(ERROR_MESSAGE);
  await expect(limits).toContainText('deadbeef');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.hd-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('parseInt(pair, 16)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('[^0-9a-f]');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Hex to Text Decoder', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
