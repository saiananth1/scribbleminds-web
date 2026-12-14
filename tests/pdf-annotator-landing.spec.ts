import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Worked example assets (test-only, never published):
// report.pdf is a generated 2-page fixture (595x842, one line per page).
// report-annotated.pdf is its expected-shape counterpart produced by a Node
// probe replaying the annotate-content.ts drawing calls with pdf-lib:
// 1,095 input bytes -> 2,173 output bytes, page count kept at 2, the note
// wording present as page text, and no PDF annotation objects on either page.
const examplePdf = fileURLToPath(new URL('./fixtures/examples/pdf-annotator/report.pdf', import.meta.url));
const expectedPdf = fileURLToPath(new URL('./fixtures/examples/pdf-annotator/report-annotated.pdf', import.meta.url));

const bannedPhrases = [
  'runs in your browser',
  'no sign-up required',
  'original stays intact',
  'no uploads required',
  'zero uploads',
];

async function pickPdf(page: Page, path: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles(path);
}

async function placeAt(page: Page, fx = 0.2, fy = 0.2) {
  const before = await page.locator('[data-annotation]').count();
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: box.width * fx, y: box.height * fy } });
  await expect(page.locator('[data-annotation]')).toHaveCount(before + 1);
}

async function drawStroke(page: Page) {
  const before = await page.locator('[data-annotation]').count();
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  const x = box.x + box.width * 0.2;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(x + step * 12, y + step * 6);
  }
  await page.mouse.up();
  try {
    await expect(page.locator('[data-annotation]')).toHaveCount(before + 1, { timeout: 2000 });
    return;
  } catch {
    // Mobile emulation may not translate synthetic mouse drags into pointer
    // events; replay the same gesture as real PointerEvents instead.
  }
  await page.locator('[data-overlay]').evaluate((overlay) => {
    const rect = overlay.getBoundingClientRect();
    const at = (fx: number, fy: number) => ({ clientX: rect.left + rect.width * fx, clientY: rect.top + rect.height * fy });
    const fire = (type: string, point: { clientX: number; clientY: number }) =>
      overlay.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 7, ...point,
      }));
    fire('pointerdown', at(0.2, 0.3));
    for (let step = 1; step <= 8; step += 1) fire('pointermove', at(0.2 + step * 0.02, 0.3 + step * 0.01));
    fire('pointerup', at(0.36, 0.38));
  });
  await expect(page.locator('[data-annotation]')).toHaveCount(before + 1);
}

async function readPdf(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    const pages = document.numPages;
    const text: string[] = [];
    const annotationCounts: number[] = [];
    for (let index = 0; index < pages; index += 1) {
      const pdfPage = await document.getPage(index + 1);
      const content = await pdfPage.getTextContent();
      text.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '));
      annotationCounts.push((await pdfPage.getAnnotations()).length);
    }
    const ops = await (await document.getPage(1)).getOperatorList();
    const byCode = new Map<number, string>(Object.entries(OPS).map(([name, code]) => [code as number, name]));
    return {
      pages,
      text,
      annotationCounts,
      names: ops.fnArray.map((fn: number) => byCode.get(fn) ?? String(fn)),
      paints: ops.fnArray.flatMap((fn: number, index: number) =>
        byCode.get(fn) === 'constructPath' && Array.isArray(ops.argsArray[index]) ? [ops.argsArray[index][0] as number] : []),
    };
  } finally {
    await task.destroy();
  }
}

