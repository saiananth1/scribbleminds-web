import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, github-url-parser branch at
// lines 487-509) trims the single Input text textarea, matches it against
// /^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/(.*))?$/, splits
// the rest on '/' dropping empty pieces, labels Kind from the first piece
// ('file (blob)' / 'tree' / 'commit' / 'repository root'), takes the second
// piece as Branch/ref and the remainder as Path, and returns a meta line
// plus rows (Field/Value header, Owner, Repository, Kind, Branch/ref, Path,
// Clone (HTTPS), Clone (SSH), ZIP archive, and Raw file only when both
// Branch/ref and Path are present); its text is those rows joined as
// 'Key: Value' lines. Every expected block below comes from
// tests/fixtures/examples/github-url-parser/cases.json, written by
// replicating that branch in .scratch/github-url-parser-probe/probe.mjs.
const ROUTE = '/developer-tools/github-url-parser/';
const ACTION = 'GitHub URL Parser';
const TITLE = 'GitHub URL Parser';
const ERROR_TEXT = 'Enter a github.com repository, blob, or tree URL.';
const casesFile = fileURLToPath(new URL('./fixtures/examples/github-url-parser/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

interface GhExpected {
  meta: string;
  rows: string[][];
  text: string;
}

interface GhCase {
  name: string;
  input: { input: string };
  expected: GhExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<GhCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: GhCase[] };
  return book.cases;
}

function byName(cases: GhCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. Input text is
// the sole, primary field, so it is visible on the landing stage; the first
// GitHub URL Parser click opens the workspace and parses the pasted URL.
const inputField = (page: Page) => page.getByRole('textbox', { name: 'Input text', exact: true });
const parseButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function parse(page: Page, url: string) {
  await inputField(page).fill(url);
  await parseButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the "Key: Value" lines or an em-dash placeholder.
async function preText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function tableRows(page: Page): Promise<string[][]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-output] table.wb-table tr')].map((tr) =>
      [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? ''),
    ),
  );
}

async function expectExactOutput(page: Page, entry: GhCase) {
  await expect.poll(() => tableRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-meta]')).toBeVisible();
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.expected!.meta);
  await expect.poll(() => preText(page), { timeout: 20_000 }).toBe(entry.expected!.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('github-url-parser landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/github-url-parser/');
});

test('github-url-parser replay: every URL kind and edge produces the exact meta, rows and text', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await parse(page, entry.input.input);
    await expectExactOutput(page, entry);
  }

  // Text result with Copy output and no download link in the actions.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-output] a[download]')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('github-url-parser refuses off-host, www, SSH, owner-only and empty input with the exact error', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of ['non-github host refused', 'www host refused', 'ssh form refused', 'owner only refused', 'empty input refused']) {
    const entry = cases.get(name)!;
    await parse(page, entry.input.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
  }
});

test('github-url-parser landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for github-url-parser stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/github-url-parser/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gh-section')).toHaveCount(0);
});
