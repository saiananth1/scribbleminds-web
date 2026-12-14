import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: probe-generated (.scratch/txt-to-pdf-probe/probe.mjs, pdf-lib
// mirroring src/tools/documents/text-pdf.ts). meeting-notes.txt is 1,790 bytes:
// Café title, one 200-character line, a blank line, a tab-indented line, then
// Note 1..Note 50. meeting-notes.pdf is the probe download: 2,453 bytes, 2 pages
// of 612 x 792 pt, page 1 ending at Note 43 and page 2 carrying Note 44..50.
const exampleTxt = fileURLToPath(new URL('../public/examples/txt-to-pdf/meeting-notes.txt', import.meta.url));
const examplePdf = fileURLToPath(new URL('../public/examples/txt-to-pdf/meeting-notes.pdf', import.meta.url));
const INPUT_BYTES = 1790;
const OUTPUT_BYTES = 2453;
const WRAP_RUN_1 = 'The committee agreed to repair the north harbour steps before the winter tides arrive, and to put a short';
const WRAP_RUN_2 = 'notice on the lower path so visitors who use it every day know where the work will take place.';

interface PdfItem { str: string; x: number; y: number }

async function pdfjsRead(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      const items = content.items.flatMap((item) => {
        if (!('str' in item)) return [];
        const textItem = item as unknown as { str: string; transform: number[] };
        return [{ str: textItem.str, x: textItem.transform[4], y: textItem.transform[5] }];
      }) as PdfItem[];
      const viewport = page.getViewport({ scale: 1 });
      return { width: viewport.width, height: viewport.height, items, text: items.map((item) => item.str).join(' ') };
    }));
    return { numPages: doc.numPages, pages };
  } finally {
    await task.destroy();
  }
}

async function chooseTxt(page: Page, name: string, buffer: Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'text/plain', buffer });
}

