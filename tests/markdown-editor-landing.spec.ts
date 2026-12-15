import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The studio behind the custom workspace
// (src/components/interactive/MarkdownStudio.astro, mounted by
// src/tools/definitions/markdown-editor/workspace.astro) has no markdown
// package behind it: a hand-written esc/inline/toHtml converter (lines
// 41-80) builds the preview HTML, render() assigns it to
// article[data-preview] via innerHTML with an empty-source fallback, and
// the status line counts whitespace-separated tokens and the raw length
// of the SOURCE text. Download Markdown saves the editor value verbatim
// as markdown.md (text/markdown); Download HTML wraps toHtml(source) in a
// fixed doctype/meta/title/body template saved as markdown.html
// (text/html). Expected preview HTML, status text and download contents
// come from tests/fixtures/examples/markdown-editor/cases.json, written
// by .scratch/markdown-editor-probe/probe.mjs porting that code verbatim.
test.use({ serviceWorkers: 'block' });

const ROUTE = '/text-tools/markdown-editor/';
const TITLE = 'Markdown Editor';
const casesFile = fileURLToPath(new URL('./fixtures/examples/markdown-editor/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface DownloadExpectation {
  filename: string;
  blobType: string;
  content: string;
}

interface MarkdownCase {
  name: string;
  kind: string;
  live: boolean;
  source: string;
  expectedPreviewHtml: string;
  expectedPreviewShown: string;
  words: number;
  characters: number;
  expectedStatus: string;
  downloadMarkdown: DownloadExpectation;
  downloadHtml: DownloadExpectation;
}

interface CasesBook {
  cases: MarkdownCase[];
}

async function loadCases(): Promise<CasesBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CasesBook;
}

function byName(cases: MarkdownCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Attribute locators from MarkdownStudio.astro / StudioHeroShell.astro:
// textarea[data-entry-for="input"] on the landing stage, and
// textarea[data-input], [data-preview], [data-status] and
// [data-action="download-html"|"download-md"|"clear"] inside
// #studio-markdown-editor. Role locators would collide with guide text
// repeating the same control names.
const studio = (page: Page) => page.locator('#studio-markdown-editor');
const entryField = (page: Page) => page.locator('[data-entry-for="input"]');
const launchButton = (page: Page) => page.locator('[data-studio-launch]');
const editorField = (page: Page) => studio(page).locator('textarea[data-input]');
const previewBox = (page: Page) => studio(page).locator('article[data-preview]');
const statusLine = (page: Page) => studio(page).locator('[data-status]');
const downloadMdButton = (page: Page) => studio(page).locator('[data-action="download-md"]');
const downloadHtmlButton = (page: Page) => studio(page).locator('[data-action="download-html"]');
const clearButton = (page: Page) => studio(page).locator('[data-action="clear"]');

async function openWorkspace(page: Page) {
  await page.goto(ROUTE);
  await launchButton(page).click();
  await expect(editorField(page)).toBeVisible({ timeout: 15000 });
}

async function previewHtml(page: Page): Promise<string> {
  return previewBox(page).evaluate((el) => el.innerHTML);
}

// The preview is rebuilt synchronously on each input event, but poll so a
// fill -> render ordering hiccup cannot flake the comparison.
async function expectPreviewHtml(page: Page, expected: string) {
  await expect.poll(() => previewHtml(page), { timeout: 15000 }).toBe(expected);
}

async function captureDownload(page: Page, click: () => Promise<void>): Promise<{ filename: string; text: string }> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return {
    filename: download.suggestedFilename(),
    text: (await readFile((await download.path())!)).toString('utf8'),
  };
}

test('markdown-editor landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const book = await loadCases();
  const cases = byName(book.cases);
  const worked = cases.get('worked mini-document')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/markdown-editor\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['write-and-preview', 'worked-example', 'how-the-preview-is-built', 'limits-and-downloads']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('section[aria-labelledby="write-and-preview"]');
  await expect(steps).toContainText('Markdown to preview');
  await expect(steps).toContainText('Paste your Markdown');
  await expect(steps).toContainText('Open Markdown Editor');
  await expect(steps).toContainText('Nothing to preview yet.');
  await expect(steps).toContainText('Download Markdown');
  await expect(steps).toContainText('markdown.md');
  await expect(steps).toContainText('Download HTML');
  await expect(steps).toContainText('markdown.html');
  await expect(steps).toContainText('Clear');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked example carries the probe-verified source and preview HTML.
  const snippets = await page.locator('.md-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual([worked.source, worked.expectedPreviewHtml]);
  const exampleSection = page.locator('section[aria-labelledby="worked-example"]');
  await expect(exampleSection).toContainText(worked.expectedStatus);
  await expect(exampleSection).toContainText('markdown.md');
  await expect(exampleSection).toContainText('markdown.html');

  const how = page.locator('section[aria-labelledby="how-the-preview-is-built"]');
  await expect(how).toContainText('code element containing a strong element');
  await expect(how).toContainText('appears as visible text');
  await expect(how).toContainText('counts 2 words');
  await expect(how).toContainText('toLocaleString()');

  const limits = page.locator('section[aria-labelledby="limits-and-downloads"]');
  await expect(limits).toContainText('Ordered lists');
  await expect(limits).toContainText('text/markdown');
  await expect(limits).toContainText('text/html');
  await expect(limits).toContainText('<!doctype html>');
  await expect(limits).toContainText('Markdown preview');
  await expect(limits).toContainText('no stylesheet');

  // Parser-scope detail stays in a closed disclosure.
  const details = page.locator('.md-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details).toContainText('markdown.html');
  await expect(details).toContainText('Nothing to preview yet.');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);
});

