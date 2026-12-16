# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: number-watermark-previews.spec.ts >> watermark opacity updates each preview, survives zoom and is saved on every page
- Location: tests/number-watermark-previews.spec.ts:147:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.waitForEvent: Test timeout of 60000ms exceeded.
=========================== logs ===========================
waiting for event "filechooser"
============================================================
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - link "Skip to main content" [ref=e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=e3]:
    - generic [ref=e4]:
      - generic [ref=e5]: Watermark PDF
      - link "Sign in" [ref=e8] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e9]:
    - generic [ref=e10]:
      - heading "Watermark PDF" [level=1] [ref=e11]
      - region "Watermark PDF"
    - navigation "Workspace tools" [ref=e12]:
      - generic [ref=e13]:
        - link "Scribbleminds home" [ref=e14] [cursor=pointer]:
          - /url: /app/
        - list [ref=e18]:
          - listitem [ref=e19]:
            - link "Compress" [ref=e20] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e24]:
            - link "Convert" [ref=e25] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e29]:
            - link "Organize" [ref=e30] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e37]:
            - link "Edit" [ref=e38] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e43]:
            - link "Sign" [ref=e44] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e48]:
            - link "More" [ref=e49] [cursor=pointer]:
              - /url: /app/
      - list [ref=e54]:
        - listitem [ref=e55]:
          - link "Documents" [ref=e56] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e61]:
          - link "Account" [ref=e62] [cursor=pointer]:
            - /url: /app/sign-in/
```

# Test source

```ts
  1   | import { readFile } from 'node:fs/promises';
  2   | import { expect, test, type Locator, type Page } from '@playwright/test';
  3   | import { PDFDocument } from 'pdf-lib';
  4   | import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
  5   | 
  6   | async function sourcePdf(name: string, labels: string[]) {
  7   |   const pdf = await PDFDocument.create();
  8   |   for (const label of labels) {
  9   |     pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, size: 18 });
  10  |   }
  11  |   return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
  12  | }
  13  | 
  14  | async function pick(page: Page, button: string, files: Awaited<ReturnType<typeof sourcePdf>>[]) {
  15  |   const [picker] = await Promise.all([
> 16  |     page.waitForEvent('filechooser'),
      |          ^ Error: page.waitForEvent: Test timeout of 60000ms exceeded.
  17  |     page.getByRole('button', { name: button, exact: true }).click(),
  18  |   ]);
  19  |   await picker.setFiles(files);
  20  | }
  21  | 
  22  | async function download(page: Page, link: Locator) {
  23  |   const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  24  |   return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
  25  | }
  26  | 
  27  | /** Extract stamped text items with their canvas transforms to verify placement geometry. */
  28  | async function readPlaced(bytes: Buffer) {
  29  |   const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  30  |   try {
  31  |     const pdf = await task.promise;
  32  |     return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
  33  |       const page = await pdf.getPage(index + 1);
  34  |       const content = await page.getTextContent();
  35  |       return content.items.flatMap((item) => {
  36  |         if (!('str' in item) || !item.str) return [];
  37  |         return [{ text: item.str, x: item.transform[4], y: item.transform[5] }];
  38  |       });
  39  |     }));
  40  |   } finally {
  41  |     await task.destroy();
  42  |   }
  43  | }
  44  | 
  45  | test('number placement grid, margin offset and live preview track settings', async ({ page }) => {
  46  |   await page.goto('/pdf-tools/number-pdf-pages/');
  47  |   await pick(page, 'Choose PDF', [await sourcePdf('exhibit.pdf', ['First page', 'Second page'])]);
  48  | 
  49  |   // Six-position radio grid, bottom-centre default.
  50  |   const positions = page.getByRole('radio', { name: /top left|top centre|top center|top right|bottom left|bottom centre|bottom center|bottom right/i });
  51  |   await expect(positions).toHaveCount(6);
  52  |   await expect(page.getByRole('radio', { name: /bottom c/i }).first()).toBeChecked();
  53  | 
  54  |   // Margin presets with Standard default.
  55  |   await expect(page.getByLabel('Margin', { exact: true })).toHaveValue(/standard/i);
  56  | 
  57  |   // First-page preview shows the pending numeral before running.
  58  |   const preview = page.locator('[data-number-preview]');
  59  |   await expect(preview.first()).toContainText('1');
  60  | 
  61  |   // Changing position moves the overlay within the first preview frame.
  62  |   const before = await preview.first().boundingBox();
  63  |   await page.getByRole('radio', { name: /top left/i }).first().check();
  64  |   await expect(preview.first()).toContainText('1');
  65  | 
  66  |   // Start number flows into the preview overlay.
  67  |   await page.getByRole('spinbutton', { name: 'First page number' }).fill('5');
  68  |   await expect(preview.first()).toContainText('5');
  69  | 
  70  |   // Run stamps the chosen corner; geometry differs from the default bottom placement.
  71  |   await page.getByRole('button', { name: 'Add page numbers' }).click();
  72  |   const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  73  |   expect(result.name).toBe('exhibit-numbered.pdf');
  74  |   expect(before).not.toBeNull();
  75  |   const placed = await readPlaced(result.bytes);
  76  |   const stamped = placed.map((items) => items.find((item) => item.text === '5' || item.text === '6'));
  77  |   expect(stamped.every(Boolean)).toBe(true);
  78  | });
  79  | 
  80  | test('number margin presets visibly change the stamped offset', async ({ page }) => {
  81  |   await page.goto('/pdf-tools/number-pdf-pages/');
  82  |   const yFor = async (margin: string) => {
  83  |     await pick(page, 'Choose PDF', [await sourcePdf('margins.pdf', ['Only page'])]);
  84  |     await page.getByLabel('Margin', { exact: true }).selectOption(margin);
  85  |     await page.getByRole('button', { name: 'Add page numbers' }).click();
  86  |     const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  87  |     const placed = await readPlaced(result.bytes);
  88  |     const stamp = placed[0].find((item) => item.text === '1');
  89  |     expect(stamp).toBeTruthy();
  90  |     await page.getByRole('button', { name: 'Start over' }).click();
  91  |     return stamp!.y;
  92  |   };
  93  |   const closeY = await yFor('close');
  94  |   const generousY = await yFor('generous');
  95  |   expect(Math.abs(generousY - closeY)).toBeGreaterThan(1);
  96  | });
  97  | 
  98  | test('watermark shows counter, scope, appearance and a live preview with inline validation', async ({ page }) => {
  99  |   await page.goto('/pdf-tools/watermark-pdf/');
  100 |   await pick(page, 'Choose PDF', [await sourcePdf('input.pdf', ['One', 'Two', 'Three'])]);
  101 | 
  102 |   // One-file scope line.
  103 |   await expect(page.getByText(/one PDF at a time/i)).toBeVisible();
  104 |   // Stated appearance.
  105 |   await expect(page.getByText(/centred diagonal|centered diagonal/i)).toBeVisible();
  106 |   // All-pages scope line tracks the loaded page count.
  107 |   await expect(page.getByText(/applied to all 3 pages/i)).toBeVisible();
  108 | 
  109 |   // Character counter updates per keystroke.
  110 |   const field = page.getByLabel('Watermark text');
  111 |   await expect(page.getByText('0 / 80')).toBeVisible();
  112 |   await field.fill('DRAFT');
  113 |   await expect(page.getByText('5 / 80')).toBeVisible();
  114 | 
  115 |   // Run is disabled for empty/whitespace text.
  116 |   await field.fill('   ');
```