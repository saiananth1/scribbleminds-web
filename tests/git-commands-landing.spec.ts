import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, git-commands branch,
// lines 424-432) filters a fixed 20-row GIT_COMMANDS table (lines 54-75):
// q = input.toLowerCase() with NO trim, then keeps rows where
// `${c} ${d}`.toLowerCase().includes(q) (all rows when q is empty), and
// returns meta `${count} command(s). Undo recipes: git restore <file>
// discards edits · git revert <sha> safely undoes a commit · git reset
// --soft HEAD~1 undoes the last commit but keeps changes staged.` plus
// rows headed Command / What it does. There is no throw in the branch:
// blank returns all 20 rows and an unknown query returns the header row
// only, both with no error. Because the query is not trimmed, padded
// text ("  stash  ", "   ") returns 0 rows while a single space returns
// all 20. Every expected meta/rows pair below comes from
// tests/fixtures/examples/git-commands/cases.json, written by
// .scratch/git-commands-probe/probe.mjs, which parses the GIT_COMMANDS
// literal from source and replicates that branch (20 coded entries
// probed). Quirks the replay pins down: "commit" also matches
// "uncommitted" (8 rows), "push" finds only git stash push, and common
// uncoded words clone/pull/merge/init find nothing.
const ROUTE = '/developer-tools/git-commands/';
const ACTION = 'Search Git commands';
const TITLE = 'Search Git commands';
const casesFile = fileURLToPath(new URL('./fixtures/examples/git-commands/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface GitCase {
  name: string;
  input: { query: string };
  expected: { meta: string; rows: string[][] };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<GitCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: GitCase[] };
  return book.cases;
}

function byName(cases: GitCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. The single
// Search command or keyword field is the primary field; if it is not visible on
// arrival, open the stage with Search Git commands first.
const queryField = (page: Page) => page.getByRole('textbox', { name: 'Search command or keyword', exact: true });
const lookupButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function lookup(page: Page, query: string) {
  if (!(await queryField(page).isVisible().catch(() => false))) {
    await lookupButton(page).click();
    await expect(queryField(page)).toBeVisible();
  }
  await queryField(page).fill(query);
  await lookupButton(page).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactResult(page: Page, entry: GitCase) {
  await expect
    .poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 })
    .toBe(entry.expected.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('git-commands landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/git-commands/');
});

test('git-commands replay: command words, description words, casing, padding and substring edges produce exact rows', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await lookup(page, entry.input.query);
    await expectExactResult(page, entry);
  }

  // Rows result: no download link is produced for the table output.
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('git-commands defines no error for blank, padded or unknown text: blank lists all 20, padded and unknown list none', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of [
    'empty query returns full table',
    'whitespace-only three spaces returns header only (no trim)',
    'padded stash with surrounding spaces returns header only (no trim)',
    'unknown query returns header only',
    'common but uncoded clone finds nothing',
  ]) {
    const entry = cases.get(name)!;
    await lookup(page, entry.input.query);
    await expectExactResult(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('git-commands landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for git-commands stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/git-commands/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gc-section')).toHaveCount(0);
});
