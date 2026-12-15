import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The workspace is the custom KeyboardTester component
// (src/components/interactive/KeyboardTester.astro, mounted by
// workspace.astro). It listens for keydown only on the focusable test area
// ([data-pad], tabindex 0, aria-label "Keyboard test area"), fills the Key /
// Code / Key code / Modifiers fields, prepends each entry to the history
// list (kept to the newest 25, duplicates kept) and clears to "Press a key…"
// with every field "—" from the Clear History button. The expected readouts
// in tests/fixtures/examples/keyboard-tester/cases.json replicate that
// handler in .scratch/keyboard-tester-probe/probe.mjs with the standard
// Chromium event values for the A key (a: key a, code KeyA, keyCode 65, no
// modifiers; A with Shift: key A, code KeyA, keyCode 65, shiftKey true).
// Live event values are asserted here in the browser. Control+A, Shift
// alone, Space, Tab and the 25-entry cap stay probe-only: Ctrl/Meta/Alt
// combinations are exempt from the handler's preventDefault rule, Tab moves
// focus out of the test area, Space's raw Key value is a single space that
// text assertions trim, and how a Shift+A press is split into keydowns is
// not asserted beyond the final readouts and newest history entry.
const ROUTE = '/developer-tools/keyboard-tester/';
const TITLE = 'Keyboard Inspector';
const casesFile = fileURLToPath(new URL('./fixtures/examples/keyboard-tester/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface KeyboardExpected {
  readout: string;
  key: string;
  code: string;
  keycode: string;
  modifiers: string;
  count: number;
  countText: string;
  status: string;
  history: string[];
  historyCount: number;
  preventDefault: boolean;
}

interface KeyboardCase {
  name: string;
  live: boolean;
  expected: KeyboardExpected;
}

interface KeyboardBook {
  source: {
    padLabel: string;
    readoutInitial: string;
    countInitial: string;
    statusInitial: string;
    labels: { key: string; code: string; keycode: string; modifiers: string };
    clearLabel: string;
    historyCap: number;
  };
  cases: KeyboardCase[];
}

async function loadBook(): Promise<KeyboardBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as KeyboardBook;
}

