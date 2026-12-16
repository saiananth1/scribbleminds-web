import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/social-suite.ts, hashtag-organizer branch) is:
//   const raw = input.match(/#?[\p{L}\p{N}_]+/gu) ?? [];
//   clean = `#${token.replace(/^#+/, '')}`; key = clean.toLowerCase();
//   if (!seen.has(key) && clean.length > 1) { seen.add(key); tags.push(clean); }
//   meta: `${tags.length} unique hashtag(s)`
//   text: tags.join(' ')
// There is only one field (Keywords or hashtags) and no dedupe, sort,
// lowercase or grouping option: order and casing are first-seen, and the
// comparison key alone is lowercased. Every expected value below comes from
// tests/fixtures/examples/hashtag-organizer/cases.json, verified by
// replicating that logic verbatim in .scratch/hashtag-organizer-probe/
// (16/16 cases OK). Tokens are runs of Unicode letters, Unicode numbers or
// underscores with an optional leading #, matched anywhere in the text, so
// punctuation, symbols and emoji end a token and the next run starts a new
// tag; every such run in ordinary prose becomes a tag. Empty or
// punctuation-only input matches nothing: meta is 0 and the text is empty.
const ROUTE = '/social-tools/hashtag-organizer/';

interface HashtagCase {
  name: string;
  input: string;
  meta: string;
  text: string;
}

async function loadCases(): Promise<HashtagCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/hashtag-organizer/cases.json', import.meta.url)), 'utf8'),
  ) as HashtagCase[];
}

async function runOrganize(page: Page, input: string) {
  const field = page.getByRole('textbox', { name: 'Keywords or hashtags', exact: true });
  // The textarea is the primary field, but open the workspace stage first
  // if it is ever hidden behind it.
  if (!(await field.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Organize Hashtags', exact: true }).click();
    await expect(field).toBeVisible();
  }
  await field.fill(input);
  await page.getByRole('button', { name: 'Organize Hashtags', exact: true }).click();
}

// Raw textContent, not toContainText: the output is one space-separated
// line, and whitespace normalisation would hide empty or spacing changes.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectTags(page: Page, expected: HashtagCase) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  // Poll the text too: consecutive cases can share a meta shape while output lags a render.
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('hashtag-organizer landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/social-tools/hashtag-organizer/');
});

test('hashtag-organizer worked examples replay through the real controls with exact meta and text', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  for (const expected of await loadCases()) {
    await runOrganize(page, expected.input);
    await expectTags(page, expected);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('hashtag-organizer defines no error for empty or punctuation-only text: it returns zero tags and empty output', async ({ page }) => {
  await page.goto(ROUTE);

  await runOrganize(page, '');
  await expectTags(page, { name: 'empty', input: '', meta: '0 unique hashtag(s)', text: '' });

  await runOrganize(page, '# ! ? , ; ## --- ...');
  await expectTags(page, {
    name: 'punctuation-only',
    input: '# ! ? , ; ## --- ...',
    meta: '0 unique hashtag(s)',
    text: '',
  });

  await runOrganize(page, '# ##');
  await expectTags(page, { name: 'hash-only', input: '# ##', meta: '0 unique hashtag(s)', text: '' });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('hashtag-organizer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for hashtag-organizer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/hashtag-organizer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ho-section')).toHaveCount(0);
});
