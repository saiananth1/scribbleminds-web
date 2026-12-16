# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: edit-pdf.spec.ts >> a guest adds a text box and downloads an edited PDF with verifiable text
- Location: tests/edit-pdf.spec.ts:80:1

# Error details

```
Error: page.waitForEvent: Test ended.
=========================== logs ===========================
waiting for event "filechooser"
============================================================
```

```
Error: locator.click: Test ended.
Call log:
  - waiting for getByRole('button', { name: 'Choose PDF', exact: true })
    - locator resolved to <button type="button" data-choose="" class="button hero-choose" data-astro-cid-imomxhcr="">…</button>
  - attempting click action
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - performing click action

```

# Test source

```ts
  1   | import { readFile } from 'node:fs/promises';
  2   | import { expect, test, type Page } from '@playwright/test';
  3   | import { PDFDocument } from 'pdf-lib';
  4   | import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
  5   | import jpeg from 'jpeg-js';
  6   | 
  7   | async function twoPagePdf() {
  8   |   const pdf = await PDFDocument.create();
  9   |   pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  10  |   pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  11  |   return pdf.save();
  12  | }
  13  | 
  14  | function sampleJpeg() {
  15  |   const width = 48;
  16  |   const height = 32;
  17  |   const frame = Buffer.alloc(width * height * 4, 0xd5);
  18  |   return jpeg.encode({ data: frame, width, height }, 80).data;
  19  | }
  20  | 
  21  | async function pickPdf(page: Page, bytes: Uint8Array, name = 'report.pdf') {
  22  |   const picker = page.waitForEvent('filechooser');
> 23  |   await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
      |                                                                       ^ Error: locator.click: Test ended.
  24  |   await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
  25  | }
  26  | 
  27  | async function downloadPdf(page: Page) {
  28  |   const download = page.waitForEvent('download');
  29  |   await page.getByRole('link', { name: /Download PDF/ }).click();
  30  |   return readFile((await (await download).path())!);
  31  | }
  32  | 
  33  | async function readText(bytes: Uint8Array) {
  34  |   const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  35  |   try {
  36  |     const document = await task.promise;
  37  |     return {
  38  |       pages: document.numPages,
  39  |       text: await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
  40  |         const content = await (await document.getPage(index + 1)).getTextContent();
  41  |         return content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
  42  |       })),
  43  |     };
  44  |   } finally {
  45  |     await task.destroy();
  46  |   }
  47  | }
  48  | 
  49  | async function inspectOperators(bytes: Uint8Array, pageNumber: number) {
  50  |   const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  51  |   try {
  52  |     const document = await task.promise;
  53  |     const ops = await (await document.getPage(pageNumber)).getOperatorList();
  54  |     const byCode = new Map<number, string>(Object.entries(OPS).map(([name, code]) => [code as number, name]));
  55  |     return {
  56  |       names: ops.fnArray.map((fn: number) => byCode.get(fn) ?? String(fn)),
  57  |       paints: ops.fnArray.flatMap((fn: number, index: number) =>
  58  |         byCode.get(fn) === 'constructPath' && Array.isArray(ops.argsArray[index]) ? [ops.argsArray[index][0] as number] : []),
  59  |     };
  60  |   } finally {
  61  |     await task.destroy();
  62  |   }
  63  | }
  64  | 
  65  | async function paintTypes(bytes: Uint8Array, pageNumber: number) {
  66  |   return (await inspectOperators(bytes, pageNumber)).paints;
  67  | }
  68  | 
  69  | async function placeAt(page: Page, fx = 0.2, fy = 0.2) {
  70  |   const before = await page.locator('[data-edit-object]').count();
  71  |   const box = (await page.locator('[data-overlay]').boundingBox())!;
  72  |   await page.locator('[data-overlay]').click({ position: { x: box.width * fx, y: box.height * fy } });
  73  |   await expect(page.locator('[data-edit-object]')).toHaveCount(before + 1);
  74  | }
  75  | 
  76  | function placeCurrent(page: Page, x = 120, y = 140) {
  77  |   return placeAt(page, x / 600, y / 700);
  78  | }
  79  | 
  80  | test('a guest adds a text box and downloads an edited PDF with verifiable text', async ({ page }) => {
  81  |   await page.goto('/pdf-tools/edit-pdf/');
  82  |   const origin = new URL(page.url()).origin;
  83  |   const privateRequests: string[] = [];
  84  |   page.on('request', (request) => {
  85  |     if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
  86  |       privateRequests.push(`${request.method()} ${request.url()}`);
  87  |     }
  88  |   });
  89  |   await pickPdf(page, await twoPagePdf());
  90  |   await expect(page.locator('[data-workspace]')).toBeVisible();
  91  |   await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  92  |   await expect(page.getByText('Page 1 ready.')).toBeVisible();
  93  | 
  94  |   await page.getByLabel('Text to add').fill('Approved by Dana');
  95  |   await placeCurrent(page);
  96  |   await expect(page.locator('[data-edit-position]')).toContainText('page 1 of 2');
  97  |   await expect(page.locator('[data-objects]')).toContainText('Text box');
  98  | 
  99  |   // The overlay chip is the pre-download preview.
  100 |   await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  101 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  102 |   const edited = await downloadPdf(page);
  103 |   const { pages, text } = await readText(edited);
  104 |   expect(pages).toBe(2);
  105 |   expect(text[0]).toContain('Approved by Dana');
  106 |   expect(text[0]).toContain('Original report line one');
  107 |   expect(text[1]).toContain('Second page appendix');
  108 |   expect(privateRequests).toEqual([]);
  109 | });
  110 | 
  111 | test('cover plus retype discloses its limits and the export keeps both layers honest', async ({ page }) => {
  112 |   test.setTimeout(120_000);
  113 |   await page.goto('/pdf-tools/edit-pdf/');
  114 |   await pickPdf(page, await twoPagePdf());
  115 |   await expect(page.locator('[data-workspace]')).toBeVisible();
  116 |   await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  117 |   await expect(page.getByText('Page 1 ready.')).toBeVisible();
  118 | 
  119 |   // Honest disclosure: covers hide visually but do not delete text.
  120 |   await expect(page.locator('[data-workspace]').getByText('Cover boxes leave text searchable. Use Redact PDF to remove it.')).toBeVisible();
  121 | 
  122 |   await page.getByLabel('Cover box', { exact: true }).check();
  123 |   await placeAt(page, 0.2, 0.15);
```