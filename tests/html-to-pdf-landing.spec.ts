import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: the same one-line page.html the document-conversions suite
// already converts (title "Meeting Notes", an <h1>, a Café paragraph, a <style>
// rule and a <script>). page.pdf beside it is what the tool's text stage
// produced from that file's extracted text: 1 US Letter page, 942 bytes,
// with the three text lines selectable (asserted below, not byte-for-byte,
// since PDF timestamps differ between runs).
const exampleHtml = fileURLToPath(new URL('../public/examples/html-to-pdf/page.html', import.meta.url));
const examplePdf = fileURLToPath(new URL('../public/examples/html-to-pdf/page.pdf', import.meta.url));
const exampleHtmlText =
  '<!doctype html><html><head><title>Meeting Notes</title><style>p{color:red}</style></head><body><h1>Hello</h1><p>Café summary line.</p><script>window.x=1</script></body></html>';

async function choose(page: Page, name: string, content: string | Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose HTML', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) });
}

async function pdfPages(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    const sizes: Array<[number, number]> = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const page = await pdf.getPage(index);
      const viewport = page.getViewport({ scale: 1 });
      sizes.push([viewport.width, viewport.height]);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    return { pages, sizes };
  } finally {
    await task.destroy();
  }
}

async function downloadPdf(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download PDF ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('html-to-pdf landing shows the worked example, steps, requirements and refusal messages, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/html-to-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/html-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Convert HTML to PDF', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['what-survives', 'convert-steps', 'file-requirements', 'layout-limits', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: exact source on the left, the PDF page it produces on the right.
  const example = page.locator('.ht-example');
  await expect(example.locator('.ht-source')).toContainText(exampleHtmlText);
  await expect(example.locator('.ht-page')).toContainText('Meeting Notes');
  await expect(example.locator('.ht-page')).toContainText('Hello');
  await expect(example.locator('.ht-page')).toContainText('Café summary line.');
  await expect(example).toContainText('page.pdf');
  await expect(example).toContainText('612 × 792 pt');
  await expect(page.locator('a[href="/examples/html-to-pdf/page.html"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/html-to-pdf/page.pdf"]')).toBeVisible();

  // The published source is the exact file; the published PDF really carries its text.
  const publishedHtml = await readFile(exampleHtml, 'utf8');
  expect(publishedHtml).toBe(exampleHtmlText);
  expect(Buffer.byteLength(publishedHtml)).toBe(176);
  const publishedPdf = await readFile(examplePdf);
  expect(publishedPdf.length).toBe(942);
  const published = await pdfPages(publishedPdf);
  expect(published.pages).toHaveLength(1);
  expect(published.sizes).toEqual([[612, 792]]);
  expect(published.pages[0]).toContain('Meeting Notes');
  expect(published.pages[0]).toContain('Hello');
  expect(published.pages[0]).toContain('Café summary line');
  expect(published.pages[0]).not.toContain('window.x');
  expect(published.pages[0]).not.toContain('color:red');

  // Steps quote the real controls; requirements carry the verified caps; layout and failures name the limits.
  const steps = page.locator('.ht-steps');
  await expect(steps).toContainText('Choose HTML');
  await expect(steps).toContainText('256 KiB');
  await expect(steps).toContainText('Convert HTML to PDF');
  const requirements = page.locator('.ht-rows').first();
  await expect(requirements).toContainText('262,144 bytes');
  await expect(requirements).toContainText('612 × 792 pt');
  await expect(requirements).toContainText('48 short lines');
  await expect(requirements).toContainText('50 pages');
  await expect(page.locator('section[aria-labelledby="layout-limits"]')).toContainText('break-inside: avoid');
  await expect(page.locator('section[aria-labelledby="layout-limits"]')).toContainText('TXT to PDF');
  await expect(page.locator('section[aria-labelledby="layout-limits"] a[href="/pdf-tools/txt-to-pdf/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('Choose a nonempty, valid UTF-8 document.');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('outside the supported Western European font');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('exceed 50 PDF pages');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('html-to-pdf worked example replays through the real controls: searchable Letter PDF, then verbatim refusals', async ({ page }) => {
  test.setTimeout(90_000);

  // Replay mirrors the existing document-conversions coverage: same file,
  // same controls, same download name and text assertions.
  await page.goto('/pdf-tools/html-to-pdf/');
  await choose(page, 'page.html', await readFile(exampleHtml));
  await page.getByRole('button', { name: 'Convert HTML to PDF', exact: true }).click();
  const pages = await pdfPages(await downloadPdf(page, 'page.pdf'));
  expect(pages.pages).toHaveLength(1);
  expect(pages.sizes).toEqual([[612, 792]]);
  expect(pages.pages.join(' ')).toContain('Meeting Notes');
  expect(pages.pages.join(' ')).toContain('Café summary line');
  // The body heading crosses over as the same plain text; style/script do not.
  expect(pages.pages.join(' ')).toContain('Hello');
  expect(pages.pages.join(' ')).not.toContain('window.x');
  expect(pages.pages.join(' ')).not.toContain('color:red');

  // Invalid UTF-8 is refused with the published message, and no download is offered.
  await page.goto('/pdf-tools/html-to-pdf/');
  await choose(page, 'broken.html', Buffer.from([0xff, 0xfe, 0x3c, 0x70, 0x3e]));
  await page.getByRole('button', { name: 'Convert HTML to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Choose a nonempty, valid UTF-8 document.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  // A character outside the Helvetica set stops the whole conversion.
  await page.goto('/pdf-tools/html-to-pdf/');
  await choose(page, 'emoji.html', '<!doctype html><html><body><p>Hi 😀</p></body></html>');
  await page.getByRole('button', { name: 'Convert HTML to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The document contains characters outside the supported Western European font.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  // Text running past 50 pages is refused rather than truncated.
  await page.goto('/pdf-tools/html-to-pdf/');
  const longHtml = `<!doctype html><html><body>${Array.from({ length: 3000 }, (_, i) => `<p>Line ${i + 1}</p>`).join('')}</body></html>`;
  await choose(page, 'long.html', longHtml);
  await page.getByRole('button', { name: 'Convert HTML to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('This document would exceed 50 PDF pages. Split it into smaller files.', { timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();
});

test('html-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/html-to-pdf/');
    await expect(page.locator('.ht-example')).toBeVisible();
    await expect(page.locator('.ht-page')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for html-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/html-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ht-example')).toHaveCount(0);
});
