import { expectCompactLanding, expectPublicGuide } from './public-guide';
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
const exampleHtml = fileURLToPath(new URL('./fixtures/examples/html-to-pdf/page.html', import.meta.url));
const examplePdf = fileURLToPath(new URL('./fixtures/examples/html-to-pdf/page.pdf', import.meta.url));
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

test('html-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/html-to-pdf/');
});

test('html-to-pdf test fixture runs through the real controls: searchable Letter PDF, then verbatim refusals', async ({ page }) => {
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
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('html-to-pdf converts multilingual Unicode text and currency symbols to searchable PDF text', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/app/html-to-pdf/');
  const tokens = ['₹1,250', '₺420', '₴900', '₽500', '฿300', 'Adıyaman', 'Bình Định', 'Привет', 'Москва'];
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Global Summary</title></head><body><p>${tokens.join(' · ')}</p></body></html>`;
  await choose(page, 'multilingual.html', html);
  await page.getByRole('button', { name: 'Convert HTML to PDF', exact: true }).click();
  const pages = await pdfPages(await downloadPdf(page, 'multilingual.pdf'));
  expect(pages.pages).toHaveLength(1);
  const compact = pages.pages[0].replace(/\s+/g, '');
  expect(compact).toContain('GlobalSummary');
  for (const token of tokens) {
    expect(compact).toContain(token.replace(/\s+/g, ''));
  }
  expect(compact).not.toMatch(/[\u0000-\u001f\ufffd]/);
});

test('app workspace for html-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/html-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ht-example')).toHaveCount(0);
});
