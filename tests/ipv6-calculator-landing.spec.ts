import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('ipv6-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/ipv6-calculator/');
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
