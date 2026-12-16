import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, git-branch-name branch at
// lines 446-452, with toWords at lines 9-11) builds one plain-text line:
//   [type, ticket, desc].filter(Boolean).join('/'), returned with the
//   fixed meta line 'Branch name generated.' and no file download.
// Type is free text used verbatim (empty falls back to 'feat'); Ticket ID
// is trimmed, each character outside [A-Za-z0-9-] becomes '-', and
// leading/trailing hyphens are stripped, case preserved; the description
// slug lowercases words found by camelCase breaks and runs of
// whitespace/underscore/hyphen/dot/slash, joins them with '-', deletes
// every character outside [a-z0-9-], slices to 50 characters, then strips
// trailing hyphens. There is no randomness, suffix or refusal: an
// all-empty run yields 'feat', not 'feat/unnamed-change'. Every expected
// name below comes from tests/fixtures/examples/git-branch-name/cases.json,
// written by replicating that branch in
// .scratch/git-branch-name-probe/probe.mjs. The one processor-only case
// (live:false — an empty description falling back to a values.input this
// page has no field for) is documented there, not replayed.
const ROUTE = '/developer-tools/git-branch-name/';
const ACTION = 'Git Branch Name Generator';
const TITLE = 'Git Branch Name Generator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/git-branch-name/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface BnInput {
  type: string;
  ticket: string;
  description: string;
  input?: string;
}

interface BnCase {
  name: string;
  input: BnInput;
  expected: string | null;
  meta: string | null;
  error: string | null;
  format: string;
  live: boolean;
}

async function loadCases(): Promise<BnCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: BnCase[] };
  return book.cases;
}

function byName(cases: BnCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the
// landing stage only the primary Description field shows; Type and
// Ticket ID are secondary fields hidden until the first
// Git Branch Name Generator click opens the workspace, so open the
// stage first and wait for the Type field before touching them.
const descriptionField = (page: Page) => page.getByRole('textbox', { name: 'Description', exact: true });
const typeField = (page: Page) => page.getByRole('textbox', { name: 'Type', exact: true });
const ticketField = (page: Page) => page.getByRole('textbox', { name: 'Ticket ID', exact: true });
const runButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function generate(page: Page, input: BnInput) {
  await descriptionField(page).fill(input.description);
  if (!(await typeField(page).isVisible())) {
    await runButton(page).click();
    await expect(typeField(page)).toBeVisible();
  }
  await typeField(page).fill(input.type);
  await ticketField(page).fill(input.ticket);
  await descriptionField(page).fill(input.description);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide
// a slip in the verbatim Type segment (trailing space, spaces-only) or in
// the leading hyphen of a slug such as '-add-login'.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: BnCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toBeVisible();
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta!);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('git-branch-name landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/git-branch-name/');
});

test('git-branch-name replay: segment combinations, ticket cleaning, slug rules, verbatim type and the 50-character cap produce the exact name', async ({ page }) => {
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
    await generate(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Plain-text result: Copy output is offered, the meta line shows, no download link.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-meta]')).toBeVisible();
  expect(uploads).toEqual([]);
});

test('git-branch-name empty case as coded: empty segments drop out and an all-empty run yields feat, not feat/unnamed-change', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of [
    'empty description keeps type and ticket only',
    'separators-only description omitted',
    'all fields empty gives feat only',
    'empty type falls back to feat with ticket and description',
  ]) {
    const entry = cases.get(name)!;
    await generate(page, entry.input);
    await expectExactOutput(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
  // The exact assertions above pin the all-empty output to 'feat'.
  expect(cases.get('all fields empty gives feat only')!.expected).toBe('feat');
});

test('git-branch-name landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for git-branch-name stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/git-branch-name/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bn-section')).toHaveCount(0);
});
