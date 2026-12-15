import { expectPublicGuide } from './public-guide';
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

test('hashtag-organizer landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/social-tools\/hashtag-organizer\/$/);
  await expect(page.getByRole('heading', { name: 'Hashtag Cleaner & Organizer', level: 1 })).toBeVisible();

  for (const id of ['paste-tags-organize', 'worked-examples', 'how-a-token-becomes-a-hashtag', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real control and summary wording; there is no example download.
  const steps = page.locator('.ho-steps');
  await expect(steps).toContainText('Keywords or hashtags');
  await expect(steps).toContainText('Organize Hashtags');
  await expect(steps).toContainText('4 unique hashtag(s)');
  await expect(steps).toContainText('separated by single spaces');
  await expect(steps).toContainText('no sort, lowercase, grouping or');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The worked table carries the probe-verified results exactly, including
  // the bare-word, case-duplicate, double-# and prose-becomes-tags rows.
  const guideRows = await page.locator('.ho-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(guideRows).toEqual([
    ['webdev, #Privacy, browserTools, #webdev, offlineFirst', '4 unique hashtag(s)', '#webdev #Privacy #browserTools #offlineFirst'],
    ['#GoldenHour #goldenhour GOLDENHOUR GoldenHour #CityLights', '2 unique hashtag(s)', '#GoldenHour #CityLights'],
    ['##HiddenGems, nightMarket street-photography #2026!', '5 unique hashtag(s)', '#HiddenGems #nightMarket #street #photography #2026'],
    ['hello brave new world', '4 unique hashtag(s)', '#hello #brave #new #world'],
    ['#Café #CAFÉ café #naïve2 #٣tags #日本語', '4 unique hashtag(s)', '#Café #naïve2 #٣tags #日本語'],
  ]);
  await expect(page.locator('section[aria-labelledby="how-a-token-becomes-a-hashtag"]')).toContainText('nothing is checked before the');
  await expect(page.locator('section[aria-labelledby="how-a-token-becomes-a-hashtag"]')).toContainText('#self-care');
  await expect(page.locator('section[aria-labelledby="how-a-token-becomes-a-hashtag"]')).toContainText('gives nothing');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('No sorting and no grouping');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Every word counts');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('ana@example.com');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('3.14');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.ho-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('input.match(/#?[\\p{L}\\p{N}_]+/gu)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain("token.replace(/^#+/, '')");
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('clean.toLowerCase()');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain("tags.join(' ')");
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('clean.length > 1');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('combining acute U+0301');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Hashtag Cleaner & Organizer', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