async function convertAndDownload(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  const link = page.getByRole('link', { name: `Download PDF ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('txt-to-pdf landing shows the worked example, wrapping rules, requirements and verbatim failures at 320px, with aligned FAQs', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/txt-to-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/txt-to-pdf\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Convert TXT to PDF');

  for (const id of ['worked-example', 'wrap-and-page', 'txt-steps', 'file-requirements', 'fixed-layout', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: same input/output names, byte counts and page-boundary notes as the probe.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('Café meeting notes - harbour steps');
  await expect(example).toContainText(WRAP_RUN_1);
  await expect(example).toContainText(WRAP_RUN_2);
  await expect(example).toContainText('504 pt');
  await expect(example).toContainText('48.232 pt');
  await expect(example).toContainText('Note 43: check the tide board');
  await expect(example).toContainText('Note 44');
  await expect(example).toContainText('meeting-notes.txt');
  await expect(example).toContainText('1,790 bytes');
  await expect(example).toContainText('meeting-notes.pdf');
  await expect(example).toContainText('2,453 bytes');
  await expect(page.locator('a[href="/examples/txt-to-pdf/meeting-notes.txt"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/txt-to-pdf/meeting-notes.pdf"]')).toBeVisible();

  // Published input really is the probe input: accented title, long line, blank line, tab line, 50 notes.
  const publishedTxt = await readFile(exampleTxt);
  expect(publishedTxt.length).toBe(INPUT_BYTES);
  const txt = publishedTxt.toString('utf-8');
  expect(txt.startsWith('Café meeting notes - harbour steps\n')).toBe(true);
  expect(txt).toContain('\n\tAction: Maya to photograph the steps at low tide on Friday.\n');
  expect(txt).toContain('Note 50: check the tide board\n');
  expect(txt.endsWith('\n')).toBe(true);
  expect(txt.slice(0, txt.indexOf('\n\n')).split('\n')[1]).toHaveLength(200);

  // Published output really is the probe download: 2 Letter pages, wrapped runs,
  // tab indent at x=48.232, blank-line gap of 30pt, page 1 ends at Note 43.
  const publishedPdf = await readFile(examplePdf);
  expect(publishedPdf.length).toBe(OUTPUT_BYTES);
  const publishedDoc = await PDFDocument.load(publishedPdf);
  expect(publishedDoc.getPageCount()).toBe(2);
  expect(publishedDoc.getPage(0).getSize()).toMatchObject({ width: 612, height: 792 });
  expect(publishedDoc.getPage(1).getSize()).toMatchObject({ width: 612, height: 792 });
  const publishedRead = await pdfjsRead(publishedPdf);
  expect(publishedRead.numPages).toBe(2);
  expect(publishedRead.pages.map((p) => [p.width, p.height])).toEqual([[612, 792], [612, 792]]);
  expect(publishedRead.pages[0].items).toHaveLength(47);
  expect(publishedRead.pages[0].items[0].str).toBe('Café meeting notes - harbour steps');
  expect(publishedRead.pages[0].items[1].str).toBe(WRAP_RUN_1);
  expect(publishedRead.pages[0].items[2].str).toBe(WRAP_RUN_2);
  const actionItem = publishedRead.pages[0].items[3];
  expect(actionItem.str).toBe('Action: Maya to photograph the steps at low tide on Friday.');
  expect(actionItem.x).toBeCloseTo(48.232, 2);
  expect(Math.abs(publishedRead.pages[0].items[2].y - actionItem.y)).toBeCloseTo(30, 0);
  expect(publishedRead.pages[0].items.at(-1)?.str).toBe('Note 43: check the tide board');
  expect(publishedRead.pages[1].items.map((item) => item.str)).toEqual(
    Array.from({ length: 7 }, (_, i) => `Note ${44 + i}: check the tide board`),
  );

  // Wrapping rules quote the fixed geometry and probed hard-break behaviour.
  const wrapping = page.locator('section[aria-labelledby="wrap-and-page"]');
  await expect(wrapping).toContainText('538 pt');
  await expect(wrapping).toContainText('11 pt');
  await expect(wrapping).toContainText('four spaces');
  await expect(wrapping).toContainText('97 and 53');
  await expect(wrapping).toContainText('empty page');

  // Steps quote the real controls; requirements carry the verified caps.
  const steps = page.locator('.tp-steps');
  await expect(steps).toContainText('Choose TXT');
  await expect(steps).toContainText('Convert TXT to PDF');
  await expect(steps).toContainText('Download PDF');
  await expect(steps).toContainText('meeting-notes.pdf');
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('256 KiB');
  await expect(requirements).toContainText('262,144 bytes');
  await expect(requirements).toContainText('50 pages');
  await expect(requirements).toContainText('48 wrapped lines');
  await expect(requirements).toContainText('2,400 wrapped lines');
  await expect(requirements).toContainText('my.notes.pdf');

  // Fixed-layout recovery routes exist as links.
  const fixed = page.locator('section[aria-labelledby="fixed-layout"]');
  await expect(fixed).toContainText('CSV to PDF');
  await expect(page.locator('section[aria-labelledby="fixed-layout"] a[href="/pdf-tools/csv-to-pdf/"]')).toBeVisible();
  await expect(fixed).toContainText('HTML to PDF');
  await expect(page.locator('section[aria-labelledby="fixed-layout"] a[href="/pdf-tools/html-to-pdf/"]')).toBeVisible();
  await expect(fixed.locator('a[href="/pdf-tools/merge-pdf/"]')).toBeVisible();

  // Failures quote the processor messages (browser-definition.ts) verbatim, plus the pick-time size stop.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a nonempty, valid UTF-8 document.');
  await expect(failures).toContainText('The document contains characters outside the supported Western European font.');
  await expect(failures).toContainText('This document would exceed 50 PDF pages. Split it into smaller files.');
  await expect(failures).toContainText('exceeds 256 KB. Choose a smaller file.');

  // Visible FAQs and structured data align 1:1.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (visibleQuestions.length) {
    const jsonLd = JSON.parse(jsonLdText!);
    const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(visibleAnswers).toEqual([]);
  }

  expect(uploads).toEqual([]);
});

test('txt-to-pdf worked example replays through the real controls, with refusal for unsupported characters, whitespace-only and over-50-page files', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example: two Letter pages, wrapped runs, tab indent, Note 43 | Note 44 boundary.
  await page.goto('/pdf-tools/txt-to-pdf/');
  await chooseTxt(page, 'meeting-notes.txt', await readFile(exampleTxt));
  const downloaded = await convertAndDownload(page, 'meeting-notes.pdf');
  expect(downloaded.length).toBeGreaterThan(0);
  const downloadedDoc = await PDFDocument.load(downloaded);
  expect(downloadedDoc.getPageCount()).toBe(2);
  expect(downloadedDoc.getPage(0).getSize()).toMatchObject({ width: 612, height: 792 });
  const read = await pdfjsRead(downloaded);
  expect(read.numPages).toBe(2);
  expect(read.pages.map((p) => [p.width, p.height])).toEqual([[612, 792], [612, 792]]);
  expect(read.pages[0].items).toHaveLength(47);
  expect(read.pages[0].text).toContain('Café meeting notes - harbour steps');
  expect(read.pages[0].items[1].str).toBe(WRAP_RUN_1);
  expect(read.pages[0].items[2].str).toBe(WRAP_RUN_2);
  expect(read.pages[0].items[3].str).toBe('Action: Maya to photograph the steps at low tide on Friday.');
  expect(read.pages[0].items[3].x).toBeCloseTo(48.232, 2);
  expect(read.pages[0].items.at(-1)?.str).toBe('Note 43: check the tide board');
  expect(read.pages[1].items.map((item) => item.str)).toEqual(
    Array.from({ length: 7 }, (_, i) => `Note ${44 + i}: check the tide board`),
  );
  expect(read.pages[1].text).not.toContain('Note 43');

  // Unsupported character: whole file refused with the published message, no download.
  await page.goto('/pdf-tools/txt-to-pdf/');
  await chooseTxt(page, 'bad.txt', Buffer.from('Emoji 😀 test\n', 'utf-8'));
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await expect(page.getByText('The document contains characters outside the supported Western European font.', { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Whitespace-only: refused as invalid, no download.
  await page.goto('/pdf-tools/txt-to-pdf/');
  await chooseTxt(page, 'blank.txt', Buffer.from('  \n\t\n ', 'utf-8'));
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await expect(page.getByText('Choose a nonempty, valid UTF-8 document.', { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // 2,401 short lines: over the 50-page cap (48 wrapped lines per page), no download.
  await page.goto('/pdf-tools/txt-to-pdf/');
  const tooLong = Array.from({ length: 2401 }, (_, i) => `Line ${i + 1}`).join('\n');
  await chooseTxt(page, 'too-long.txt', Buffer.from(tooLong, 'utf-8'));
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await expect(page.getByText('This document would exceed 50 PDF pages. Split it into smaller files.', { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('txt-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/txt-to-pdf/');
    await expect(page.locator('.tp-table')).toBeVisible();
    await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('Café meeting notes - harbour steps');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for txt-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/txt-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tp-table')).toHaveCount(0);
});