test('pdf-annotator landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-annotator/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-annotator\/$/);
  await expect(page.getByRole('heading', { name: 'Annotate PDF', level: 1 })).toBeVisible();

  // No trust-checklist phrases and no downloadable example files anywhere on the public page.
  const bodyText = (await page.locator('body').innerText()).toLowerCase();
  for (const phrase of bannedPhrases) expect(bodyText).not.toContain(phrase);
  await expect(page.locator('a[href$=".pdf"]')).toHaveCount(0);
  await expect(page.locator('.pa-example a')).toHaveCount(0);

  // Section shell: section headings focusable, details closed, back-to-tool link.
  for (const id of ['choose-mark', 'annotate-steps', 'drawn-onto-page', 'technical-details']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.pa-technical')).not.toHaveAttribute('open', '');
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Illustrated choices and the worked example quote the real controls and output name.
  await expect(page.locator('section[aria-labelledby="choose-mark"]')).toContainText('Highlight');
  await expect(page.locator('section[aria-labelledby="choose-mark"]')).toContainText('Draw');
  await expect(page.locator('section[aria-labelledby="choose-mark"]')).toContainText('Note');
  await expect(page.locator('section[aria-labelledby="choose-mark"]')).toContainText('Shapes');
  await expect(page.locator('.pa-example')).toContainText('Check this figure');
  await expect(page.locator('.pa-example')).toContainText('report-annotated.pdf');
  await expect(page.locator('.pa-steps')).toContainText('Choose PDF');
  await expect(page.locator('.pa-steps')).toContainText('Annotation to place');
  await expect(page.locator('.pa-steps')).toContainText('Save PDF');

  // Persistence truth is stated on the visible page, not buried.
  const drawn = page.locator('section[aria-labelledby="drawn-onto-page"]');
  await expect(drawn).toContainText('not stored as comments');
  await expect(drawn).toContainText('drawn into the page content itself');
  await expect(drawn).toContainText('Flatten form fields on export');

  // Technical rows, limits and verbatim stop messages live in the closed details.
  await page.locator('.pa-technical summary').click();
  await expect(page.locator('.pa-technical')).toHaveAttribute('open', '');
  const technical = page.locator('.pa-technical-body');
  await expect(technical).toContainText('45% opacity');
  await expect(technical).toContainText('2.5 pt');
  await expect(technical).toContainText('200 annotations per export');
  await expect(technical).toContainText('500 characters');
  await expect(technical).toContainText('2,000 sampled points');
  await expect(technical).toContainText('10 MB');
  await expect(technical).toContainText('100 pages');
  await expect(technical).toContainText('Add at least one highlight, drawing, note, or shape before saving.');
  await expect(technical).toContainText('Type the note text you want to add first.');
  await expect(technical).toContainText('This PDF is encrypted. Choose an unlocked copy and try again.');
  await expect(technical).toContainText('the whole flatten pass is skipped');

  // The expected-shape fixture beside the test really carries page content, not annotations.
  const expectedBytes = await readFile(expectedPdf);
  expect(expectedBytes.length).toBe(2173);
  const expected = await readPdf(new Uint8Array(expectedBytes));
  expect(expected.pages).toBe(2);
  expect(expected.text[0]).toContain('Original report line one');
  expect(expected.text[0]).toContain('Check this figure');
  expect(expected.annotationCounts).toEqual([0, 0]);

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(5);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('pdf-annotator fixture runs through the real controls: highlight, draw, note, rectangle, page-content output', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/pdf-annotator/');
  await pickPdf(page, examplePdf);
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  // The worked example, step for step.
  await placeAt(page, 0.15, 0.12);
  await expect(page.locator('[data-annotations]')).toContainText('Highlight');

  await page.getByLabel('Draw', { exact: true }).check();
  await drawStroke(page);
  await expect(page.locator('[data-annotations]')).toContainText('Drawing');

  await page.getByLabel('Note', { exact: true }).check();
  await page.getByLabel('Note text').fill('Check this figure');
  await placeAt(page, 0.6, 0.6);
  await expect(page.locator('[data-annotations]')).toContainText('Note');

  await page.getByLabel('Rectangle', { exact: true }).check();
  await placeAt(page, 0.55, 0.75);
  await expect(page.locator('[data-annotation]')).toHaveCount(4);

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const link = page.getByRole('link', { name: /Download PDF/ });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('report-annotated.pdf');
  const annotated = new Uint8Array(await readFile((await download.path())!));

  // Same shape as the probe fixture: 2 pages, original line kept, note as page text,
  // zero PDF annotation objects, vector fills/strokes instead of a page image.
  const result = await readPdf(annotated);
  expect(result.pages).toBe(2);
  expect(result.text[0]).toContain('Original report line one');
  expect(result.text[0]).toContain('Check this figure');
  expect(result.text[1]).toContain('Second page appendix');
  expect(result.annotationCounts).toEqual([0, 0]);
  expect(result.names).not.toContain('paintImageXObject');
  expect(result.paints).toContain(OPS.fill);
  expect(result.paints).toContain(OPS.stroke);
  expect((await PDFDocument.load(annotated)).getPageCount()).toBe(2);

  // Published stop messages fire through the real controls too.
  await page.goto('/pdf-tools/pdf-annotator/');
  await pickPdf(page, examplePdf);
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.locator('[data-error]')).toContainText('Add at least one highlight, drawing, note, or shape before saving.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  await page.getByLabel('Note', { exact: true }).check();
  const noteBox = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: noteBox.width * 0.6, y: noteBox.height * 0.6 } });
  await expect(page.locator('[data-annotation]')).toHaveCount(0);
  await expect(page.locator('[data-error]')).toContainText('Type the note text you want to add first.');
});

test('pdf-annotator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-annotator/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-annotator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pa-choices')).toHaveCount(0);
});
