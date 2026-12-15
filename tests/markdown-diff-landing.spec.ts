import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// markdown-diff is a workbench tool (suite 'text'): its fields are the two
// textareas labelled "First text" (field id left) and "Second text" (field
// id right) — see FIELD_LABELS_JELLY in src/tools/suite/registry.ts line 68
// — and its action is "Markdown · Text". The processor
// (src/tools/suite/text-extras.ts markdown-diff branch, lines 175-202) is
// NOT a line diff: it splits on /\r?\n/, groups non-blank lines under the
// trimmed heading text of /^(#{1,6})\s+(.+)$/ lines (the heading line itself
// is stored first in its section; lines before any heading form the ''
// preamble), then compares each key's joined lines: Unchanged / Changed /
// Added / Removed. Rows exclude the preamble, meta counts named rows only,
// and detail blocks (## Name — Status) print the right side except for
// Removed sections, which print the left. Every expected string below comes
// from tests/fixtures/examples/markdown-diff/cases.json, written by
// replicating that branch verbatim in .scratch/markdown-diff-probe/probe.mjs.
const ROUTE = '/text-tools/markdown-diff/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/markdown-diff/cases.json', import.meta.url));

interface DiffCase {
  name: string;
  live: boolean;
  left: string;
  right: string;
  expectedText: string;
  expectedMeta: string;
  expectedRows: string[][];
}

interface CaseBook {
  workedLeft: string;
  workedRight: string;
  workedOutput: string;
  workedMeta: string;
  workedRows: string[][];
  cases: DiffCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|not uploaded/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

const firstField = (page: Page) => page.getByLabel('First text', { exact: true });
const secondField = (page: Page) => page.getByLabel('Second text', { exact: true });

// Both textareas are primary source fields, visible on the landing stage.
// Fill both, then run explicitly via [data-wb-run]: the click opens the
// workspace on the landing stage and executes there, clearing any debounced
// live run the fills scheduled.
async function diff(page: Page, left: string, right: string) {
  await firstField(page).fill(left);
  await secondField(page).fill(right);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: polls on the output text itself
// because the meta line and the fallback text repeat across cases (for
// example several "1 Markdown section(s) compared." runs that all read
// "No section differences."), so a meta-only poll could pass against the
// previous case's result.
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

test('markdown-diff landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/markdown-diff\/$/);
  await expect(page.getByRole('heading', { name: /Markdown · Text/, level: 1 })).toBeVisible();

  for (const id of ['compare-steps', 'worked-example', 'how-sections-are-compared', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('.md-steps');
  await expect(steps).toContainText('First text');
  await expect(steps).toContainText('Second text');
  await expect(steps).toContainText('Markdown · Text');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.md-guide a[href^="/examples/"], .md-guide [download]')).toHaveCount(0);
  await expect(page.locator('.md-guide')).not.toContainText(BANNED_PHRASES);

  // Worked example carries the probe-verified before/after/output text exactly.
  const pres = await page.locator('.md-example pre').evaluateAll((els) =>
    els.map((el) => el.textContent ?? ''),
  );
  expect(pres).toEqual([book.workedLeft, book.workedRight, book.workedOutput]);
  const workedSection = page.locator('section[aria-labelledby="worked-example"]');
  await expect(workedSection).toContainText(book.workedMeta);
  await expect(workedSection).toContainText('## Install — Changed');
  await expect(workedSection).toContainText('## Changelog — Added');
  await expect(workedSection.locator('.md-table')).toContainText('Guide draft');
  await expect(workedSection.locator('.md-table')).toContainText('Unchanged');

  // Section rules are stated as coded: heading text is the key, blank lines
  // are dropped, the preamble gets no row, and detail prints one whole side.
  const how = page.locator('section[aria-labelledby="how-sections-are-compared"]');
  await expect(how).toContainText('(preamble)');
  await expect(how).toContainText('No section differences.');
  await expect(how).toContainText('0 Markdown section(s) compared.');
  await expect(how).toContainText('#Title');

  const limits = page.locator('section[aria-labelledby="limits-and-edge-cases"]');
  await expect(limits).toContainText('## (preamble) — Removed');
  await expect(limits).toContainText('no remove-plus-add pair');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.md-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('No section differences.');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('Markdown section(s) compared.');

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

test('markdown-diff replay: every live case produces the exact output, meta and Section/Status rows through the real controls', async ({ page }) => {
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

test('markdown-diff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-diff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-diff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.md-guide')).toHaveCount(0);
});
