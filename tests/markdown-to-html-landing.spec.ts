import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-suite.ts, markdown-to-html branch) is a
// hand-rolled line converter (markdownToHtml, lines 16-63): CRLF normalised,
// then per line a fence toggle, heading, flat <ul> list, blockquote or its own
// <p>; inline marks run after escaping &, < and > (code, strong, em, then
// http(s) links). There is no marked/markdown-it package involved. It is a
// near-copy of the markdown-editor studio converter
// (src/components/interactive/MarkdownStudio.astro:41-80) with two
// divergences: list items carry two leading spaces ("  <li>") and anchors are
// plain href only (no rel/target). The branch returns the fragment as `text`
// with the verbatim meta `Converted Markdown (${html.length} chars of HTML).`,
// format 'code', and a converted.html (text/html) download of the fragment.
// Every expected output below comes from
// tests/fixtures/examples/markdown-to-html/cases.json, produced by copying
// that function verbatim into .scratch/markdown-to-html-probe/probe.mjs.
const ROUTE = '/text-tools/markdown-to-html/';
const TOOL_TITLE = 'Markdown to HTML';

interface DownloadExpectation {
  filename: string;
  blobType: string;
  content: string;
}

interface HtmlCase {
  name: string;
  live: boolean;
  input: string;
  text: string;
  meta: string;
  download: DownloadExpectation;
}

async function loadCases(): Promise<HtmlCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/markdown-to-html/cases.json', import.meta.url)), 'utf8'),
  ) as HtmlCase[];
}

const workedInput = [
  '# Weekly notes',
  '',
  'Draft the **release** notes with `preview` code.',
  '',
  '- Write the heading',
  '- Check the [guide](https://example.com/guide)',
  '',
  '> Read it back before sending.',
  '',
  '```js',
  'const status = "<ready>";',
  '```',
].join('\n');

const workedHtml = [
  '<h1>Weekly notes</h1>',
  '<p>Draft the <strong>release</strong> notes with <code>preview</code> code.</p>',
  '<ul>',
  '  <li>Write the heading</li>',
  '  <li>Check the <a href="https://example.com/guide">guide</a></li>',
  '</ul>',
  '<blockquote>Read it back before sending.</blockquote>',
  '<pre><code>',
  'const status = "&lt;ready&gt;";',
  '</code></pre>',
].join('\n');

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

// Section-scoped locators: the workbench form carries every control this
// spec drives, so role/locator searches never wander into guide text that
// quotes the same control names.
const workbench = (page: Page) => page.locator('form.wb-form');
const sourceField = (page: Page) => workbench(page).getByLabel('Markdown source', { exact: true });
const runButton = (page: Page) => workbench(page).locator('[data-wb-run]');
const metaLine = (page: Page) => workbench(page).locator('[data-wb-meta]');
const errorLine = (page: Page) => workbench(page).locator('[data-wb-error]');
const downloadLink = (page: Page) => workbench(page).locator('[data-wb-actions] a[download="converted.html"]');

async function runConvert(page: Page, input: string) {
  await sourceField(page).fill(input);
  await runButton(page).click();
}

// toContainText/toHaveText normalise whitespace, which would hide the
// two-space list-item indent and blank-line handling — compare the raw
// textContent of the output <pre> instead.
async function outputText(page: Page): Promise<string> {
  return workbench(page).evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? '');
}

async function expectExactOutput(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
}

async function captureDownload(page: Page): Promise<{ filename: string; text: string }> {
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink(page).click()]);
  return {
    filename: download.suggestedFilename(),
    text: (await readFile((await download.path())!)).toString('utf8'),
  };
}

test('markdown-to-html landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/markdown-to-html\/$/);
  await expect(page.getByRole('heading', { name: TOOL_TITLE, level: 1 })).toBeVisible();

  for (const id of ['convert-markdown', 'worked-example', 'construct-rules', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('section[aria-labelledby="convert-markdown"]');
  await expect(steps).toContainText('Markdown source');
  await expect(steps).toContainText('Import .md file');
  await expect(steps).toContainText('Convert to HTML');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('Download converted.html');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked example carries the probe-verified source and HTML exactly.
  const figures = page.locator('.mth-example figure pre');
  expect(await figures.nth(0).textContent()).toBe(workedInput);
  expect(await figures.nth(1).textContent()).toBe(workedHtml);
  const workedCases = await loadCases();
  const worked = workedCases.find((c) => c.name === 'worked')!;
  expect(worked).toMatchObject({ input: workedInput, text: workedHtml });
  expect(worked.meta).toBe('Converted Markdown (320 chars of HTML).');

  // The construct table carries the probed conversions, including the
  // literal fall-throughs (ordered lists, rules, tables, strikethrough).
  const ruleRows = await page.locator('.mth-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(ruleRows).toHaveLength(14);
  expect(ruleRows[0]).toEqual(['# to ###### plus a space', '<h1> to <h6>', expect.stringContaining('Seven or more #')]);
  expect(ruleRows[2]?.[1]).toBe('<p>1. first</p>');
  expect(ruleRows[8]?.[0]).toContain('[text](https://');
  expect(ruleRows[11]?.[0]).toBe('--- horizontal rule');
  expect(ruleRows[12]?.[1]).toBe('<p>| pipe | table |</p>');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('One paragraph per line');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Converted Markdown (0 chars of HTML).');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('section[aria-labelledby="limits-and-edge-cases"] .mth-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('converted.html');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TOOL_TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('markdown-to-html fixture cases replay through the real controls with exact HTML, meta and download', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const cases = await loadCases();
  expect(cases.length).toBeGreaterThanOrEqual(15);
  const byName = new Map(cases.map((c) => [c.name, c]));
  // The landing's worked example is replayed from the fixture, verbatim.
  expect(byName.get('worked')).toMatchObject({ input: workedInput, text: workedHtml });

  await page.goto(ROUTE);

  for (const c of cases) {
    if (!c.live) continue;
    await runConvert(page, c.input);
    await expect(metaLine(page)).toHaveText(c.meta);
    await expectExactOutput(page, c.text);
    await expect(errorLine(page)).toBeHidden();
  }

  // The download carries the same fragment as the output, under the fixed
  // converted.html name — checked for the worked example and for empty input.
  const worked = byName.get('worked')!;
  await runConvert(page, worked.input);
  await expect(metaLine(page)).toHaveText(worked.meta);
  await expectExactOutput(page, worked.text);
  const workedDownload = await captureDownload(page);
  expect(workedDownload.filename).toBe(worked.download.filename);
  expect(workedDownload.filename).toBe('converted.html');
  expect(workedDownload.text).toBe(worked.text);
  expect(workedDownload.text).toBe(worked.download.content);

  const empty = byName.get('empty')!;
  await runConvert(page, empty.input);
  await expect(metaLine(page)).toHaveText(empty.meta);
  await expectExactOutput(page, '');
  const emptyDownload = await captureDownload(page);
  expect(emptyDownload.filename).toBe('converted.html');
  expect(emptyDownload.text).toBe('');

  await expect(errorLine(page)).toBeHidden();
  expect(uploads).toEqual([]);
});

test('markdown-to-html landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-to-html stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-to-html/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mth-section')).toHaveCount(0);
});
