import { expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

// The playground's output is the single HTML field value itself: for slug
// 'html-playground', buildDoc in PlaygroundStudio.astro falls through to
// `return html`, so the assembled document is the textarea value verbatim —
// no doctype, wrapper, <style> or <script> is added and nothing is escaped.
// That same string is assigned to iframe[data-preview].srcdoc on the 250 ms-
// debounced input render, on Run Preview, and on studio-open, and it is the
// text Download HTML saves as html-playground.html. There is one editor
// (textarea[data-html], 14 rows): no separate CSS or JS pane exists for this
// slug. The expected documents below replicate buildDoc for fixed field
// values and were produced by .scratch/html-playground-probe/probe.mjs
// (6 cases, including the empty default, the hero carry-over, a full document
// and a literal </script> inside a JS string).
const ROUTE = '/developer-tools/html-playground/';
const HERO_ONLY = '<p class="card">From opening panel</p><style>.card { color: #2251ff; }</style>';
const STYLED = [
  '<style>.card { border: 2px solid #051c2c; padding: 16px; }</style>',
  '<p class="card">Preview card</p>',
].join('\n');
const COUNTER = [
  '<p id="count">Count: 0</p>',
  '<button id="inc" type="button">Add one</button>',
  "<script>let n = 0; document.getElementById('inc').addEventListener('click', () => { n += 1; document.getElementById('count').textContent = 'Count: ' + n; });</script>",
].join('\n');
const SCRIPT_CLOSE_IN_STRING =
  '<script>const label = "</script>"; document.getElementById("x").textContent = label;</script><p id="x">before</p>';
const UPDATED_STATUS = 'Preview updated just now.';

const buildDoc = (html: string) => html;

const studio = (page: Page) => page.locator('#studio-html-playground');
const htmlInput = (page: Page) => studio(page).locator('textarea[data-html]');
const previewFrame = (page: Page) => studio(page).locator('iframe[data-preview]');
const statusLine = (page: Page) => studio(page).locator('[data-status]');
const runButton = (page: Page) => studio(page).locator('[data-action="run"]');
const downloadButton = (page: Page) => studio(page).locator('[data-action="download"]');
const frame = (page: Page) => page.frameLocator('#studio-html-playground iframe[data-preview]');
const cardInPreview = (page: Page) => frame(page).locator('.card');

// The workspace field is hidden on the landing stage until the studio opens.
// Attribute locators avoid collisions with guide text quoting the labels.
async function openWorkspace(page: Page) {
  await page.locator('[data-studio-launch]').click();
  await expect(htmlInput(page)).toBeVisible({ timeout: 15000 });
}

async function currentSrcdoc(page: Page) {
  return previewFrame(page).evaluate((el) => (el as HTMLIFrameElement).srcdoc);
}

async function expectSrcdoc(page: Page, expected: string) {
  await expect.poll(() => currentSrcdoc(page), { timeout: 15000 }).toBe(expected);
}

test('html-playground landing presents the guide without trust phrases or example downloads and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/html-playground\/$/);
  await expect(page.getByRole('heading', { name: 'HTML / CSS / JS Playground', level: 1 })).toBeVisible();

  for (const id of [
    'write-the-whole-page',
    'worked-examples',
    'how-the-source-becomes-the-preview',
    'limits-and-errors',
  ]) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Steps quote the real controls: opening HTML field, the single workspace
  // field, the debounced preview / Run Preview, and Download HTML.
  const steps = page.locator('.hp-steps');
  await expect(steps).toContainText('Open HTML / CSS / JS Playground');
  await expect(steps).toContainText('Paste your code');
  await expect(steps).toContainText('14 rows');
  await expect(steps).toContainText('no separate CSS or JavaScript panes');
  await expect(steps).toContainText('250 ms');
  await expect(steps).toContainText('Run Preview');
  await expect(steps).toContainText(UPDATED_STATUS);
  await expect(steps).toContainText('Download HTML');
  await expect(steps).toContainText('html-playground.html');
  await expect(steps).toContainText('no separate CSS or JavaScript files');

  // Worked examples carry the probe-verified assembled documents.
  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(worked).toContainText('Field empty');
  await expect(worked).toContainText('border: 2px solid #051c2c');
  await expect(worked).toContainText('Count: 0');
  await expect(worked).toContainText('Full document');
  await expect(worked).toContainText('srcdoc');

  const how = page.locator('section[aria-labelledby="how-the-source-becomes-the-preview"]');
  await expect(how).toContainText('allow-scripts allow-modals');
  await expect(how).toContainText('Playground preview');
  await expect(how).toContainText('250 ms');
  await expect(how).toContainText('no escaping');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(UPDATED_STATUS);
  await expect(limits).toContainText('closing script tag');
  await expect(limits).toContainText('removes the preview iframe');

  // File identity and carry-over detail stays in a closed disclosure.
  const details = page.locator('.hp-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details).toContainText('text/html');
  await expect(details).toContainText('html-playground.html');
  await expect(details).toContainText('4,000 ms');
  await expect(details).toContainText('No defaults are seeded');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'HTML / CSS / JS Playground', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('html-playground replay: empty default renders the empty document on open, with no CSS pane', async ({ page }) => {
  await page.goto(ROUTE);
  await openWorkspace(page);

  await expect(htmlInput(page)).toHaveValue('');
  await expect(studio(page).locator('textarea[data-css]')).toHaveCount(0);
  // studio-open renders immediately from the still-empty field: srcdoc is ''.
  await expectSrcdoc(page, buildDoc(''));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
  await expect(previewFrame(page)).toHaveAttribute('sandbox', 'allow-scripts allow-modals');
  await expect(previewFrame(page)).toHaveAttribute('title', 'Playground preview');
  await expect(frame(page).locator('body')).toHaveText('');
});

test('html-playground replay: HTML typed on the opening panel is carried into the workspace field', async ({ page }) => {
  await page.goto(ROUTE);
  const entry = page.locator('[data-entry-for="html"]');
  await entry.fill(HERO_ONLY);
  await page.locator('[data-studio-launch]').click();

  await expect(htmlInput(page)).toBeVisible({ timeout: 15000 });
  await expect(htmlInput(page)).toHaveValue(HERO_ONLY);
  // The opening-panel entry is cleared once carried over.
  await expect(entry).toHaveValue('');
  await expectSrcdoc(page, buildDoc(HERO_ONLY));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
  await expect(cardInPreview(page)).toBeVisible();
  await expect(cardInPreview(page)).toHaveText('From opening panel');
  await expect(cardInPreview(page)).toHaveCSS('color', 'rgb(34, 81, 255)');
});

test('html-playground replay: exact documents, download identity and a running script counter', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  await openWorkspace(page);

  // Styled fragment, rebuilt immediately via Run Preview. The document is the
  // field text itself: the <style> block is part of that text, not a pane.
  await htmlInput(page).fill(STYLED);
  await runButton(page).click();
  await expectSrcdoc(page, buildDoc(STYLED));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
  await expect(cardInPreview(page)).toBeVisible();
  await expect(cardInPreview(page)).toHaveText('Preview card');
  await expect(cardInPreview(page)).toHaveCSS('border-top-width', '2px');
  await expect(cardInPreview(page)).toHaveCSS('border-top-style', 'solid');
  await expect(cardInPreview(page)).toHaveCSS('border-top-color', 'rgb(5, 28, 44)');
  await expect(cardInPreview(page)).toHaveCSS('padding-top', '16px');

  // Download HTML saves the same string, byte for byte, as html-playground.html.
  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton(page).click()]);
  expect(download.suggestedFilename()).toBe('html-playground.html');
  expect((await readFile((await download.path())!)).toString('utf8')).toBe(buildDoc(STYLED));

  // Click counter, rebuilt by the 250 ms debounced input render alone (no Run
  // Preview click for this change). The <script> typed in the field runs in
  // the sandboxed frame: clicking its button updates the count paragraph.
  await htmlInput(page).fill(COUNTER);
  await expectSrcdoc(page, buildDoc(COUNTER));
  await expect(frame(page).locator('#count')).toHaveText('Count: 0');
  await frame(page).locator('#inc').click();
  await expect(frame(page).locator('#count')).toHaveText('Count: 1');
});

test('html-playground replay: a literal closing script tag in a JS string is passed unescaped, and clearing empties the document', async ({ page }) => {
  await page.goto(ROUTE);
  await openWorkspace(page);

  await htmlInput(page).fill(SCRIPT_CLOSE_IN_STRING);
  await runButton(page).click();
  // buildDoc performs no escaping: the literal </script> inside the JS string
  // reaches the preview document exactly as typed. (No DOM effect is asserted
  // for this case: the frame parser ends the script element there.)
  await expectSrcdoc(page, buildDoc(SCRIPT_CLOSE_IN_STRING));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);

  // Clearing the field leaves the empty document; there is no refusal for an
  // empty field.
  await htmlInput(page).fill('');
  await runButton(page).click();
  await expectSrcdoc(page, buildDoc(''));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
});

test('html-playground landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for html-playground stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/html-playground/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hp-section')).toHaveCount(0);
});
