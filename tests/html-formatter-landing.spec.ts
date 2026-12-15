import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, html-formatter branch at
// lines 754-756) delegates to formatMarkup (lines 832-854), a hand-rolled
// tokenizer, not a library call and not a DOM serializer:
//   tokens = src.replace(/>\s+</g, '><').match(/<[^>]+>|[^<]+/g) ?? []
//   each token trimmed; '</...' dedents (clamped at 0); /^<[\w]/ pushes at
//   the current depth and deepens unless the lowercased name is in the
//   fixed void set {area,base,br,col,embed,hr,img,input,link,meta,source,
//   track,wbr} or the token ends in '/>'; '<!--'/'<!'/'<?' push at the
//   current depth unchanged; anything else is a text line at that depth.
//   Lines join with '\n', returning format 'code' and meta 'Formatted HTML
//   (2-space indent).'. Because every token gets its own line, inline
//   elements are split out of sentences; because nothing parses quotes or
//   matches tag names, a '>' inside an attribute value splits the tag, a
//   '<' inside a script breaks the body, invalid HTML is never refused or
//   repaired, and empty input yields empty code text under the same meta
//   line. Every expected output below comes from
//   tests/fixtures/examples/html-formatter/cases.json, written by
//   replicating formatMarkup verbatim in
//   .scratch/html-formatter-probe/probe.mjs.
const ROUTE = '/developer-tools/html-formatter/';
const ACTION = 'HTML Formatter';
const TITLE = 'HTML Formatter';
const META = 'Formatted HTML (2-space indent).';
const casesFile = fileURLToPath(new URL('./fixtures/examples/html-formatter/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

// Names whose cases are replayed in the dedicated invalid/empty test rather
// than the main formatting replay. Empty-output cases run last there.
const INVALID_EMPTY_NAMES = [
  'invalid unclosed element',
  'invalid extra closing tag',
  'invalid mismatched closing tags',
  'invalid plain text',
  'attribute value containing greater-than',
  'script containing less-than comparison',
  'whitespace-only input',
  'empty input',
] as const;

interface HtmlCase {
  name: string;
  input: string;
  expected: string | null;
  error: string | null;
  format: string;
  meta: string;
  live: boolean;
}

async function loadCases(): Promise<HtmlCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: HtmlCase[] };
  return book.cases;
}

function byName(cases: HtmlCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. Input text is
// the only field; if it is hidden behind the landing stage, the first
// HTML Formatter click opens the workspace before filling it.
const inputField = (page: Page) => page.getByRole('textbox', { name: 'Input text', exact: true });
const formatButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function format(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await formatButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await formatButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation would hide
// the two-space-per-level indents, the trimmed text fragments and the
// split tokens this formatter produces. Null until the first run renders
// a <pre>, so an expected empty output cannot pass on the placeholder
// that is present before any run.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectExactOutput(page: Page, entry: HtmlCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch always returns the same meta line with code text.
  await expect(page.locator('[data-wb-meta]')).toHaveText(META);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('html-formatter landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = ['minified nested blocks', 'full page with doctype', 'already formatted input'];
  const limitNames = [
    'invalid unclosed element',
    'attribute value containing greater-than',
    'script containing less-than comparison',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/html-formatter\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['format-the-html', 'worked-examples', 'how-the-formatting-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.hf-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('HTML Formatter');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified input/output pairs exactly,
  // in order: input <pre> then formatted <pre> per example.
  const pairText = await page.locator('.hf-example pre').evaluateAll((pres) =>
    pres.map((pre) => pre.textContent ?? ''),
  );
  expect(pairText).toEqual(
    workedNames.flatMap((name) => [cases.get(name)!.input, cases.get(name)!.expected]),
  );

  // The rules rows state the verified quirks: inline elements are split onto
  // their own lines, void tags do not deepen following lines, and doctype
  // lines stay at the current depth.
  const how = page.locator('section[aria-labelledby="how-the-formatting-works"]');
  await expect(how).toContainText('Inline elements are not kept inline');
  await expect(how).toContainText('<meta charset="utf-8">');
  await expect(how).toContainText('<custom-card>');
  await expect(how).toContainText('trimmed only at token ends');

  // The limits rows quote the exact damaged outputs for invalid HTML, a '>'
  // inside an attribute value and a '<' inside a script body.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(META);
  await expect(limits).toContainText('stays unclosed');
  await expect(limits).toContainText('swallowed into the following text token');
  const limitSnippets = await limits.locator('.hf-limit-snippet').evaluateAll((pres) =>
    pres.map((pre) => pre.textContent ?? ''),
  );
  expect(limitSnippets.slice(0, limitNames.length)).toEqual(
    limitNames.map((name) => cases.get(name)!.expected),
  );

  // Technical detail stays in a closed disclosure, including the tokenizer
  // steps and the returned meta line.
  const details = page.locator('.hf-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain("const voidTags = new Set(['area'");
  expect(detailsText).toContain("format: 'code'");
  expect(detailsText).toContain(META);
  expect(detailsText).toContain('String(values.input');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('html-formatter replay: nested, doctype, inline, void, comment, script/style and already-formatted HTML produce the exact output', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const invalidEmpty = new Set<string>(INVALID_EMPTY_NAMES);
  const cases = (await loadCases()).filter(
    (entry) => entry.live && entry.expected !== null && !invalidEmpty.has(entry.name),
  );

  await page.goto(ROUTE);
  for (const entry of cases) {
    await format(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Code text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('html-formatter defines no refusal: invalid HTML is reformatted best-effort and empty input yields empty code text', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  // Empty-output cases run last so a stale empty output cannot mask a miss.
  for (const name of INVALID_EMPTY_NAMES) {
    const entry = cases.get(name)!;
    await format(page, entry.input);
    await expectExactOutput(page, entry);
    expect(entry.error).toBeNull();
  }
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('html-formatter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for html-formatter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/html-formatter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hf-section')).toHaveCount(0);
});
