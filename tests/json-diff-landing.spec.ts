import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-diff is a workbench tool (suite 'data'): its fields are the two
// textareas labelled "First text" (field id left) and "Second text" (field
// id right) — see FIELD_LABELS_JELLY in src/tools/suite/registry.ts — and
// its run button is "JSON Diff". The processor
// (src/tools/suite/data-extras.ts json-diff branch) parses both sides in
// one try/catch that throws the single message "Both inputs must be valid
// JSON." for either side (empty text included, no side named), then walks
// the parsed values: stringify-equal subtrees are skipped, objects recurse
// over the union of keys, arrays recurse by index, and anything else emits
// one `path: left → right` line with an absent side printed as the literal
// word `undefined`. Every expected string below comes from
// tests/fixtures/examples/json-diff/cases.json, written by replicating
// that branch verbatim in .scratch/json-diff-probe/probe.mjs.
const ROUTE = '/data-tools/json-diff/';
const ACTION = 'JSON Diff';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-diff/cases.json', import.meta.url));

interface DiffCase {
  name: string;
  live: boolean;
  left: string;
  right: string;
  expectedText: string;
  expectedMeta: string;
  expectedRows: string[][];
}

interface ErrorCase {
  name: string;
  left: string;
  right: string;
  expectedError: string;
}

interface CaseBook {
  workedLeft: string;
  workedRight: string;
  workedOutput: string;
  workedMeta: string;
  cases: DiffCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|not uploaded/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

const firstField = (page: Page) => page.getByLabel('First text', { exact: true });
const secondField = (page: Page) => page.getByLabel('Second text', { exact: true });
const diffButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// Both textareas are primary source fields, visible on the landing stage.
// Fill both, then run explicitly: the click opens the workspace on the
// landing stage and executes there, clearing any debounced live run the
// fills scheduled.
async function diff(page: Page, left: string, right: string) {
  await firstField(page).fill(left);
  await secondField(page).fill(right);
  await diffButton(page).click();
}

// Raw textContent, not toContainText: polls on the output text itself
// because the meta line repeats across cases (for example several
// "1 difference(s) (key order ignored)." runs), so a meta-only poll could
// pass against the previous case's result.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
}

async function expectExactDiff(page: Page, entry: DiffCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expectedText);
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expectedMeta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expectedRows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-diff landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-diff\/$/);
  await expect(page.getByRole('heading', { name: /JSON Diff/, level: 1 })).toBeVisible();

  for (const id of ['compare-steps', 'worked-example', 'how-to-read-lines', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('.jd-steps');
  await expect(steps).toContainText('First text');
  await expect(steps).toContainText('Second text');
  await expect(steps).toContainText('JSON Diff');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.jd-guide a[href^="/examples/"], .jd-guide [download]')).toHaveCount(0);
  await expect(page.locator('.jd-guide')).not.toContainText(BANNED_PHRASES);

  // Worked example carries the probe-verified before/after/output text exactly.
  const pres = await page.locator('.jd-example pre').evaluateAll((els) =>
    els.map((el) => el.textContent ?? ''),
  );
  expect(pres).toEqual([book.workedLeft, book.workedRight, book.workedOutput]);
  const workedSection = page.locator('section[aria-labelledby="worked-example"]');
  await expect(workedSection).toContainText(book.workedMeta);
  await expect(workedSection).toContainText('$.tls: undefined → true');
  await expect(workedSection).toContainText('$.env.DEBUG: true → undefined');

  // Line-kind rules are stated as coded: no +/-/~ markers, undefined marks
  // the absent side, type changes stay one line, null is a value.
  const how = page.locator('section[aria-labelledby="how-to-read-lines"]');
  await expect(how).toContainText('$.age: 36 → 37');
  await expect(how).toContainText('$.b: undefined → "new"');
  await expect(how).toContainText('$.owner: "platform" → undefined');
  await expect(how).toContainText('$.seats: "5" → 5');
  await expect(how).toContainText('$.note: null → undefined');
  await expect(how).toContainText('Documents are equal (key order ignored).');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('$.roles[1]: "dev" → "admin"');
  await expect(limits).toContainText('Both inputs must be valid JSON.');
  await expect(limits).toContainText('are not escaped');
  await expect(limits).toContainText('$.a.b: 1 → undefined');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.jd-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('JSON.stringify');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('b: 1 → 2');

  // Visible FAQs and structured data align 1:1 when FAQs exist.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (visibleQuestions.length > 0) {
    const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(faqNode).toBeUndefined();
  }

  expect(uploads).toEqual([]);
});

test('json-diff replay: every live case produces the exact output, meta and Path/Change rows through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).cases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await diff(page, entry.left, entry.right);
    await expectExactDiff(page, entry);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-diff refuses invalid or empty JSON on either side with the one shared verbatim alert and no side named', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases) {
    await diff(page, entry.left, entry.right);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.expectedError);
    await expect(firstField(page)).toHaveValue(entry.left);
    await expect(secondField(page)).toHaveValue(entry.right);
  }
});

test('json-diff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-diff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-diff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jd-guide')).toHaveCount(0);
});
