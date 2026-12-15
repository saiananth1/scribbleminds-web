import { expectPublicGuide } from './public-guide';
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

test('git-branch-name landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'feat with ticket and description',
    'fix without ticket',
    'feat with padded ticket and camelCase description',
    'description punctuation removed not hyphenated',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/git-branch-name\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['build-the-branch-name', 'worked-examples', 'how-the-branch-name-is-assembled', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.bn-steps');
  await expect(steps).toContainText('Description');
  await expect(steps).toContainText('Git Branch Name Generator');
  await expect(steps).toContainText('Type');
  await expect(steps).toContainText('Ticket ID');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified branch names exactly.
  const snippets = await page.locator('.bn-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expected));

  // Assembly rows state the verified segment, ticket, slug and cap rules.
  const assembly = page.locator('section[aria-labelledby="how-the-branch-name-is-assembled"]');
  await expect(assembly).toContainText('PROJ--123');
  await expect(assembly).toContainText('helloworld');
  await expect(assembly).toContainText('parse-httpserver');
  await expect(assembly).toContainText('fix--rocket-launch');
  await expect(assembly).toContainText('-add-login');
  await expect(assembly).toContainText('50 characters');
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('feat/PROJ-123');
  await expect(limits).toContainText('unnamed-change');
  await expect(limits).toContainText('not validated');
  await expect(limits).toContainText('PROJ!!123');
  await expect(limits).toContainText('.lock');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.bn-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('${[type, ticket, desc]');
  expect(detailsText).toContain('Branch name generated.');
  expect(detailsText).toContain('Copy output button');
  expect(detailsText).toContain('no file download');
  expect(detailsText).toContain('unnamed-change');
  expect(detailsText).toContain('toLowerCase()');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
