import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, html-minifier branch at
// lines 705-712, html ternary at line 709) is a hand-rolled regex chain,
// not a library call:
//   .replace(/<!--[\s\S]*?-->/g, '')
//   .replace(/>\s+</g, '><')
//   .replace(/\s{2,}/g, ' ')
//   .trim()
// returning { meta: `Minified ${input.length} → ${min.length} chars.`,
// text, format: 'code' }. Because no HTML is parsed, every comment
// including conditional ones goes, whitespace between > and < is deleted
// even between inline elements, only runs of 2+ whitespace collapse (a
// single newline or tab in text survives), attribute quotes and optional
// tags are kept, script/style/pre/textarea content and attribute values
// are unprotected (a // line comment in a script swallows the next line,
// pre content flattens), invalid HTML is minified best-effort (never
// refused), and empty input yields empty code text. The meta line counts
// are dynamic, so each case in the fixture book carries its own meta.
// Every expected output below comes from
// tests/fixtures/examples/html-minifier/cases.json, written by replicating
// that branch verbatim in .scratch/html-minifier-probe/probe.mjs
// (all-ASCII cases, so the probed char counts equal the byte counts).
const ROUTE = '/developer-tools/html-minifier/';
const ACTION = 'Minify HTML';
const TITLE = 'HTML Markup Minifier';
const casesFile = fileURLToPath(new URL('./fixtures/examples/html-minifier/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

// Names whose cases are replayed in the dedicated damage/empty test rather
// than the main minification replay.
const DAMAGE_EMPTY_NAMES = [
  'invalid missing closing tags',
  'invalid plain text',
  'unterminated comment passes through',
  'space between inline elements removed',
  'newline between inline tags removed',
  'pre content flattened',
  'textarea content flattened',
  'script line comment swallows next line',
  'script string space run collapsed',
  'style content runs collapsed but css kept',
  'conditional comment removed',
  'comment between words merges them',
  'comment markers inside attribute value removed',
  'angle brackets inside attribute value joined',
  'attribute value space runs collapsed',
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

// Role locators only: the guide text repeats the same words. HTML markup
// is the only field; if it is hidden behind the landing stage, the first
// Minify HTML click opens the workspace before filling it.
const inputField = (page: Page) => page.getByRole('textbox', { name: 'HTML markup', exact: true });
const minifyButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function minify(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await minifyButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await minifyButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation would hide
// the single newline this minifier keeps in text and inside pre/script
// output, and the ones it removes between > and <. Null until the first
// run renders a <pre>, so an expected empty output cannot pass on the
// placeholder that is present before any run.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectExactOutput(page: Page, entry: HtmlCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch always returns code text with a per-run Minified N → M meta.
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('html-minifier landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = ['formatted snippet with comment', 'formatted document with list', 'attributes and text space runs'];
  const limitNames = [
    'invalid missing closing tags',
    'space between inline elements removed',
    'pre content flattened',
    'script line comment swallows next line',
    'style content runs collapsed but css kept',
    'conditional comment removed',
    'attribute value space runs collapsed',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/html-minifier\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['minify-the-html', 'worked-examples', 'how-the-minification-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.hm-steps');
  await expect(steps).toContainText('HTML markup');
  await expect(steps).toContainText('Minify HTML');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified input/output pairs exactly,
  // in order: input <pre> then minified <pre> per example, with the counts
  // from the per-run meta line in each caption.
  const pairText = await page.locator('.hm-example pre').evaluateAll((pres) =>
    pres.map((pre) => pre.textContent ?? ''),
  );
  expect(pairText).toEqual(
    workedNames.flatMap((name) => [cases.get(name)!.input, cases.get(name)!.expected]),
  );
  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(worked).toContainText('66 → 46');
  await expect(worked).toContainText('144 → 119');
  await expect(worked).toContainText('71 → 61');

  // The rules rows state the verified quirks: every comment goes (even
  // conditional ones), whitespace between > and < is deleted outright,
  // runs of 2+ collapse but a single whitespace character survives, and
  // quotes and optional tags are never rewritten.
  const how = page.locator('section[aria-labelledby="how-the-minification-works"]');
  await expect(how).toContainText('All comments are removed first');
  await expect(how).toContainText('Runs of two or more whitespace characters collapse to one space');
  await expect(how).toContainText('single whitespace character is otherwise left exactly as typed');
  await expect(how).toContainText('never rewritten');
  await expect(how).toContainText('class="note"');
  await expect(how).toContainText('An unterminated comment is left in place');

  // The limits rows quote the exact damaged outputs for invalid HTML, the
  // inline-element space, flattened pre content, the script line comment,
  // un-minified style content, the conditional comment and attribute
  // value runs, in that order.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Minified N → M chars.');
  await expect(limits).toContainText('Missing closing tags stay missing');
  await expect(limits).toContainText('space between two tags is removed even between inline elements');
  await expect(limits).toContainText('Formatted content in pre (and textarea) is flattened');
  await expect(limits).toContainText('A script line comment swallows the next line of code');
  await expect(limits).toContainText('Minified 0 → 0 chars.');
  const limitSnippets = await limits.locator('.hm-limit-snippet').evaluateAll((pres) =>
    pres.map((pre) => pre.textContent ?? ''),
  );
  expect(limitSnippets.slice(0, limitNames.length)).toEqual(
    limitNames.map((name) => cases.get(name)!.expected),
  );

  // Technical detail stays in a closed disclosure, including the exact
  // replacement chain and the returned meta line.
  const details = page.locator('.hm-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain(String.raw`.replace(/<!--[\s\S]*?-->/g`);
  expect(detailsText).toContain(".replace(/>\\s+</g, '><')");
  expect(detailsText).toContain(".replace(/\\s{2,}/g, ' ')");
  expect(detailsText).toContain("format: 'code'");
  expect(detailsText).toContain('Minified ${input.length} → ${min.length} chars.');
  expect(detailsText).toContain('String(values.input');
  expect(detailsText).toContain('html-minifier');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('html-minifier replay: formatted, document, attribute, comment and already-minified HTML produce the exact output', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const damageEmpty = new Set<string>(DAMAGE_EMPTY_NAMES);
  const cases = (await loadCases()).filter(
    (entry) => entry.live && entry.expected !== null && !damageEmpty.has(entry.name),
  );

  await page.goto(ROUTE);
  for (const entry of cases) {
    await minify(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Code text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('html-minifier defines no refusal or protection: invalid HTML and unprotected content are minified damaged and empty input yields empty code text', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  // Empty-output cases run last so a stale empty output cannot mask a miss.
  for (const name of DAMAGE_EMPTY_NAMES) {
    const entry = cases.get(name)!;
    await minify(page, entry.input);
    await expectExactOutput(page, entry);
    expect(entry.error).toBeNull();
  }
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('html-minifier landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for html-minifier stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/html-minifier/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hm-section')).toHaveCount(0);
});
