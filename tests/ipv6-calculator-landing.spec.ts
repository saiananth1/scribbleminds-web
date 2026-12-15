import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, ipv6-calculator branch
// at lines 649-707) reads the single textarea field `input` labelled
// "Input text" (jelly label map, src/tools/suite/registry.ts line 68)
// with action "IPv6 Calculator" (registry.ts line 3956). It trims and
// lower-cases the address part, expands :: to eight groups, refuses
// non-8-group inputs without :: with "Enter a valid IPv6 address or
// CIDR (e.g. 2001:db8::1/64).", a :: input with more than eight written
// groups with "Invalid IPv6 address.", and a group outside hex
// 0..ffff with "Invalid IPv6 group.". Compression replaces the longest
// zero run of at least two groups (first run on a tie); with no such
// run the Compressed row repeats the padded Expanded row. The prefix
// length defaults to 128 and is clamped into 0..128 rather than
// refused. Every expected meta and row below comes from
// tests/fixtures/examples/ipv6-calculator/cases.json, written by
// replicating that branch verbatim in
// .scratch/ipv6-calculator-probe/probe.mjs.
const ROUTE = '/developer-tools/ipv6-calculator/';
const TITLE = 'IPv6 Calculator';
const FIELD_LABEL = 'Input text';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/ipv6-calculator/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface Ipv6Expected {
  meta: string;
  rows: string[][];
}

interface Ipv6Case {
  name: string;
  input: string;
  expected: Ipv6Expected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<Ipv6Case[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: Ipv6Case[] };
  return book.cases;
}

function byName(cases: Ipv6Case[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// The single textarea is the primary (landing-stage) field, so fill it
// by its exact label and run via [data-wb-run], the workbench submit
// selector (the action name "IPv6 Calculator" is also quoted in the
// guide steps, so the attribute selector avoids ambiguity).
async function calculate(page: Page, input: string) {
  await page.getByRole('textbox', { name: FIELD_LABEL, exact: true }).fill(input);
  await page.locator('[data-wb-run]').click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactIpv6(page: Page, entry: Ipv6Case) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('ipv6-calculator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('prefix input 2001:db8::1/64')!.expected!.meta).toBe(
    '2001:db8::1/64 · 18446744073709551616 addresses',
  );

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/ipv6-calculator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['enter-one-address', 'worked-examples', 'how-to-read-the-result', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real field, action, meta line and row labels; there
  // is no example download.
  const steps = page.locator('section[aria-labelledby="enter-one-address"] .ipv6-steps');
  await expect(steps).toContainText(FIELD_LABEL);
  await expect(steps).toContainText('IPv6 Calculator');
  await expect(steps).toContainText('2001:db8::1/64 · 18446744073709551616 addresses');
  await expect(steps).toContainText('Expanded');
  await expect(steps).toContainText('Compressed');
  await expect(steps).toContainText('Prefix length');
  await expect(steps).toContainText('Network address');
  await expect(steps).toContainText('Host bits');
  await expect(steps).toContainText('Total addresses');
  await expect(steps).toContainText('Groups');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verbatim rows: the full eight-group
  // form compressing to its :: form, the /64 prefix facts, and the tie
  // between two equal zero runs settling on the first.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('2001:db8::ff00:42:8329/128 · 1 addresses');
  await expect(examples).toContainText('Expanded: 2001:0db8:0000:0000:0000:ff00:0042:8329');
  await expect(examples).toContainText('Compressed: 2001:db8::ff00:42:8329');
  await expect(examples).toContainText('Groups: 8193 · 3512 · 0 · 0 · 0 · 65280 · 66 · 33577');
  await expect(examples).toContainText('2001:db8::1/64 · 18446744073709551616 addresses');
  await expect(examples).toContainText('Expanded: 2001:0db8:0000:0000:0000:0000:0000:0001');
  await expect(examples).toContainText('Network address: 2001:db8:0:0:0:0:0:0/64');
  await expect(examples).toContainText('2001:db8::1:0:0:1/128 · 1 addresses');
  await expect(examples).toContainText('Compressed: 2001:db8::1:0:0:1');

  // The how section states the coded compression threshold (no run of
  // two or more -> the Compressed row repeats Expanded) and the
  // mid-group masking behind the /56 network row.
  const how = page.locator('section[aria-labelledby="how-to-read-the-result"]');
  await expect(how).toContainText('2001:0db8:0000:0001:0001:0001:0001:0001');
  await expect(how).toContainText('2001:db8:abcd:1200:0:0:0:0/56');
  await expect(how).toContainText('fe80:0000:0000:0000:01ff:fe23:4567:890a');
  await expect(how).toContainText('fe80::1ff:fe23:4567:890a/128 · 1 addresses');

  // Limits rows quote all three verbatim refusals plus the clamped
  // /129 and the silently truncated second ::.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Enter a valid IPv6 address or CIDR (e.g. 2001:db8::1/64).');
  await expect(limits).toContainText('Invalid IPv6 address.');
  await expect(limits).toContainText('Invalid IPv6 group.');
  await expect(limits).toContainText('2001:db8::10000');
  await expect(limits).toContainText('2001:db8::gggg');
  await expect(limits).toContainText('2001:db8::1/129');
  await expect(limits).toContainText('2001:db8::1::2');

  // Technical detail stays in a closed disclosure until opened, and
  // carries the coded parseInt tails: embedded IPv4, zone id and
  // trailing group junk, plus the fractional-prefix failure.
  const details = page.locator('section[aria-labelledby="limits-and-errors"] .ipv6-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('::ffff:192');
  await expect(details).toContainText('fe80::1ff:fe23:4567:890a%eth0');
  await expect(details).toContainText('2001:db8::12');
  await expect(details).toContainText('2001:0db8:0001:0002:0003:0004:0005:0006');
  await expect(details).toContainText('/64.5');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('ipv6-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.input);
    await expectExactIpv6(page, entry);
  }
});

test('ipv6-calculator refuses malformed input with the verbatim alert messages', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.error !== null);

  await page.goto(ROUTE);
  // One successful run first, so the error assertions run against a
  // workspace that has already rendered output once.
  await calculate(page, '2001:db8::1/64');
  await expectExactIpv6(page, byName(await loadCases()).get('prefix input 2001:db8::1/64')!);

  for (const entry of cases) {
    await calculate(page, entry.input);
    const alert = page.getByRole('alert');
    await expect
      .poll(async () => alert.textContent(), { timeout: 20_000 })
      .toBe(entry.error!);
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(entry.error!);
  }
});

test('ipv6-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ipv6-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ipv6-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ipv6-section')).toHaveCount(0);
});
