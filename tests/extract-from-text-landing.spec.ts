import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-suite.ts, extract-from-text branch) is:
//   const kind = String(values.kind || 'urls');
//   patterns: urls     /https?:\/\/[^\s<>"')\]]+/gi
//             emails   /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi
//             hashtags /#[a-z0-9_\p{L}]+/giu
//             numbers  /-?\d+(?:\.\d+)?/g
//   const matches = [...new Set(input.match(patterns[kind] ?? patterns.urls) ?? [])];
//   meta: `Found ${matches.length} unique ${kind} match(es).`
//   text: matches.join('\n') || '(No matches found)'
// One kind is extracted per run; the other kinds in the same text are ignored.
// Every expected value below comes from
// tests/fixtures/examples/extract-from-text/cases.json, verified by replicating
// that logic verbatim in .scratch/extract-from-text-probe/ (30/30 cases OK).
// URLs require http(s):// and keep trailing . , ! ? ; but stop at whitespace or
// <>"')]; emails are ASCII-only and must end in a full stop plus at least two
// letters, with no dot-placement check; hashtags allow Unicode letters but not
// Unicode digits or combining marks; numbers are ASCII digits with an optional
// attached minus and decimal part, with no grouping, exponent or boundary check.
// Dedupe is by exact spelling (Set), first-seen order, no lowercasing.
const ROUTE = '/text-tools/extract-from-text/';

type Kind = 'urls' | 'emails' | 'hashtags' | 'numbers';

interface ExtractCase {
  name: string;
  kind: Kind;
  input: string;
  meta: string;
  text: string;
}

async function loadCases(): Promise<ExtractCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/extract-from-text/cases.json', import.meta.url)), 'utf8'),
  ) as ExtractCase[];
}

async function runExtract(page: Page, input: string, kind: Kind) {
  await page.getByLabel('Unstructured text').fill(input);
  // The kind select is secondary: hidden until the first run opens the workspace.
  const kindSelect = page.locator('select[name="kind"]');
  if (!(await kindSelect.isVisible())) {
    await page.getByRole('button', { name: 'Extract Matches', exact: true }).click();
    await expect(kindSelect).toBeVisible();
    await page.getByLabel('Unstructured text').fill(input);
  }
  await kindSelect.selectOption(kind);
  await page.getByRole('button', { name: 'Extract Matches', exact: true }).click();
}

// Raw textContent, not toContainText: the output is one match per line, and
// whitespace normalisation would hide the line breaks.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectMatches(page: Page, expected: ExtractCase) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  // Poll the text too: consecutive cases can share a meta shape while output lags a render.
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('extract-from-text landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/extract-from-text/');
});

test('extract-from-text worked examples replay through the real controls with exact meta and text for every kind', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  for (const expected of await loadCases()) {
    await runExtract(page, expected.input, expected.kind);
    await expectMatches(page, expected);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('extract-from-text defines no refusal for empty text: every kind returns the no-matches placeholder', async ({ page }) => {
  await page.goto(ROUTE);

  for (const kind of ['urls', 'emails', 'hashtags', 'numbers'] as Kind[]) {
    await runExtract(page, '', kind);
    await expectMatches(page, {
      name: `empty-${kind}`,
      kind,
      input: '',
      meta: `Found 0 unique ${kind} match(es).`,
      text: '(No matches found)',
    });
  }

  // Match-free text gives the same zero result for the selected kind.
  await runExtract(page, 'www.example.com and ftp://example.com/file only', 'urls');
  await expectMatches(page, {
    name: 'match-free-urls',
    kind: 'urls',
    input: 'www.example.com and ftp://example.com/file only',
    meta: 'Found 0 unique urls match(es).',
    text: '(No matches found)',
  });

  await runExtract(page, 'a@localhost and x@y.z only', 'emails');
  await expectMatches(page, {
    name: 'match-free-emails',
    kind: 'emails',
    input: 'a@localhost and x@y.z only',
    meta: 'Found 0 unique emails match(es).',
    text: '(No matches found)',
  });

  await runExtract(page, 'no digits here, just words', 'numbers');
  await expectMatches(page, {
    name: 'match-free-numbers',
    kind: 'numbers',
    input: 'no digits here, just words',
    meta: 'Found 0 unique numbers match(es).',
    text: '(No matches found)',
  });

  await runExtract(page, 'plain text # alone', 'hashtags');
  await expectMatches(page, {
    name: 'match-free-hashtags',
    kind: 'hashtags',
    input: 'plain text # alone',
    meta: 'Found 0 unique hashtags match(es).',
    text: '(No matches found)',
  });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('extract-from-text landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for extract-from-text stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/extract-from-text/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.xt-section')).toHaveCount(0);
});
