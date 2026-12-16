import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The custom workspace for this slug
// (src/tools/definitions/markdown-preview/workspace.astro) mounts the
// same shared MarkdownStudio.astro as the markdown-editor sibling, under
// the root id #studio-markdown-preview. That component has no markdown
// package behind it: a hand-written esc/inline/toHtml converter (lines
// 41-80) builds the preview HTML, render() assigns it to
// article[data-preview] via innerHTML with an empty-source fallback, and
// the status line counts whitespace-separated tokens and the raw length
// of the SOURCE text. Download Markdown saves the editor value verbatim
// as markdown.md (text/markdown); Download HTML wraps toHtml(source) in a
// fixed doctype/meta/title/body template saved as markdown.html
// (text/html). Expected preview HTML, status text and download contents
// come from tests/fixtures/examples/markdown-preview/cases.json, written
// by .scratch/markdown-preview-probe/probe.mjs porting that code verbatim.
test.use({ serviceWorkers: 'block' });

const ROUTE = '/text-tools/markdown-preview/';
const TITLE = 'Markdown Preview';
const casesFile = fileURLToPath(new URL('./fixtures/examples/markdown-preview/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|updates in this tab/i;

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
// #studio-markdown-preview. Role locators would collide with guide text
// repeating the same control names.
const studio = (page: Page) => page.locator('#studio-markdown-preview');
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

// The preview is rebuilt on each input event, but poll so a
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

test('markdown-preview landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/markdown-preview/');
});

test('markdown-preview live replay: empty fallback, worked document preview, word count and both downloads', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName((await loadCases()).cases);
  const worked = cases.get('worked preview-check document')!;
  const empty = cases.get('empty editor')!;

  await openWorkspace(page);

  // Opening the studio renders the still-empty editor: status stays at the
  // initial text and the preview shows its empty-source fallback.
  await expect(editorField(page)).toHaveValue('');
  await expect(statusLine(page)).toHaveText(empty.expectedStatus);
  await expectPreviewHtml(page, empty.expectedPreviewShown);

  await editorField(page).fill(worked.source);

  // Preview structure: heading, strong paragraph, two-item list with inline
  // code, blockquote, fenced block holding escaped markup, one https anchor,
  // and the local link left as bracket text — the exact innerHTML from the probe.
  await expect(previewBox(page).locator('h1')).toHaveText('Release preview');
  await expect(previewBox(page).locator('strong')).toHaveText('heading levels');
  await expect(previewBox(page).locator('ul')).toHaveCount(1);
  await expect(previewBox(page).locator('li')).toHaveCount(2);
  await expect(previewBox(page).locator('li').first()).toHaveText('First item');
  await expect(previewBox(page).locator('li').nth(1)).toContainText('Second with code');
  await expect(previewBox(page).locator('li code')).toHaveText('code');
  await expect(previewBox(page).locator('blockquote')).toHaveText('Read it back before sending.');
  await expect(previewBox(page).locator('pre code')).toContainText('<b>literal</b>');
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
  expect(html.text).toContain('<h1>Release preview</h1>');
  expect(html.text).toBe(worked.downloadHtml.content);
});

test('markdown-preview live replay: heading levels, list spacing split, constrained links, then Clear restores the empty state', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName((await loadCases()).cases);

  await openWorkspace(page);

  // Heading levels: one, two and three hashes render as h1, h2 and h3, with
  // inline marks still applied inside the headings.
  const headings = cases.get('heading levels shown in the preview')!;
  await editorField(page).fill(headings.source);
  await expectPreviewHtml(page, headings.expectedPreviewHtml);
  await expect(previewBox(page).locator('h1')).toHaveText('Top');
  await expect(previewBox(page).locator('h2 em')).toHaveText('section');
  await expect(previewBox(page).locator('h3 code')).toHaveText('detail');
  await expect(statusLine(page)).toHaveText(headings.expectedStatus);

  // List spacing: the blank line closes the first list, so the preview holds
  // two separate <ul> elements rather than one three-item list.
  const lists = cases.get('list grouping and blank-line spacing')!;
  await editorField(page).fill(lists.source);
  await expectPreviewHtml(page, lists.expectedPreviewHtml);
  await expect(previewBox(page).locator('ul')).toHaveCount(2);
  await expect(previewBox(page).locator('ul').first().locator('li')).toHaveCount(2);
  await expect(previewBox(page).locator('ul').nth(1)).toContainText('gamma alone');
  await expect(statusLine(page)).toHaveText(lists.expectedStatus);

  // Links: http and https bracketed targets become anchors; the relative
  // link and the bare address stay as paragraph text.
  const links = cases.get('links become anchors only for http targets')!;
  await editorField(page).fill(links.source);
  await expectPreviewHtml(page, links.expectedPreviewHtml);
  await expect(previewBox(page).locator('a')).toHaveCount(2);
  await expect(previewBox(page).locator('a').first()).toHaveAttribute('href', 'https://example.com/guide');
  await expect(previewBox(page).locator('a').nth(1)).toHaveAttribute('href', 'http://example.com/mirror');
  await expect(statusLine(page)).toHaveText(links.expectedStatus);

  // Fenced code: markup and the comparison sign stay visible text; no <b>
  // element appears anywhere in the preview.
  const fence = cases.get('fenced code escapes markup and drops the language word')!;
  await editorField(page).fill(fence.source);
  await expectPreviewHtml(page, fence.expectedPreviewHtml);
  await expect(previewBox(page).locator('pre code')).toContainText('<b>hi</b>');
  await expect(previewBox(page).locator('b')).toHaveCount(0);
  await expect(statusLine(page)).toHaveText(fence.expectedStatus);

  // Clear empties the field and brings back the 0-word fallback preview.
  const empty = cases.get('empty editor')!;
  await clearButton(page).click();
  await expect(editorField(page)).toHaveValue('');
  await expect(statusLine(page)).toHaveText(empty.expectedStatus);
  await expectPreviewHtml(page, empty.expectedPreviewShown);
});

test('markdown-preview live replay: text typed in the opening field is carried into the workspace on Open', async ({ page }) => {
  await page.goto(ROUTE);
  await entryField(page).fill('# Carried over');
  await launchButton(page).click();

  await expect(editorField(page)).toBeVisible({ timeout: 15000 });
  await expect(editorField(page)).toHaveValue('# Carried over');
  await expect(previewBox(page).locator('h1')).toHaveText('Carried over');
  await expect(statusLine(page)).toHaveText('3 words · 14 characters');
});

test('markdown-preview landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-preview stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-preview/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mp-section')).toHaveCount(0);
});
