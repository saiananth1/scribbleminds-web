import { expectPublicGuide } from './public-guide';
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

test('number-to-words landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/number-to-words\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['spell-the-number', 'worked-examples', 'how-scales-work', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.nw-steps');
  await expect(steps).toContainText('Integer');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText('2026');
  await expect(steps).toContainText('3.7');
  await expect(steps).toContainText('Three');
  await expect(steps).toContainText('Minus forty-two');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified outputs: the 2026 default, the
  // hyphen, the no-and rule, the million scale, the long composition and the
  // negative.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Two thousand twenty-six');
  await expect(examples).toContainText('Twenty-one');
  await expect(examples).toContainText('One hundred one');
  await expect(examples).toContainText('One million');
  await expect(examples).toContainText(
    'One hundred twenty-three million four hundred fifty-six thousand seven hundred eighty-nine',
  );
  await expect(examples).toContainText('Minus forty-two');
  await expect(examples).toContainText('Zero');
  await expect(examples).toContainText('One thousand');

  // The scale table names exactly the coded list, and the prose states the
  // hyphen, forty and and-rules as coded.
  const how = page.locator('section[aria-labelledby="how-scales-work"]');
  await expect(how).toContainText('thousand');
  await expect(how).toContainText('million');
  await expect(how).toContainText('billion');
  await expect(how).toContainText('trillion');
  await expect(how).toContainText('twenty-one');
  await expect(how).toContainText('forty');
  await expect(how).toContainText('one hundred one');
  await expect(how).toContainText('minus forty-two');

  // Visible limits name the blank-field, fraction and scale behaviour.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Zero');
  await expect(limits).toContainText('Trillion is the last named scale');
  await expect(limits).toContainText('999,999,999,999,999');
  await expect(limits).toContainText('truncated toward zero');
  await expect(limits).toContainText('no file to download');

  // The over-limit reading and the fallback stay in a closed disclosure.
  const details = page.locator('.nw-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('reads “One”');
  await expect(details).toContainText('1000000000000000');
  await expect(details).toContainText('only its first letter');
  await expect(details).toContainText('2026');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
