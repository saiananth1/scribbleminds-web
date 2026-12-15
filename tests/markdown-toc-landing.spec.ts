import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// markdown-toc is a workbench tool (suite 'text'): its only field is the
// textarea labelled "Markdown document" and its action is "Build TOC"
// (registry.ts lines 3098-3108). The processor
// (src/tools/suite/text-suite.ts markdown-toc branch, lines 410-419) scans
// the whole text with /^(#{1,6})\s+(.+)$/gm, indents by 2 spaces x
// (level - 1) absolute, keeps the trimmed heading text verbatim as the
// label, and builds the anchor by lowercasing, deleting everything outside
// [a-z0-9\s-], trimming, and collapsing whitespace runs to one hyphen. There
// is no fence awareness, no setext support, and no duplicate counter, and
// the whitespace run can eat a line break after an empty ## line. Meta is
// "<n> heading(s)"; the fallback text is "(No Markdown headings found)".
// Every expected string below comes from
// tests/fixtures/examples/markdown-toc/cases.json, written by replicating
// that branch verbatim in .scratch/markdown-toc-probe/probe.mjs.
const ROUTE = '/text-tools/markdown-toc/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/markdown-toc/cases.json', import.meta.url));

interface TocCase {
  name: string;
  live: boolean;
  input: string;
  expectedText: string;
  expectedMeta: string;
}

interface CaseBook {
  source: string;
  workedInput: string;
  workedOutput: string;
  workedMeta: string;
  cases: TocCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|not uploaded/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

// The single textarea is a primary source field, visible on the landing
// stage. Fill it, then run explicitly via [data-wb-run]: the click opens
// the workspace on the landing stage and executes there, clearing any
// debounced live run the fill scheduled.
async function buildToc(page: Page, input: string) {
  await page.getByLabel('Markdown document', { exact: true }).fill(input);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: polls on the output text itself
// because the meta line repeats across cases (for example several
// "1 heading(s)" runs and the two "0 heading(s)" fallback runs), so a
// meta-only poll could pass against the previous case's result.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent ?? null);
}

async function expectExactToc(page: Page, entry: TocCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expectedText);
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expectedMeta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('markdown-toc landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/markdown-toc\/$/);
  await expect(page.getByRole('heading', { name: /Markdown Table of Contents Generator/, level: 1 })).toBeVisible();

  for (const id of ['build-steps', 'worked-example', 'how-headings-and-anchors', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download.
  const steps = page.locator('.mt-steps');
  await expect(steps).toContainText('Markdown document');
  await expect(steps).toContainText('Build TOC');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.mt-guide a[href^="/examples/"], .mt-guide [download]')).toHaveCount(0);
  await expect(page.locator('.mt-guide')).not.toContainText(BANNED_PHRASES);

  // Worked example carries the probe-verified before/after text exactly.
  const pres = await page.locator('.mt-example pre').evaluateAll((els) =>
    els.map((el) => el.textContent ?? ''),
  );
  expect(pres).toEqual([book.workedInput, book.workedOutput]);
  const workedSection = page.locator('section[aria-labelledby="worked-example"]');
  await expect(workedSection).toContainText(book.workedMeta);
  await expect(workedSection).toContainText('#whats-new-in-v20');
  await expect(workedSection).toContainText('#getting-started');

  // Slug rules are stated as coded, with the GitHub comparison in the table:
  // underscore deleted, whitespace collapsed, accented letters deleted.
  const how = page.locator('section[aria-labelledby="how-headings-and-anchors"]');
  await expect(how).toContainText('(No Markdown headings found)');
  await expect(how).toContainText('0 heading(s)');
  const slugTable = how.locator('.mt-table');
  await expect(slugTable.locator('tbody tr')).toHaveCount(8);
  await expect(slugTable).toContainText('#pre-commithook-guide');
  await expect(slugTable).toContainText('#c-rust-double-spaces');
  await expect(slugTable).toContainText('#caf-ber-guide');
  await expect(slugTable).toContainText('#install-1');

  const limits = page.locator('section[aria-labelledby="limits-and-edge-cases"]');
  await expect(limits).toContainText('same anchor');
  await expect(limits).toContainText('code fences');
  await expect(limits).toContainText('Setext');
  await expect(limits).toContainText('empty heading line');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.mt-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('heading(s)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('(No Markdown headings found)');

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

test('markdown-toc replay: every live case produces the exact TOC text and meta through the real controls', async ({ page }) => {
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
    await buildToc(page, entry.input);
    await expectExactToc(page, entry);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('markdown-toc landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-toc stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-toc/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mt-guide')).toHaveCount(0);
});