function byName(cases: KeyboardCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const studio = (page: Page) => page.locator('#studio-keyboard-tester');
const pad = (page: Page) => studio(page).locator('[data-pad]');
const readout = (page: Page) => studio(page).locator('[data-readout]');
const keyField = (page: Page) => studio(page).locator('[data-key]');
const codeField = (page: Page) => studio(page).locator('[data-code]');
const keyCodeField = (page: Page) => studio(page).locator('[data-keycode]');
const modifiersField = (page: Page) => studio(page).locator('[data-modifiers]');
const statusLine = (page: Page) => studio(page).locator('[data-status]');
const countLine = (page: Page) => studio(page).locator('[data-count]');
const historyItems = (page: Page) => studio(page).locator('[data-history] li');
const clearButton = (page: Page) => studio(page).locator('[data-action="clear"]');

// The public page stages the custom workspace behind the launch button;
// clicking it opens the studio, then the test area is clicked to focus it
// (the component focuses the pad on click).
async function openWorkspace(page: Page) {
  await page.locator('[data-studio-launch]').click();
  await expect(pad(page)).toBeVisible({ timeout: 15000 });
  await pad(page).click();
  await expect(pad(page)).toBeFocused();
}

async function expectReadouts(page: Page, expected: KeyboardExpected) {
  await expect(readout(page)).toHaveText(expected.readout);
  await expect(keyField(page)).toHaveText(expected.key);
  await expect(codeField(page)).toHaveText(expected.code);
  await expect(keyCodeField(page)).toHaveText(expected.keycode);
  await expect(modifiersField(page)).toHaveText(expected.modifiers);
  await expect(statusLine(page)).toHaveText(expected.status);
}

async function historyTexts(page: Page): Promise<string[]> {
  return historyItems(page).evaluateAll((items) => items.map((item) => item.textContent ?? ''));
}

test('keyboard-tester landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadBook();
  const cases = byName(book.cases);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/keyboard-tester\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['focus-and-press-a-key', 'worked-examples', 'key-code-and-modifiers', 'limits-and-history']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Steps quote the real controls and the exact initial/reset texts.
  const steps = page.locator('section[aria-labelledby="focus-and-press-a-key"]');
  await expect(steps).toContainText('Keyboard test area');
  await expect(steps).toContainText(book.source.statusInitial);
  for (const label of [book.source.labels.key, book.source.labels.code, book.source.labels.keycode, book.source.labels.modifiers]) {
    await expect(steps).toContainText(label);
  }
  await expect(steps).toContainText('1 key event');
  await expect(steps).toContainText('2 key events');
  await expect(steps).toContainText('Clear History');
  await expect(steps).toContainText(book.source.readoutInitial);
  await expect(steps).toContainText('0 key events');
  await expect(steps).toContainText('History cleared. Focus the test area to try another key.');

  // Worked examples are the probe cases verbatim, history line included.
  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(worked).toContainText('Press a');
  await expect(worked).toContainText('Shift+A');
  await expect(worked).toContainText('Control+A');
  const snippets = await worked.locator('.kt-snippet code').evaluateAll((els) => els.map((el) => el.textContent ?? ''));
  expect(snippets).toEqual([
    cases.get('press a')!.expected.history[0],
    cases.get('press A with Shift')!.expected.history[0],
    cases.get('press Control+A')!.expected.history[0],
  ]);
  await expect(worked).toContainText('three lines, newest');
  await expect(worked).toContainText('Nothing merges duplicates.');

  const how = page.locator('section[aria-labelledby="key-code-and-modifiers"]');
  await expect(how).toContainText('KeyA');
  await expect(how).toContainText('Ctrl + Shift');
  await expect(how).toContainText('only the keydown event is listened for');
  await expect(how).toContainText('Tab moves focus out of the test area');

  const limits = page.locator('section[aria-labelledby="limits-and-history"]');
  await expect(limits).toContainText('newest 25');
  await expect(limits).toContainText('30 key events');
  await expect(limits).toContainText('another identical line');
  await expect(limits).toContainText('click the test area again');

  // Technical detail stays in a closed disclosure (checked via textContent,
  // since a closed details element hides its text from text assertions).
  const details = page.locator('.kt-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('more than 25');
  expect(detailsText).toContain('Last: a (KeyA)');
  expect(detailsText).toContain('Space');
  expect(detailsText).toContain('repeat');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('keyboard-tester replay: a, Shift+A, a again, then Clear History', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadBook();
  const cases = byName(book.cases);
  const pressA = cases.get('press a')!.expected;
  const pressShiftA = cases.get('press A with Shift')!.expected;
  const sequence = cases.get('sequence a, A, a again keeps duplicates newest-first')!.expected;
  const cleared = cases.get('clear after presses empties history and resets readouts')!.expected;

  await page.goto(ROUTE);
  await openWorkspace(page);

  // Empty state before any press.
  await expect(readout(page)).toHaveText(book.source.readoutInitial);
  await expect(keyField(page)).toHaveText('—');
  await expect(codeField(page)).toHaveText('—');
  await expect(keyCodeField(page)).toHaveText('—');
  await expect(modifiersField(page)).toHaveText('—');
  await expect(countLine(page)).toHaveText(book.source.countInitial);
  await expect(statusLine(page)).toHaveText(book.source.statusInitial);
  await expect(historyItems(page)).toHaveCount(0);

  // Plain a: key a, code KeyA, modifiers none (single live keydown).
  await page.keyboard.press('a');
  await expectReadouts(page, pressA);
  await expect(countLine(page)).toHaveText(pressA.countText);
  await expect(historyItems(page)).toHaveCount(pressA.historyCount);
  expect(await historyTexts(page)).toEqual(pressA.history);

  // Shift+A: Key becomes A and Modifiers reads Shift, Code stays KeyA.
  // The counter/history length is not pinned here because a Shift+A press
  // may arrive as a Shift keydown plus the A keydown; the final readouts
  // and the newest (A) history line are the stable expectations.
  await page.keyboard.press('Shift+A');
  await expectReadouts(page, pressShiftA);
  const afterShift = await historyTexts(page);
  expect(afterShift.length).toBeGreaterThanOrEqual(2);
  expect(afterShift[0]).toBe(pressShiftA.history[0]);
  await expect(countLine(page)).toHaveText(/^\d+ key events$/);

  // Pressing a again prepends a duplicate; the Shift+A line is kept below it.
  await page.keyboard.press('a');
  await expectReadouts(page, pressA);
  const afterRepeat = await historyTexts(page);
  expect(afterRepeat[0]).toBe(sequence.history[0]);
  expect(afterRepeat).toContain(sequence.history[1]);
  expect(afterRepeat.filter((text) => text === sequence.history[0]).length).toBeGreaterThanOrEqual(2);

  // Clear History empties the list and resets every readout.
  await clearButton(page).click();
  await expect(historyItems(page)).toHaveCount(cleared.historyCount);
  await expect(countLine(page)).toHaveText(cleared.countText);
  await expect(readout(page)).toHaveText(cleared.readout);
  await expect(keyField(page)).toHaveText(cleared.key);
  await expect(codeField(page)).toHaveText(cleared.code);
  await expect(keyCodeField(page)).toHaveText(cleared.keycode);
  await expect(modifiersField(page)).toHaveText(cleared.modifiers);
  await expect(statusLine(page)).toHaveText(cleared.status);

  // The test area refocuses on click and records again from a clean count.
  await pad(page).click();
  await expect(pad(page)).toBeFocused();
  await page.keyboard.press('a');
  await expectReadouts(page, pressA);
  await expect(countLine(page)).toHaveText(pressA.countText);
  expect(await historyTexts(page)).toEqual(pressA.history);

  expect(uploads).toEqual([]);
});

test('keyboard-tester landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for keyboard-tester stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/keyboard-tester/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.kt-section')).toHaveCount(0);
});
