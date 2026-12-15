import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The playground's output is the assembled document string from PlaygroundStudio.astro:
// `<!doctype html><style>\n${css}\n</style>\n${html}` (css-playground branch of
// buildDoc). That same string is assigned to iframe[data-preview].srcdoc on the
// 250 ms-debounced input render, on Run Preview, and on studio-open, and it is
// the text Download HTML saves as css-playground.html. There are no property
// controls: the CSS field is free text and is inserted verbatim, with no
// validation, selector generation or added wrapper. The expected documents
// below replicate buildDoc for fixed field values and were produced by
// .scratch/css-playground-probe/probe.mjs (6 cases, including the empty
// defaults and the invalid-declaration passthrough).
const ROUTE = '/developer-tools/css-playground/';
const CARD_HTML = '<p class="card">Preview card</p>';
const CSS_BORDER = '.card { border: 2px solid #051c2c; padding: 16px; }';
const CSS_SHADOW =
  '.card { background: #2251ff; border-radius: 12px; box-shadow: 0 8px 24px rgba(5, 28, 44, 0.25); padding: 16px; }';
const CSS_TRANSFORM = '.card { transform: rotate(-2deg); }';
const CSS_INVALID = '.card { border: 2px solid ; padding: 16px; }';
const CSS_HERO_ONLY = '.card { color: #2251ff; }';
const UPDATED_STATUS = 'Preview updated just now.';

const buildDoc = (html: string, css: string) => `<!doctype html><style>\n${css}\n</style>\n${html}`;
const EMPTY_DOC = buildDoc('', '');

const studio = (page: Page) => page.locator('#studio-css-playground');
const htmlInput = (page: Page) => studio(page).locator('textarea[data-html]');
const cssInput = (page: Page) => studio(page).locator('textarea[data-css]');
const previewFrame = (page: Page) => studio(page).locator('iframe[data-preview]');
const statusLine = (page: Page) => studio(page).locator('[data-status]');
const runButton = (page: Page) => studio(page).locator('[data-action="run"]');
const cardInPreview = (page: Page) =>
  page.frameLocator('#studio-css-playground iframe[data-preview]').locator('.card');

// The workspace fields are hidden on the landing stage until the studio opens.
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

async function previewStyle(page: Page, property: string) {
  return cardInPreview(page).evaluate(
    (el, prop) => getComputedStyle(el).getPropertyValue(prop),
    property,
  );
}

