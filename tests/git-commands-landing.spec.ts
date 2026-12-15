import { expectPublicGuide } from './public-guide';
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
const ACTION = 'Git Command Reference';
const TITLE = 'Git Command Reference';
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
// Input text field is the primary field; if it is not visible on
// arrival, open the stage with Git Command Reference first.
const queryField = (page: Page) => page.getByRole('textbox', { name: 'Input text', exact: true });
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

test('git-commands landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/git-commands\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['search-commands', 'worked-examples', 'how-matching-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.gc-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Git Command Reference');
  await expect(steps).toContainText('Command');
  await expect(steps).toContainText('What it does');
  await expect(steps).toContainText('20 command(s)');
  await expect(steps).toContainText('Undo recipes');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry probe-verified queries, meta lines and rows.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  for (const snippet of ['stash', 'git stash push', 'Shelve uncommitted work.', '2 command(s)', 'undo', 'git revert <sha>', 'git reset --soft HEAD~1', 'commit', '8 command(s)', 'git status Show', 'Show working tree status.', 'clone', '0 command(s)']) {
    await expect(examples).toContainText(snippet);
  }
  const exampleRows = await page.locator('.gc-example tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  // The clone card renders a single colspan note row instead of data
  // rows, so the data rows before it must match the fixture exactly.
  const dataRows = exampleRows.filter((row) => row.length === 2);
  expect(dataRows).toEqual(
    [
      cases.get('stash word finds push and pop')!.expected.rows.slice(1),
      cases.get('undo finds revert and reset rows')!.expected.rows.slice(1),
      cases.get('commit widens to command and description hits (incl. uncommitted)')!.expected.rows.slice(1),
      cases.get('cross-boundary git status Show matches')!.expected.rows.slice(1),
    ].flat(),
  );

  // Normalisation and substring rules are stated in the guide.
  const matching = page.locator('section[aria-labelledby="how-matching-works"]');
  await expect(matching).toContainText('git status Show working tree status.');
  await expect(matching).toContainText('surrounding spaces are not');
  await expect(matching).toContainText('Blank lists all 20');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('20 coded entries');
  await expect(limits).toContainText('clone');
  await expect(limits).toContainText('pull');
  await expect(limits).toContainText('merge');
  await expect(limits).toContainText('init');
  await expect(limits).toContainText('returns eight rows');
  await expect(limits).toContainText('uncommitted');

  // Technical detail stays in a closed disclosure with the full 20-row table.
  const details = page.locator('.gc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('input.toLowerCase()');
  expect(detailsText).toContain('${c} ${d}');
  expect(detailsText).toContain('20 entries');
  const detailsRows = await details.locator('tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  const emptyCase = cases.get('empty query returns full table')!;
  expect(detailsRows).toEqual(emptyCase.expected.rows.slice(1));

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
