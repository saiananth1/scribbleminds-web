import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('markdown-to-html landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/markdown-to-html/');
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
