import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, css-formatter branch at
// lines 758-769) is a hand-rolled regex chain, not a library call:
//   .replace(/\{\s*/g, ' {\n  ')
//   .replace(/;\s*/g, ';\n  ')
//   .replace(/:\s+/g, ': ')
//   .replace(/\s*\}\s*/g, '\n}\n')
//   .replace(/\n{3,}/g, '\n\n')
//   .split('\n').map((l) => l.replace(/\s+/g, ' ').trim())
//     .filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n')
//   .replace(/;\n}/g, ';\n}')
//   .trim()
// returning { text, format: 'code', meta: 'Formatted CSS (one declaration
// per line).' }. Because each line is trimmed, the two-space indents the
// chain inserts never survive; because nothing parses the input, invalid
// CSS is reformatted best-effort (never refused), strings and comments are
// split at any brace/semicolon inside them, and empty input yields empty
// code text under the same meta line. Every expected output below comes
// from tests/fixtures/examples/css-formatter/cases.json, written by
// replicating that branch verbatim in .scratch/css-formatter-probe/probe.mjs.
const ROUTE = '/developer-tools/css-formatter/';
const ACTION = 'CSS Formatter';
const TITLE = 'CSS Formatter';
const META = 'Formatted CSS (one declaration per line).';
const casesFile = fileURLToPath(new URL('./fixtures/examples/css-formatter/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

// Names whose cases are replayed in the dedicated invalid/empty test rather
// than the main formatting replay.
const INVALID_EMPTY_NAMES = [
  'invalid missing closing brace',
  'invalid plain text',
  'invalid extra closing brace',
  'string containing semicolon and brace',
  'whitespace-only input',
  'empty input',
] as const;

interface CssCase {
  name: string;
  input: string;
  expected: string | null;
  error: string | null;
  format: string;
  meta: string;
  live: boolean;
}

async function loadCases(): Promise<CssCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: CssCase[] };
  return book.cases;
}

function byName(cases: CssCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. Input text is
// the only field; if it is hidden behind the landing stage, the first
// CSS Formatter click opens the workspace before filling it.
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
// the missing indents, the blank line between consecutive closing braces
// and the compact colons this formatter produces. Null until the first run
// renders a <pre>, so an expected empty output cannot pass on the
// placeholder that is present before any run.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectExactOutput(page: Page, entry: CssCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch always returns the same meta line with code text.
  await expect(page.locator('[data-wb-meta]')).toHaveText(META);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('css-formatter landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = ['minified one-liner', 'media query minified', 'already formatted input'];
  const limitNames = [
    'invalid missing closing brace',
    'string containing semicolon and brace',
    'comment containing braces',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/css-formatter\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['format-the-css', 'worked-examples', 'how-the-formatting-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.cf-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('CSS Formatter');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified input/output pairs exactly,
  // in order: input <pre> then formatted <pre> per example.
  const pairText = await page.locator('.cf-example pre').evaluateAll((pres) =>
    pres.map((pre) => pre.textContent ?? ''),
  );
  expect(pairText).toEqual(
    workedNames.flatMap((name) => [cases.get(name)!.input, cases.get(name)!.expected]),
  );

  // The rules rows state the verified quirks: compact colons stay compact,
  // no indentation survives, and no semicolon is invented.
  const how = page.locator('section[aria-labelledby="how-the-formatting-works"]');
  await expect(how).toContainText('display:flex');
  await expect(how).toContainText('--brand:#2251ff');
  await expect(how).toContainText('No indentation survives');
  await expect(how).toContainText('never adds or removes a semicolon');

  // The limits rows quote the exact damaged outputs for invalid CSS, a
  // string containing a semicolon/brace and a comment containing braces.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(META);
  await expect(limits).toContainText('missing closing brace stays missing');
  await expect(limits).toContainText('The string is left open');
  const limitSnippets = await limits.locator('.cf-limit-snippet').evaluateAll((pres) =>
    pres.map((pre) => pre.textContent ?? ''),
  );
  expect(limitSnippets.slice(0, limitNames.length)).toEqual(
    limitNames.map((name) => cases.get(name)!.expected),
  );

  // Technical detail stays in a closed disclosure, including the exact
  // replacement chain and the returned meta line.
  const details = page.locator('.cf-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('.replace(/\\{\\s*/g');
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

test('css-formatter replay: minified, media, nested, comment, pseudo and already-formatted CSS produce the exact output', async ({ page }) => {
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

test('css-formatter defines no refusal: invalid CSS is reformatted damaged and empty input yields empty code text', async ({ page }) => {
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

test('css-formatter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for css-formatter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/css-formatter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cf-section')).toHaveCount(0);
});
