import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, the branch shared by
// nanoid-generator and random-string at lines 552-569) draws each character
// from a Uint32Array filled by crypto.getRandomValues and maps it with
// alph[v % alph.length]. There is no rejection step and no Math.random call
// in that branch. Length and count are clamped (4-128 / 1-50) after an
// empty-or-zero fallback to 21 / 5 (note: the count fallback 5 differs from
// this tool's registry initial Quantity 8), so the branch refuses nothing.
// Output is nondeterministic by design: no case here asserts exact
// characters. Every structural expectation comes from
// tests/fixtures/examples/nanoid-generator/cases.json, verified by
// replicating that branch in .scratch/nanoid-generator-probe/probe.mjs.
const ROUTE = '/developer-tools/nanoid-generator/';
const ACTION = 'Generate NanoIDs';
const TITLE = 'NanoID Bulk Generator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/nanoid-generator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface NanoInput {
  length: string;
  count: string;
  alphabet: string;
}

interface NanoCase {
  name: string;
  input: NanoInput;
  expected: { meta: string; lines: number; lineLength: number; pattern: string };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<NanoCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: NanoCase[] };
  return book.cases;
}

function byName(cases: NanoCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only ID length (the first number field) shows; Quantity and
// Character set are secondary fields hidden until the first Generate NanoIDs
// click opens the workspace, so open the stage first and wait for the
// spinbutton signal before touching them. Runs go through [data-wb-run].
const lengthField = (page: Page) => page.getByRole('spinbutton', { name: 'ID length', exact: true });
const countField = (page: Page) => page.getByRole('spinbutton', { name: 'Quantity', exact: true });
const alphabetSelect = (page: Page) => page.getByRole('combobox', { name: 'Character set', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');
const actionButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function ensureWorkspace(page: Page) {
  if (!(await countField(page).isVisible())) {
    await runButton(page).click();
    await expect(countField(page)).toBeVisible();
  }
  await expect(alphabetSelect(page)).toBeVisible();
}

async function generate(page: Page, input: NanoInput) {
  await ensureWorkspace(page);
  await lengthField(page).fill(input.length);
  await countField(page).fill(input.count);
  await alphabetSelect(page).selectOption(input.alphabet);
  await runButton(page).click();
}

// Raw textContent, not toContainText: line breaks separate the IDs.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function metaText(page: Page): Promise<string | null> {
  return page.locator('[data-wb-meta]').textContent();
}

function structureMatches(text: string | null, entry: NanoCase): boolean {
  if (text === null) return false;
  const lines = text.split('\n');
  if (lines.length !== entry.expected.lines) return false;
  const pattern = new RegExp(entry.expected.pattern);
  return lines.every((line) => line.length === entry.expected.lineLength && pattern.test(line));
}

// Poll on meta + structure together: consecutive cases can share a meta
// line, so meta alone could pass on the previous run's output before the
// new run lands.
async function expectStructuralOutput(page: Page, entry: NanoCase) {
  await expect
    .poll(
      async () => {
        const meta = await metaText(page);
        const text = await outputText(page);
        return meta === entry.expected.meta && structureMatches(text, entry);
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.expected.meta);
  const lines = (await outputText(page))!.split('\n');
  expect(lines).toHaveLength(entry.expected.lines);
  const pattern = new RegExp(entry.expected.pattern);
  for (const line of lines) {
    expect(line).toHaveLength(entry.expected.lineLength);
    expect(line).toMatch(pattern);
  }
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('nanoid-generator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/nanoid-generator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['generate-ids', 'worked-sample', 'entropy-you-choose', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('section[aria-labelledby="generate-ids"] .ni-steps');
  await expect(steps).toContainText('ID length');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText('Quantity');
  await expect(steps).toContainText('Character set');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('There is no download offered.');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked sample is labelled format-only, never a claimed output, and
  // each shown line has the stated length and charset membership.
  const sample = page.locator('section[aria-labelledby="worked-sample"]');
  await expect(sample).toContainText(/sample/i);
  await expect(sample).toContainText(/different ones every time/i);
  const snippet = await sample.locator('.ni-snippet').evaluate((pre) => pre.textContent ?? '');
  expect(snippet).toEqual(['K7mQ2xR9pL4wZ8vN3bT6y', 'aB3_K9x-2Lp7Qw8Z4mN6r', 'm4T8xK1pR7wZ2vN9bL5qA'].join('\n'));
  for (const line of snippet.split('\n')) expect(line).toMatch(/^[A-Za-z0-9_-]{21}$/);
  await expect(sample.locator('.ni-meta')).toContainText('Sample only');

  // Entropy section states the length x alphabet budget with exact figures.
  const entropy = page.locator('section[aria-labelledby="entropy-you-choose"]');
  await expect(entropy).toContainText('126 bits');
  await expect(entropy).toContainText('84 bits');
  await expect(entropy).toContainText('does not promise the lines differ');

  // Limits state only what the code does.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('no error message of its own');
  await expect(limits).toContainText('clamped to 4 or 128');
  await expect(limits).toContainText('clamped to 1');
  await expect(limits).toContainText('Generated N ID(s) (L chars).');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.ni-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('crypto.getRandomValues');
  expect(detailsText).toContain('alph[v % alph.length]');
  expect(detailsText).toContain('{count}');
  expect(detailsText).toContain('{len}');
  expect(detailsText).toContain('lower-case-plus-digits');
  expect(detailsText).toContain('Math.random');
  expect(detailsText).toContain('24.5');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('nanoid-generator replay: every fixture case yields the exact meta, line count, line length and charset', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  // The run control carries the tool action.
  await expect(actionButton(page)).toBeVisible();
  for (const entry of cases) {
    await generate(page, entry.input);
    await expectStructuralOutput(page, entry);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('nanoid-generator Character set toggle changes membership only: hex stays lower-case hex, alphanumeric never emits _ or -', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  await page.goto(ROUTE);

  // Two runs per charset: membership is asserted across every character of
  // every line, never against a fixed generated value.
  for (let run = 0; run < 2; run += 1) {
    const hex = cases.get('hex 21 by 8')!;
    await generate(page, hex.input);
    await expectStructuralOutput(page, hex);
    const hexText = (await outputText(page))!;
    expect(hexText).toMatch(/^[0-9a-f\n]+$/);
    expect(hexText).not.toMatch(/[g-zA-Z_-]/);

    const alnum = cases.get('alphanumeric 21 by 8')!;
    await generate(page, alnum.input);
    await expectStructuralOutput(page, alnum);
    const alnumText = (await outputText(page))!;
    expect(alnumText).toMatch(/^[A-Za-z0-9\n]+$/);
    expect(alnumText).not.toContain('_');
    expect(alnumText).not.toContain('-');
  }
});

test('nanoid-generator defines no refusal: empty, zero and out-of-range values fall back or clamp with valid output', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of [
    'empty length and count fall back to 21 and 5',
    'zero length and count fall back to 21 and 5',
    'below minimum clamps instead of refusing',
    'above maximum clamps instead of refusing',
  ]) {
    const entry = cases.get(name)!;
    expect(entry.error).toBeNull();
    await generate(page, entry.input);
    await expectStructuralOutput(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('nanoid-generator successive runs produce fresh structural output, not a replayed value', async ({ page }) => {
  test.setTimeout(120_000);
  const entry = byName(await loadCases()).get('registry defaults')!;

  await page.goto(ROUTE);
  await generate(page, entry.input);
  await expectStructuralOutput(page, entry);
  const first = await outputText(page);

  // A 21-char standard ID has 64^21 possibilities; demanding a different
  // second run asserts only that generation re-draws, not any exact value.
  await runButton(page).click();
  await expect
    .poll(async () => {
      const text = await outputText(page);
      return text !== null && text !== first && structureMatches(text, entry);
    }, { timeout: 20_000 })
    .toBe(true);
});

test('nanoid-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for nanoid-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/nanoid-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ni-section')).toHaveCount(0);
});