test('css-playground landing presents the guide without trust phrases or example downloads and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/css-playground\/$/);
  await expect(page.getByRole('heading', { name: 'CSS Playground', level: 1 })).toBeVisible();

  for (const id of ['write-html-and-css', 'worked-examples', 'how-the-preview-document-is-assembled', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Steps quote the real controls: opening CSS field, the two workspace
  // fields, the debounced preview / Run Preview, and Download HTML.
  const steps = page.locator('.cp-steps');
  await expect(steps).toContainText('Open CSS Playground');
  await expect(steps).toContainText('Paste your code');
  await expect(steps).toContainText('HTML');
  await expect(steps).toContainText('CSS');
  await expect(steps).toContainText('no sliders');
  await expect(steps).toContainText('250 ms');
  await expect(steps).toContainText('Run Preview');
  await expect(steps).toContainText(UPDATED_STATUS);
  await expect(steps).toContainText('Download HTML');
  await expect(steps).toContainText('css-playground.html');
  await expect(steps).toContainText('no separate CSS-only output');

  // Worked examples carry the probe-verified assembled documents.
  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(worked).toContainText('Both fields empty');
  await expect(worked).toContainText('border: 2px solid #051c2c');
  await expect(worked).toContainText('box-shadow: 0 8px 24px rgba(5, 28, 44, 0.25)');
  await expect(worked).toContainText('transform: rotate(-2deg)');
  await expect(worked).toContainText('srcdoc');

  const how = page.locator('section[aria-labelledby="how-the-preview-document-is-assembled"]');
  await expect(how).toContainText('allow-scripts allow-modals');
  await expect(how).toContainText('Playground preview');
  await expect(how).toContainText('250 ms');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(UPDATED_STATUS);
  await expect(limits).toContainText('border: 2px solid ;');
  await expect(limits).toContainText('removes the preview iframe');

  // File identity and carry-over detail stays in a closed disclosure.
  const details = page.locator('.cp-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details).toContainText('text/html');
  await expect(details).toContainText('css-playground.html');
  await expect(details).toContainText('4,000 ms');
  await expect(details).toContainText('No defaults are seeded');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'CSS Playground', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('css-playground replay: empty defaults render the empty assembled document on open', async ({ page }) => {
  await page.goto(ROUTE);
  await openWorkspace(page);

  await expect(htmlInput(page)).toHaveValue('');
  await expect(cssInput(page)).toHaveValue('');
  // studio-open renders immediately from the still-empty fields.
  await expectSrcdoc(page, EMPTY_DOC);
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
  await expect(previewFrame(page)).toHaveAttribute('sandbox', 'allow-scripts allow-modals');
  await expect(previewFrame(page)).toHaveAttribute('title', 'Playground preview');
  const frameBody = page.frameLocator('#studio-css-playground iframe[data-preview]').locator('body');
  await expect(frameBody).toHaveText('');
});

test('css-playground replay: CSS typed on the opening panel is carried into the workspace CSS field', async ({ page }) => {
  await page.goto(ROUTE);
  const entry = page.locator('[data-entry-for="css"]');
  await entry.fill(CSS_HERO_ONLY);
  await page.locator('[data-studio-launch]').click();

  await expect(cssInput(page)).toBeVisible({ timeout: 15000 });
  await expect(cssInput(page)).toHaveValue(CSS_HERO_ONLY);
  await expect(htmlInput(page)).toHaveValue('');
  // The opening-panel entry is cleared once carried over.
  await expect(entry).toHaveValue('');
  await expectSrcdoc(page, buildDoc('', CSS_HERO_ONLY));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
});

test('css-playground replay: exact assembled documents and preview styles for fixed CSS values', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  await openWorkspace(page);

  // Border + padding, rebuilt immediately via Run Preview.
  await htmlInput(page).fill(CARD_HTML);
  await cssInput(page).fill(CSS_BORDER);
  await runButton(page).click();
  await expectSrcdoc(page, buildDoc(CARD_HTML, CSS_BORDER));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
  await expect(cardInPreview(page)).toBeVisible();
  await expect(cardInPreview(page)).toHaveText('Preview card');
  await expect(cardInPreview(page)).toHaveCSS('border-top-width', '2px');
  await expect(cardInPreview(page)).toHaveCSS('border-top-style', 'solid');
  await expect(cardInPreview(page)).toHaveCSS('border-top-color', 'rgb(5, 28, 44)');
  await expect(cardInPreview(page)).toHaveCSS('padding-top', '16px');

  // Background + radius + shadow, rebuilt by the 250 ms debounced input render
  // alone (no Run Preview click for this change).
  await cssInput(page).fill(CSS_SHADOW);
  await expectSrcdoc(page, buildDoc(CARD_HTML, CSS_SHADOW));
  await expect(cardInPreview(page)).toHaveCSS('background-color', 'rgb(34, 81, 255)');
  await expect(cardInPreview(page)).toHaveCSS('border-radius', '12px');
  await expect(cardInPreview(page)).toHaveCSS('padding-top', '16px');
  expect(await previewStyle(page, 'box-shadow')).toContain('0px 8px 24px');

  // Transform: the assembled document is exact; the frame applies a computed
  // matrix, so the style assertion is that a transform is in effect.
  await cssInput(page).fill(CSS_TRANSFORM);
  await runButton(page).click();
  await expectSrcdoc(page, buildDoc(CARD_HTML, CSS_TRANSFORM));
  await expect(cardInPreview(page)).toBeVisible();
  await expect.poll(() => previewStyle(page, 'transform'), { timeout: 15000 }).not.toBe('none');
});

test('css-playground replay: invalid CSS is passed verbatim with no tool error, and clearing CSS empties the style block', async ({ page }) => {
  await page.goto(ROUTE);
  await openWorkspace(page);

  await htmlInput(page).fill(CARD_HTML);
  await cssInput(page).fill(CSS_INVALID);
  await runButton(page).click();
  // buildDoc performs no validation: the incomplete declaration reaches the
  // preview document exactly as typed.
  await expectSrcdoc(page, buildDoc(CARD_HTML, CSS_INVALID));
  await expect(statusLine(page)).toHaveText(UPDATED_STATUS);
  await expect(cardInPreview(page)).toBeVisible();
  await expect(cardInPreview(page)).toHaveText('Preview card');
  await expect(cardInPreview(page)).toHaveCSS('padding-top', '16px');

  // Clearing the CSS field leaves the literal empty style block between the
  // assembly newlines; there is no refusal for an empty field.
  await cssInput(page).fill('');
  await runButton(page).click();
  await expectSrcdoc(page, buildDoc(CARD_HTML, ''));
  await expect(cardInPreview(page)).toBeVisible();
  await expect(cardInPreview(page)).toHaveText('Preview card');
});

test('css-playground landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for css-playground stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/css-playground/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cp-section')).toHaveCount(0);
});
