import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, subnet-calculator branch
// at lines 436-462) reads the single text field `input` labelled
// "IPv4 CIDR (e.g. 192.168.10.25/24)" with action "Calculate Subnet"
// (src/tools/suite/registry.ts lines 2693-2703). It requires a dotted
// quad plus slash and 1-2 digit prefix, trims surrounding whitespace,
// refuses shape failures with "Enter IPv4 CIDR notation like
// 192.168.1.0/24." and range failures (octet > 255 or prefix > 32) with
// "IPv4 octets must be 0–255 and prefix 0–32.". It masks host bits off
// the typed address, forms the network as address AND mask and the
// broadcast as network OR wildcard, and returns the meta line
// `${network}/${prefix} · ${usable} usable host(s)` plus Field / Value
// rows: Network Address, Broadcast Address, Subnet Mask, Wildcard Mask,
// First Usable Host, Last Usable Host and Total / Usable IPs. Usable is
// total - 2 for /0 to /30 and is special-cased to the total itself at
// /31 (2) and /32 (1), with first/last usable equal to the network and
// broadcast addresses at those prefixes. Every expected meta and row
// below comes from tests/fixtures/examples/subnet-calculator/cases.json,
// written by replicating that branch verbatim in
// .scratch/subnet-calculator-probe/probe.mjs.
const ROUTE = '/developer-tools/subnet-calculator/';
const TITLE = 'IPv4 CIDR Subnet Calculator';
const FIELD_LABEL = 'IPv4 CIDR (e.g. 192.168.10.25/24)';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/subnet-calculator/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface SubnetExpected {
  meta: string;
  rows: string[][];
}

interface SubnetCase {
  name: string;
  input: string;
  expected: SubnetExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<SubnetCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: SubnetCase[] };
  return book.cases;
}

function byName(cases: SubnetCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// The single text field is the primary (landing-stage) field, so fill it
// by its exact label and run via [data-wb-run], the workbench submit
// selector (the action name "Calculate Subnet" is also quoted in the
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

async function expectExactSubnet(page: Page, entry: SubnetCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('subnet-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/subnet-calculator/');
});

test('subnet-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.input);
    await expectExactSubnet(page, entry);
  }
});

test('subnet-calculator refuses malformed and out-of-range input with the verbatim alert messages', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.error !== null);

  await page.goto(ROUTE);
  // One successful run first, so the error assertions run against a
  // workspace that has already rendered output once.
  await calculate(page, '192.168.10.25/24');
  await expectExactSubnet(page, byName(await loadCases()).get('host bits set in a /24 192.168.10.25/24')!);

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

test('subnet-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for subnet-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/subnet-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sc-section')).toHaveCount(0);
});
