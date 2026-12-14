import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, PDFName } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Synthetic 2-page US Letter fixture, replayed through the real public controls.
// All wording is invented for this test. Page 1 private line sits inside
// Left 10%, Top 15%, Width 50%, Height 12% (percentages from the top-left).
async function fixturePdf() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Harbor Lane source title - invented');
  pdf.setAuthor('Invented Author');
  await pdf.attach(new Uint8Array([12, 34, 56]), 'invented-attachment.bin');
  const first = pdf.addPage([612, 792]);
  first.drawText('Harbor Lane invoice summary', { x: 72, y: 712, size: 20 });
  first.drawText('Quillan Rook ORCHID-4417', { x: 72, y: 650, size: 16 });
  first.drawText('Payment terms stay visible on this page', { x: 72, y: 560, size: 14 });
  const second = pdf.addPage([612, 792]);
  second.drawText('Harbor Lane appendix - public notes', { x: 72, y: 712, size: 20 });
  second.drawText('Second page has no mark in this run', { x: 72, y: 650, size: 16 });
  return pdf.save();
}

async function pickPdf(page: Page, bytes: Uint8Array, name = 'harbor-lane-invoice.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function inspectExport(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    const pages = [];
    for (let n = 1; n <= document.numPages; n += 1) {
      const page = await document.getPage(n);
      const text = await page.getTextContent();
      const ops = await page.getOperatorList();
      const byCode = new Map<number, string>(Object.entries(OPS).map(([name, code]) => [code as number, name]));
      pages.push({
        textItems: text.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])),
        annotations: await page.getAnnotations(),
        opNames: [...new Set(ops.fnArray.map((fn: number) => byCode.get(fn) ?? String(fn)))],
        imageArgs: ops.argsArray.flatMap((arg: unknown, i: number) =>
          ops.fnArray[i] === OPS.paintImageXObject ? [arg] : []),
      });
    }
    return {
      pageCount: document.numPages,
      metadata: (await document.getMetadata()).info,
      attachments: await document.getAttachments(),
      pages,
    };
  } finally {
    await task.destroy();
  }
}

async function embeddedImages(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const resources = page.node.Resources();
    if (!resources) return null;
    const xobjectValue = resources.get(PDFName.of('XObject'));
    if (!xobjectValue) return null;
    const xobjects = doc.context.lookup(xobjectValue);
    if (!xobjects || typeof xobjects !== 'object' || !('entries' in xobjects)) return null;
    const found: Record<string, unknown>[] = [];
    const describe = (value: unknown): unknown => {
      if (!value || typeof value !== 'object') return value;
      const candidate = value as { asNumber?: () => number; asArray?: () => { asArray: () => unknown[] } };
      if (typeof candidate.asNumber === 'function') return candidate.asNumber();
      if (typeof candidate.asArray === 'function') {
        try { return candidate.asArray().asArray().map(String); } catch { return String(value); }
      }
      return String(value);
    };
    for (const [, ref] of (xobjects as { entries: () => Iterable<[unknown, unknown]> }).entries()) {
      const stream = doc.context.lookup(ref as never) as unknown as {
        dict?: { get: (n: ReturnType<typeof PDFName.of>) => unknown };
      };
      const dict = stream.dict ?? (stream as unknown as { get: (n: ReturnType<typeof PDFName.of>) => unknown });
      const get = (name: string) => describe(dict.get(PDFName.of(name)));
      found.push({ Width: get('Width'), Height: get('Height'), Filter: get('Filter'), ColorSpace: get('ColorSpace'), BitsPerComponent: get('BitsPerComponent') });
    }
    return found;
  });
}

