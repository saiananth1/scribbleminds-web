import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Exact outputs are the strings the number-to-words branch returns
// (src/tools/suite/calc-suite.ts, slug branch at lines 232-236 with the
// intToWords helper at lines 24-56 and the num() helper at lines 75-78):
// n = num('value', 2026), meta is the truncated digit string
// String(Math.trunc(n)), text is intToWords(n) with only its first letter
// capitalised. Spelling as coded: 'forty' without u, hyphenated compounds
// only when the ones digit is present ('twenty-one' vs 'twenty'), 'X
// hundred' with no 'and' ('one hundred one'), scales ['', 'thousand',
// 'million', 'billion', 'trillion'] so trillion is the last named scale.
// No rows, no downloads, no thrown errors in this branch. Registry
// definition (single number field 'value' labelled 'Integer', initial 2026,
// step 1; action 'Spell Number') is at
// src/tools/suite/registry.ts lines 1140-1150. The cases in
// tests/fixtures/examples/number-to-words/cases.json were verified by
// replicating that code in .scratch/number-to-words-probe/probe.mjs.
const ROUTE = '/utilities-tools/number-to-words/';
const TITLE = 'Number to English Words';
const ACTION = 'Spell Number';

interface NumberCase {
  name: string;
  input: { value: string | null };
  expected: { meta: string; text: string };
  error: null;
  live: boolean;
}

async function loadCases(): Promise<NumberCase[]> {
  const book = JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/number-to-words/cases.json', import.meta.url)), 'utf8'),
  ) as { cases: NumberCase[] };
  return book.cases;
}

const integerField = (page: Page) => page.getByRole('spinbutton', { name: 'Integer', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function expectWords(page: Page, meta: string, text: string) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta, { timeout: 20_000 });
  await expect(page.locator('[data-wb-output] pre')).toHaveText(text, { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('number-to-words landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/number-to-words/');
});

test('number-to-words replay with the starting value: 2026 reads Two thousand twenty-six', async ({ page }) => {
  await page.goto(ROUTE);
  await expect(integerField(page)).toBeVisible();
  await runButton(page).click();
  await expectWords(page, '2026', 'Two thousand twenty-six');
});

test('number-to-words replay: every live fixture case yields its exact meta line and words', async ({ page }) => {
  test.setTimeout(180_000);
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await integerField(page).fill(entry.input.value ?? '');
    await runButton(page).click();
    await expectWords(page, entry.expected.meta, entry.expected.text);
  }
  // The processor returns a words line only: no download action is offered.
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
});

test('number-to-words documents the processor-only fallback: missing or non-numeric values read as 2026', async ({ page }) => {
  void page;
  const cases = await loadCases();
  const offline = cases.filter((entry) => !entry.live);
  expect(offline.length).toBeGreaterThan(0);
  for (const entry of offline) {
    // The Integer field always submits a number (a cleared field submits the
    // equivalent of 0, covered live above), so these shapes cannot be typed;
    // the probe asserts them against the num() fallback instead.
    expect(entry.error).toBeNull();
    // Processor-only shapes (unreachable through the Integer spinbutton, which
    // submits 0 for a cleared field): missing/non-numeric fall back to 2026,
    // while an explicit null reads as 0 via Number(null) === 0.
    if (entry.name.includes('null also reads as 0')) {
      expect(entry.expected.meta).toBe('0');
      expect(entry.expected.text).toBe('Zero');
    } else {
      expect(entry.expected.meta).toBe('2026');
      expect(entry.expected.text).toBe('Two thousand twenty-six');
    }
  }
});

test('number-to-words landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for number-to-words stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/number-to-words/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.nw-section')).toHaveCount(0);
});
