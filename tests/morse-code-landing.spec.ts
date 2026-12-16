import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, morse-code branch at
// lines 387-407) maps only uppercase A-Z and 0-9 (36 entries, no
// punctuation). In encode mode (default), input is uppercased, trimmed,
// split on /\s+/, unsupported characters dropped with '', letter codes
// joined with ' ', and words joined with ' / '. In decode mode, input is
// trimmed, split into words on /\s*\/\s*|\s{3,}/, split into letter
// tokens on /\s+/, mapped via REV[tok] ?? '?', joined with '' inside
// words and ' ' between words. It returns `{ text }` only — no meta
// line, no error path, and no file download. Every expected string below
// comes from tests/fixtures/examples/morse-code/cases.json, written by
// replicating that branch verbatim in .scratch/morse-code-probe/probe.mjs.
const ROUTE = '/developer-tools/morse-code/';
const TITLE = 'Morse Code Translator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/morse-code/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface MorseCase {
  name: string;
  input: string;
  expected: string;
}

interface MorseCaseBook {
  encode: MorseCase[];
  decode: MorseCase[];
}

async function loadBook(): Promise<MorseCaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as MorseCaseBook;
}

// Section-scoped locators: the guide text quotes the same control names.
// On the landing stage only Text or Morse code is visible; Mode is
// secondary and revealed after the first Translate Morse run.
const workbench = (page: Page) => page.locator('form.wb-form');
const inputField = (page: Page) => workbench(page).getByRole('textbox', { name: 'Text or Morse code', exact: true });
const modeField = (page: Page) => workbench(page).getByRole('combobox', { name: 'Mode', exact: true });
const runButton = (page: Page) => workbench(page).locator('[data-wb-run]');

async function translate(page: Page, mode: 'encode' | 'decode', input: string) {
  await inputField(page).fill(input);
  if (!(await modeField(page).isVisible())) {
    await runButton(page).click();
    await expect(modeField(page)).toBeVisible();
  }
  await modeField(page).selectOption(mode);
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent preserves exact internal spaces (e.g. " /  / " for an
// unsupported-only word) and empty string outputs.
async function outputText(page: Page): Promise<string | null> {
  return workbench(page).evaluate((form) => {
    const pre = form.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent ?? '' : null;
  });
}

async function expectExactOutput(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(workbench(page).locator('[data-wb-meta]')).toBeHidden();
  await expect(workbench(page).locator('[data-wb-error]')).toBeHidden();
}

test('morse-code landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/morse-code/');
});

test('morse-code replay: every encode and decode fixture case matches verbatim and offers Copy output with no download', async ({ page }) => {
  test.setTimeout(240_000);
  const book = await loadBook();

  await page.goto(ROUTE);

  for (const entry of book.encode) {
    await translate(page, 'encode', entry.input);
    await expectExactOutput(page, entry.expected);
  }

  for (const entry of book.decode) {
    await translate(page, 'decode', entry.input);
    await expectExactOutput(page, entry.expected);
  }

  await expect(workbench(page).getByRole('button', { name: 'Copy output' })).toBeVisible();
  await expect(workbench(page).locator('[data-wb-actions] a[download]')).toHaveCount(0);

  // Round-trip check via the real UI controls: encode HELLO WORLD, then decode the output back.
  await translate(page, 'encode', 'HELLO WORLD');
  const encoded = await outputText(page);
  expect(encoded).toBe('.... . .-.. .-.. --- / .-- --- .-. .-.. -..');
  await translate(page, 'decode', encoded!);
  await expectExactOutput(page, 'HELLO WORLD');
});

test('morse-code landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for morse-code stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/morse-code/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mc-section')).toHaveCount(0);
});
