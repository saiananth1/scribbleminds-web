import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, ip-range-to-cidr branch at
// lines 633-647 with helpers at lines 13-21) trims both fields, parses each
// dotted address with ipToInt (split on dots, Number per octet, exactly
// four integers in 0..255 or it throws `Invalid IPv4 address: <text>`),
// swaps the pair when end < start, then repeatedly emits the largest block
// that is aligned at the current address and ends at or before the end:
// block size starts at 1 and doubles while the current address is
// divisible by twice the size, the doubled block fits, and the size is
// still below 2 ** 31. Prefix is 32 minus the base-2 logarithm of the
// size. It returns one CIDR per line in ascending order plus a
// "<n> CIDR block(s) cover the range." meta line. The 2 ** 31 cap means
// the full IPv4 range prints as two /1 blocks, never a /0. The finite
// check after parsing is unreachable: ipToInt throws first for every
// empty or malformed text, so 'Enter both start and end IPv4 addresses.'
// never appears from these fields. Every expected string below comes
// from tests/fixtures/examples/ip-range-to-cidr/cases.json, written by
// replicating that branch in .scratch/ip-range-to-cidr-probe/probe.mjs.
//
// Registry (src/tools/suite/registry.ts line 3955) defines two text
// fields, start and end, with no liveRun flag; makeJellyTool defaults
// liveRun to true (line 118). FIELD_LABELS_JELLY (line 77) labels them
// 'Start' and 'End', and WorkbenchWorkflow lists both as primary landing
// fields, so both text boxes are visible before the first run click.
const ROUTE = '/developer-tools/ip-range-to-cidr/';
const ACTION = 'IP Range to CIDR';
const TITLE = 'IP Range to CIDR';
const casesFile = fileURLToPath(new URL('./fixtures/examples/ip-range-to-cidr/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface RangeInput {
  start: string;
  end: string;
}

interface RangeCase {
  name: string;
  input: RangeInput;
  expected: string | null;
  meta: string | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<RangeCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: RangeCase[] };
  return book.cases;
}

function byName(cases: RangeCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators with the exact FIELD_LABELS_JELLY labels. [data-wb-run]
// is the workbench submit selector and avoids the action name the guide
// steps also quote. Both fields are primary on the landing stage, so
// fill first, then submit once to open the workspace and convert.
const startField = (page: Page) => page.getByRole('textbox', { name: 'Start', exact: true });
const endField = (page: Page) => page.getByRole('textbox', { name: 'End', exact: true });

async function convert(page: Page, input: RangeInput) {
  await startField(page).fill(input.start);
  await endField(page).fill(input.end);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide
// a slip in the newline between blocks.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: RangeCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toBeVisible();
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta!);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('ip-range-to-cidr landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'unaligned small range 192.168.1.10 to 192.168.1.20',
    'aligned /24 range gives one /24',
    'single address gives one /32',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/ip-range-to-cidr\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['enter-two-addresses', 'worked-examples', 'how-the-blocks-are-chosen', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.irc-steps');
  await expect(steps).toContainText('Start');
  await expect(steps).toContainText('End');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('4 CIDR block(s) cover the range.');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified block lists exactly,
  // and the decomposition states why the sizes shrink at both edges.
  const snippets = await page.locator('.irc-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expected));

  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(worked).toContainText('2 + 4 + 4 + 1 = 11');
  await expect(worked).toContainText('.10 to .11');
  await expect(worked).toContainText('192.168.1.16/30');
  await expect(worked).toContainText('only five addresses remain');
  await expect(worked).toContainText('192.168.1.20/32');

  // The selection rule, the silent swap and the ascending output order
  // are stated as coded.
  const how = page.locator('section[aria-labelledby="how-the-blocks-are-chosen"]');
  await expect(how).toContainText('largest block');
  await expect(how).toContainText('swapped');
  await expect(how).toContainText('256 addresses');
  await expect(how).toContainText('ascending order');

  // Limits state the verbatim error shapes, the silent reverse handling
  // and the two-/1 full-range result instead of a /0.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Invalid IPv4 address: 192.168.1.256');
  await expect(limits).toContainText('Invalid IPv4 address: not-an-ip');
  await expect(limits).toContainText('Invalid IPv4 address: 192.168.1.10/24');
  await expect(limits).toContainText('Reversed fields are swapped silently');
  await expect(limits).toContainText('never a /0');
  await expect(limits).toContainText('0.0.0.0/1');
  await expect(limits).toContainText('128.0.0.0/1');
  await expect(limits).toContainText('192.168.001.010');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.irc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('192.168..10');
  expect(detailsText).toContain('Enter both start and end IPv4 addresses.');
  expect(detailsText).toContain('Copy output button');
  expect(detailsText).toContain('no file download');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('ip-range-to-cidr replay: single, aligned, unaligned, crossing, full-range, reversed and leading-zero cases produce the exact blocks and meta line', async ({ page }) => {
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

  // Text result: Copy output is offered, the meta line shows, no download link.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-meta]')).toBeVisible();
  expect(uploads).toEqual([]);
});

test('ip-range-to-cidr refuses invalid addresses with the verbatim processor message in the alert', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of [
    'invalid octet above 255',
    'garbage text is refused',
    'partial address with three octets is refused',
    'CIDR suffix in a field is refused',
  ]) {
    const entry = cases.get(name)!;
    await convert(page, entry.input);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText(entry.error!);
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
  }

  // Empty fields throw 'Invalid IPv4 address: ' with nothing after the
  // colon; the trailing space is normalised away in rendered text, so
  // compare the trimmed alert text against the trimmed fixture error.
  const empty = cases.get('empty fields are refused')!;
  await convert(page, empty.input);
  await expect(page.getByRole('alert')).toBeVisible();
  expect(((await page.getByRole('alert').textContent()) ?? '').trim()).toBe(empty.error!.trim());
});

test('ip-range-to-cidr landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ip-range-to-cidr stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ip-range-to-cidr/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.irc-section')).toHaveCount(0);
});
