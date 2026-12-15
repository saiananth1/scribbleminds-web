import { expectPublicGuide } from './public-guide';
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

test('extract-from-text landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/extract-from-text\/$/);
  await expect(page.getByRole('heading', { name: 'Extract URLs, Emails & Numbers', level: 1 })).toBeVisible();

  for (const id of ['choose-one-type', 'worked-examples', 'how-each-type-is-formed', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and summary wording; there is no example download.
  const steps = page.locator('.xt-steps');
  await expect(steps).toContainText('Unstructured text');
  await expect(steps).toContainText('Extract type');
  await expect(steps).toContainText('Extract Matches');
  await expect(steps).toContainText('Found 2 unique emails match(es).');
  await expect(steps).toContainText('one match per line');
  await expect(steps).toContainText('URLs (https://...)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The worked table carries the probe-verified results exactly, one row per
  // kind example, including the scheme/trailing-punctuation URL row and the
  // case-sensitive email dedupe row.
  const guideRows = await page.locator('.xt-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(guideRows).toEqual([
    ['URLs', 'See https://example.com/guides?id=7&ref=home and http://example.org/a/b#top then https://example.com/guides?id=7&ref=home again.', 'Found 2 unique urls match(es).', 'https://example.com/guides?id=7&ref=home · http://example.org/a/b#top'],
    ['URLs', 'Visit www.example.com or ftp://example.com/file, then https://example.com/page. (https://example.com/in-parens)', 'Found 2 unique urls match(es).', 'https://example.com/page. · https://example.com/in-parens'],
    ['Email addresses', 'Write to alice+news@mail.example.com, bob.smith@sub.host.co.uk and alice+news@mail.example.com again.', 'Found 2 unique emails match(es).', 'alice+news@mail.example.com · bob.smith@sub.host.co.uk'],
    ['Email addresses', 'Alice@Example.com alice@example.com ALICE@EXAMPLE.COM Bob@Example.org', 'Found 4 unique emails match(es).', 'Alice@Example.com · alice@example.com · ALICE@EXAMPLE.COM · Bob@Example.org'],
    ['#Hashtags', 'Launch #Release and #release #release_notes #2026 #café #CAFÉ end # alone', 'Found 6 unique hashtags match(es).', '#Release · #release · #release_notes · #2026 · #café · #CAFÉ'],
    ['Numbers', 'Temp -12.50 rose 42 and 3.14 then -7 again 42', 'Found 4 unique numbers match(es).', '-12.50 · 42 · 3.14 · -7'],
  ]);
  await expect(page.locator('section[aria-labelledby="how-each-type-is-formed"]')).toContainText('A bare domain');
  await expect(page.locator('section[aria-labelledby="how-each-type-is-formed"]')).toContainText('at least two letters');
  await expect(page.locator('section[aria-labelledby="how-each-type-is-formed"]')).toContainText('digits inside other');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Four kinds, one per run');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Topic_(part');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('1,250.75');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.xt-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain("/https?:\\/\\/[^\\s<>\"')\\]]+/gi");
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('/[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}/gi');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('/#[a-z0-9_\\p{L}]+/giu');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('/-?\\d+(?:\\.\\d+)?/g');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('new Set(input.match(pattern)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Extract URLs, Emails & Numbers', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