test('markdown-editor live replay: empty fallback, worked document preview, word count and both downloads', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName((await loadCases()).cases);
  const worked = cases.get('worked mini-document')!;
  const empty = cases.get('empty editor')!;

  await openWorkspace(page);

  // Opening the studio renders the still-empty editor: status stays at the
  // initial text and the preview shows its empty-source fallback.
  await expect(editorField(page)).toHaveValue('');
  await expect(statusLine(page)).toHaveText(empty.expectedStatus);
  await expectPreviewHtml(page, empty.expectedPreviewShown);

  await editorField(page).fill(worked.source);

  // Preview structure: heading, strong paragraph, two-item list with code,
  // blockquote, and a new-tab anchor — the exact innerHTML from the probe.
  await expect(previewBox(page).locator('h1')).toHaveText('Weekly notes');
  await expect(previewBox(page).locator('strong')).toHaveText('release');
  await expect(previewBox(page).locator('li')).toHaveCount(2);
  await expect(previewBox(page).locator('li').first()).toHaveText('Write the heading');
  await expect(previewBox(page).locator('li').nth(1)).toContainText('Check the preview');
  await expect(previewBox(page).locator('code')).toHaveText('preview');
  await expect(previewBox(page).locator('blockquote')).toHaveText('Read it back before sending.');
  const anchor = previewBox(page).locator('a');
  await expect(anchor).toHaveCount(1);
  await expect(anchor).toHaveAttribute('href', 'https://example.com/guide');
  await expect(anchor).toHaveAttribute('target', '_blank');
  await expect(anchor).toHaveAttribute('rel', 'noopener noreferrer');
  await expectPreviewHtml(page, worked.expectedPreviewHtml);
  await expect(statusLine(page)).toHaveText(worked.expectedStatus);

  // Download Markdown: the typed source, byte for byte, as markdown.md.
  const md = await captureDownload(page, () => downloadMdButton(page).click());
  expect(md.filename).toBe(worked.downloadMarkdown.filename);
  expect(md.text).toBe(worked.source);
  expect(md.text).toBe(worked.downloadMarkdown.content);

  // Download HTML: the deterministic template around the same fragment.
  const html = await captureDownload(page, () => downloadHtmlButton(page).click());
  expect(html.filename).toBe(worked.downloadHtml.filename);
  expect(html.text).toContain('<h1>Weekly notes</h1>');
  expect(html.text).toBe(worked.downloadHtml.content);
});

test('markdown-editor live replay: headings counted, fenced code and link scope, then Clear restores the empty state', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName((await loadCases()).cases);

  await openWorkspace(page);

  // Heading hashes are source tokens: '# Title' style lines make this
  // five-token heading pair part of a 10-word status.
  const headings = cases.get('headings and inline emphasis')!;
  await editorField(page).fill(headings.source);
  await expectPreviewHtml(page, headings.expectedPreviewHtml);
  await expect(previewBox(page).locator('h1')).toHaveText('Title');
  await expect(previewBox(page).locator('h2 em')).toHaveText('two');
  await expect(statusLine(page)).toHaveText(headings.expectedStatus);

  // Fenced code: markup inside stays visible text; no <b> element appears
  // anywhere in the preview, in the code block or the paragraph after it.
  const fence = cases.get('fenced code escapes markup and ignores language')!;
  await editorField(page).fill(fence.source);
  await expectPreviewHtml(page, fence.expectedPreviewHtml);
  await expect(previewBox(page).locator('pre code')).toContainText('<b>hi</b>');
  await expect(previewBox(page).locator('b')).toHaveCount(0);
  await expect(statusLine(page)).toHaveText(fence.expectedStatus);

  // Links: only the https bracketed target becomes an anchor.
  const links = cases.get('links accept http and https only')!;
  await editorField(page).fill(links.source);
  await expectPreviewHtml(page, links.expectedPreviewHtml);
  await expect(previewBox(page).locator('a')).toHaveCount(1);
  await expect(previewBox(page).locator('a')).toHaveAttribute('href', 'https://example.com/guide');
  await expect(statusLine(page)).toHaveText(links.expectedStatus);

  // Clear empties the field and brings back the 0-word fallback preview.
  const empty = cases.get('empty editor')!;
  await clearButton(page).click();
  await expect(editorField(page)).toHaveValue('');
  await expect(statusLine(page)).toHaveText(empty.expectedStatus);
  await expectPreviewHtml(page, empty.expectedPreviewShown);
});

test('markdown-editor live replay: text typed in the opening field is carried into the workspace on Open', async ({ page }) => {
  await page.goto(ROUTE);
  await entryField(page).fill('# Carried over');
  await launchButton(page).click();

  await expect(editorField(page)).toBeVisible({ timeout: 15000 });
  await expect(editorField(page)).toHaveValue('# Carried over');
  await expect(previewBox(page).locator('h1')).toHaveText('Carried over');
  await expect(statusLine(page)).toHaveText('3 words · 14 characters');
});

test('markdown-editor landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-editor stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-editor/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.md-section')).toHaveCount(0);
});
