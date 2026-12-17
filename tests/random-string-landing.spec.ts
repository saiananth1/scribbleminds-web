import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, the branch shared by
// nanoid-generator and random-string at lines 552-569) draws each character
// from a Uint32Array filled by crypto.getRandomValues and maps it with
// alph[v % alph.length]. There is no rejection step and no Math.random call
// in that branch. Length and count are clamped (4-128 / 1-50) after an
// empty-or-zero fallback to 21 / 5, so the branch refuses nothing. Output
// is nondeterministic by design: no case here asserts exact characters.
// Every structural expectation comes from
// tests/fixtures/examples/random-string/cases.json, verified by replicating
// that branch in .scratch/random-string-probe/probe.mjs.
const ROUTE = '/developer-tools/random-string/';
const ACTION = 'Generate strings';
const TITLE = 'Cryptographic Random String Generator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/random-string/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface RsInput {
  length: string;
  count: string;
  alphabet: string;
}

interface RsCase {
  name: string;
  input: RsInput;
  expected: { meta: string; lines: number; lineLength: number; pattern: string };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<RsCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: RsCase[] };
  return book.cases;
}

function byName(cases: RsCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only String length (the first number field) shows; How many and
// Charset are secondary fields hidden until the first Generate strings
// click opens the workspace, so open the stage first and wait for the
// spinbutton signal before touching them.
const lengthField = (page: Page) => page.getByRole('spinbutton', { name: 'String length', exact: true });
const countField = (page: Page) => page.getByRole('spinbutton', { name: 'How many', exact: true });
const charsetSelect = (page: Page) => page.getByRole('combobox', { name: 'Charset', exact: true });
const generateButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function ensureWorkspace(page: Page) {
  if (!(await countField(page).isVisible())) {
    await generateButton(page).click();
    await expect(countField(page)).toBeVisible();
  }
  await expect(charsetSelect(page)).toBeVisible();
}

async function generate(page: Page, input: RsInput) {
  await ensureWorkspace(page);
  await lengthField(page).fill(input.length);
  await countField(page).fill(input.count);
  await charsetSelect(page).selectOption(input.alphabet);
  await generateButton(page).click();
}

// Raw textContent, not toContainText: line breaks separate the strings.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function metaText(page: Page): Promise<string | null> {
  return page.locator('[data-wb-meta]').textContent();
}

function structureMatches(text: string | null, entry: RsCase): boolean {
  if (text === null) return false;
  const lines = text.split('\n');
  if (lines.length !== entry.expected.lines) return false;
  const pattern = new RegExp(entry.expected.pattern);
  return lines.every((line) => line.length === entry.expected.lineLength && pattern.test(line));
}

// Poll on meta + structure together: consecutive cases can share a meta
// line (for example standard 24x3 and hex 24x3), so meta alone could pass
// on the previous run's output before the new run lands.
async function expectStructuralOutput(page: Page, entry: RsCase) {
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

test('random-string landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/random-string/');
});

test('random-string replay: every fixture case yields the exact meta, line count, line length and charset', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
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

test('random-string Charset toggle changes membership only: hex stays lower-case hex, alphanumeric never emits _ or -', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  await page.goto(ROUTE);

  // Two runs per charset: membership is asserted across every character of
  // every line, never against a fixed generated value.
  for (let run = 0; run < 2; run += 1) {
    const hex = cases.get('hex charset 24 by 3')!;
    await generate(page, hex.input);
    await expectStructuralOutput(page, hex);
    const hexText = (await outputText(page))!;
    expect(hexText).toMatch(/^[0-9a-f\n]+$/);
    expect(hexText).not.toMatch(/[g-zA-Z_-]/);

    const alnum = cases.get('registry defaults')!;
    await generate(page, alnum.input);
    await expectStructuralOutput(page, alnum);
    const alnumText = (await outputText(page))!;
    expect(alnumText).toMatch(/^[A-Za-z0-9\n]+$/);
    expect(alnumText).not.toContain('_');
    expect(alnumText).not.toContain('-');
  }
});

test('random-string defines no refusal: empty, zero and out-of-range values fall back or clamp with valid output', async ({ page }) => {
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

test('random-string successive runs produce fresh structural output, not a replayed value', async ({ page }) => {
  test.setTimeout(120_000);
  const entry = byName(await loadCases()).get('standard charset 24 by 3')!;

  await page.goto(ROUTE);
  await generate(page, entry.input);
  await expectStructuralOutput(page, entry);
  const first = await outputText(page);

  // A 24-char standard string has 64^24 possibilities; demanding a different
  // second run asserts only that generation re-draws, not any exact value.
  await generateButton(page).click();
  await expect
    .poll(async () => {
      const text = await outputText(page);
      return text !== null && text !== first && structureMatches(text, entry);
    }, { timeout: 20_000 })
    .toBe(true);
});

test('random-string landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for random-string stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/random-string/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.rs-section')).toHaveCount(0);
});