test('redact-pdf browser export evidence: marked text is not in the file, every page is an image', async ({ page }) => {
  test.setTimeout(120_000);
  const input = await fixturePdf();
  await page.goto('/pdf-tools/redact-pdf/');
  await pickPdf(page, input);
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();

  // Marking: type the box exactly as the landing schematic describes.
  await page.getByText('Enter coordinates instead', { exact: true }).click();
  await page.getByLabel('Left (%)', { exact: true }).fill('10');
  await page.getByLabel('Top (%)', { exact: true }).fill('15');
  await page.getByLabel('Width (%)', { exact: true }).fill('50');
  await page.getByLabel('Height (%)', { exact: true }).fill('12');
  await page.getByRole('button', { name: 'Add redaction area' }).click();
  await expect(page.getByText('1 area marked', { exact: true })).toBeVisible();
  await expect(page.locator('[data-overlay] .redact-mark')).toHaveCount(1);

  // Previewing page 2 (unmarked) before applying.
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('img', { name: 'Preview of page 2' })).toBeVisible();
  await expect(page.locator('[data-overlay] .redact-mark')).toHaveCount(0);
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();

  // Exporting.
  await page.getByRole('button', { name: 'Apply redactions' }).click();
  await expect(page.locator('[data-status]')).toContainText('2 pages, 1 area blacked out');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: /Download PDF/ }).click(),
  ]);
  const exported = await readFile((await download.path())!);
  const info = await inspectExport(exported);
  const images = await embeddedImages(exported);

  const browserVersion = page.context().browser()?.version() ?? 'unknown';
  console.log(JSON.stringify({
    browserVersion,
    fixture: 'harbor-lane-invoice.pdf, 612 x 792 pt, 2 pages, invented text',
    inputBytes: input.length,
    suggestedFilename: download.suggestedFilename(),
    outputBytes: exported.length,
    pageCount: info.pageCount,
    metadata: info.metadata,
    attachments: info.attachments,
    pages: info.pages.map((p) => ({
      textItems: p.textItems,
      annotationCount: p.annotations.length,
      opNames: p.opNames,
      imageArgs: p.imageArgs,
    })),
    embeddedImages: images,
  }));

  expect(download.suggestedFilename()).toBe('harbor-lane-invoice-redacted.pdf');
  expect(info.pageCount).toBe(2);
  // No selectable/searchable text anywhere, marked or unmarked.
  expect(info.pages[0].textItems).toEqual([]);
  expect(info.pages[1].textItems).toEqual([]);
  expect(info.pages[0].annotations).toHaveLength(0);
  expect(info.pages[1].annotations).toHaveLength(0);
  expect(info.metadata).not.toMatchObject({ Title: 'Harbor Lane source title - invented' });
  expect(info.attachments).toBeNull();
  expect(info.pages[0].opNames).toContain('paintImageXObject');
  expect(info.pages[1].opNames).toContain('paintImageXObject');

  // Pixel check: reopen the download in the real PDF viewer and sample the
  // rendered page image. Inside the box must be solid black; the heading
  // above and the unmarked line below must still show dark text pixels on
  // the white page (visible, but as picture pixels, not text).
  await page.goto('/app/pdf-viewer/');
  await pickPdf(page, exported, 'harbor-lane-invoice-redacted.pdf');
  const canvas = page.locator('[data-sheet] canvas');
  await expect(canvas).toBeVisible();
  const stats = await canvas.evaluate((node: HTMLCanvasElement) => {
    const ctx = node.getContext('2d')!;
    const region = (x0: number, y0: number, x1: number, y1: number) => {
      const x = Math.floor(node.width * x0); const y = Math.floor(node.height * y0);
      const w = Math.max(1, Math.floor(node.width * (x1 - x0))); const h = Math.max(1, Math.floor(node.height * (y1 - y0)));
      const data = ctx.getImageData(x, y, w, h).data;
      let black = 0; let dark = 0; let white = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        if (r === 0 && g === 0 && b === 0) black += 1;
        if (r < 80 && g < 80 && b < 80) dark += 1;
        if (r > 240 && g > 240 && b > 240) white += 1;
      }
      return { canvasWidth: node.width, canvasHeight: node.height, total: data.length / 4, black, dark, white };
    };
    return {
      insideBox: region(0.12, 0.17, 0.58, 0.25),
      headingAbove: region(0.10, 0.07, 0.60, 0.14),
      unmarkedBelow: region(0.10, 0.28, 0.65, 0.35),
    };
  });
  console.log(JSON.stringify({ pixelStatsPage1: stats }));
  expect((info.metadata as Record<string, unknown>).Title).toBeUndefined();
  expect(images[0]).toEqual([expect.objectContaining({ Width: 1224, Height: 1584, Filter: '/FlateDecode' })]);
  expect(images[1]).toEqual([expect.objectContaining({ Width: 1224, Height: 1584, Filter: '/DCTDecode' })]);
  expect(stats.insideBox.canvasWidth).toBeGreaterThan(0);
  expect(stats.insideBox.black).toBe(stats.insideBox.total);
  expect(stats.headingAbove.dark).toBeGreaterThan(100);
  expect(stats.unmarkedBelow.dark).toBeGreaterThan(100);
  expect(stats.unmarkedBelow.white).toBeGreaterThan(100);
});

test('redact-pdf landing before/after review distinguishes marking, previewing and exporting at 320px and desktop', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/redact-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  for (const [id, label] of [
    ['before-and-after', 'Before & after'],
    ['mark-preview-export', 'Mark, preview, export'],
    ['limits-and-checks', 'Limits & checks'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('navigation', { name: 'On this tool page' }).getByRole('link', { name: label })).toBeVisible();
  }

  const sample = page.locator('.rp-sample');
  await expect(sample).toBeVisible();
  await expect(sample).toContainText('Quillan Rook ORCHID-4417');
  await expect(sample).toContainText('Payment terms stay visible on this page');
  await expect(sample).toContainText('still in the file');
  await expect(page.locator('[aria-labelledby="before-and-after"]')).toContainText('Edit PDF');
  await expect(page.locator('[aria-labelledby="before-and-after"]')).toContainText('Crop PDF');

  // Definition example, comparison and limitations are preserved (FAQ parity
  // is structural: ToolLandingGuide renders marketing.faqs).
  await expect(page.locator('.tool-example')).toContainText('3 pages, 3 areas blacked out');
  await expect(page.locator('.tool-comparison table')).toContainText('Black box drawn over text');
  await expect(page.locator('.tool-limitations')).toContainText('1,224 × 1,584 px');
  await expect(page.locator('.faq-section')).toContainText('What is the difference between covering text and redacting it?');
  await expect(page.locator('.faq-section .faq-item')).toHaveCount(6);

  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/redact-pdf/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator('.rp-sample')).toBeVisible();
  }

  const app = await page.goto('/app/redact-pdf/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});
