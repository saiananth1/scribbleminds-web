# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ticket-12-scan-images-converter.spec.ts >> converter image panel offers orientation and margins with continue links
- Location: tests/ticket-12-scan-images-converter.spec.ts:84:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('One file per conversion.')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('One file per conversion.') with timeout 5000ms
  - waiting for getByText('One file per conversion.')

```

```yaml
- link "Skip to main content":
  - /url: "#main-content"
- banner:
  - button "Reset tool"
  - text: PDF Converter
  - link "Sign in":
    - /url: /app/sign-in/
- main:
  - region "PDF Converter":
    - heading "PDF Converter" [level=2]
    - group "Preview zoom":
      - button "Zoom out": −
      - text: 100%
      - button "Zoom in": +
      - button "Fit to width": Fit
    - img "1 file selected."
    - paragraph: import.png (109 B)
    - button "Upload again"
    - complementary:
      - heading "Convert to PDF:" [level=3]
      - list:
        - listitem:
          - button "PDF A4 portrait A4 portrait":
            - text: PDF
            - strong: A4 portrait
            - text: A4 portrait
        - listitem:
          - button "PDF US Letter US Letter portrait":
            - text: PDF
            - strong: US Letter
            - text: US Letter portrait
        - listitem:
          - button "PDF Fit to image Fit to image dimensions":
            - text: PDF
            - strong: Fit to image
            - text: Fit to image dimensions
      - list "Orientation":
        - listitem:
          - button "| Portrait" [pressed]:
            - text: "|"
            - strong: Portrait
        - listitem:
          - button "— Landscape":
            - text: —
            - strong: Landscape
      - text: Margins
      - combobox "Margins":
        - option "None" [selected]
        - option "Small"
        - option "Large"
      - button "Convert file"
      - status: 1 file selected.
      - alert
  - navigation "Workspace tools":
    - link "Scribbleminds home":
      - /url: /app/
    - list:
      - listitem:
        - link "Compress":
          - /url: /app/compress-pdf/
      - listitem:
        - link "Convert":
          - /url: /app/pdf-converter/
      - listitem:
        - link "Organize":
          - /url: /app/organize-pdf/
      - listitem:
        - link "Edit":
          - /url: /app/edit-pdf/
      - listitem:
        - link "Sign":
          - /url: /app/sign-pdf/
      - listitem:
        - link "More":
          - /url: /app/
    - list:
      - listitem:
        - link "Documents":
          - /url: /app/documents/
      - listitem:
        - link "Account":
          - /url: /app/sign-in/
```

# Test source

```ts
  1   | import { readFile } from 'node:fs/promises';
  2   | import { expect, test, type Locator, type Page } from '@playwright/test';
  3   | import { PDFDocument } from 'pdf-lib';
  4   | import jpeg from 'jpeg-js';
  5   | import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
  6   | 
  7   | async function pick(page: Page, button: string, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  8   |   const [picker] = await Promise.all([
  9   |     page.waitForEvent('filechooser'),
  10  |     page.getByRole('button', { name: button, exact: true }).click(),
  11  |   ]);
  12  |   await picker.setFiles(files);
  13  | }
  14  | 
  15  | async function download(page: Page, link: Locator) {
  16  |   const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  17  |   return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
  18  | }
  19  | 
  20  | async function readPages(bytes: Buffer) {
  21  |   const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  22  |   try {
  23  |     const pdf = await task.promise;
  24  |     return { numPages: pdf.numPages };
  25  |   } finally {
  26  |     await task.destroy();
  27  |   }
  28  | }
  29  | 
  30  | test('scan shows camera guidance and continue links after saving', async ({ page }) => {
  31  |   await page.goto('/pdf-tools/scan-to-pdf/');
  32  |   await page.evaluate(() => document.fonts.ready.then(() => undefined));
  33  |   // Camera hint wiring: arming + dismiss announces guidance in the alert region.
  34  |   await page.evaluate(() => {
  35  |     const root = document.querySelector<HTMLElement>('[data-pdf-workspace]');
  36  |     root?.setAttribute('data-camera-armed', 'true');
  37  |     root?.querySelector<HTMLInputElement>('[data-camera]')?.dispatchEvent(new Event('cancel'));
  38  |   });
  39  |   await expect(page.getByRole('alert')).toContainText('No photo was added');
  40  | 
  41  |   const photo = jpeg.encode({ width: 20, height: 14, data: Buffer.alloc(20 * 14 * 4, 128) });
  42  |   await pick(page, 'Choose images', [{ name: 'camera.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo.data) }]);
  43  |   await page.getByRole('button', { name: 'Save scanned PDF' }).click();
  44  |   const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  45  |   expect(result.name).toBe('scan.pdf');
  46  |   expect((await readPages(result.bytes)).numPages).toBe(1);
  47  |   const cont = page.locator('.pdf-result-continue');
  48  |   await expect(cont).toContainText('Make searchable (OCR)');
  49  |   await expect(cont.getByRole('link', { name: 'Make searchable (OCR)' })).toHaveAttribute('href', /pdf-ocr/);
  50  | });
  51  | 
  52  | test('images accepts webp and bmp stills with margins, totals and continue links', async ({ page }) => {
  53  |   await page.goto('/pdf-tools/images-to-pdf/');
  54  |   await page.evaluate(() => document.fonts.ready.then(() => undefined));
  55  |   const webp = await readFile(new URL('./fixtures/image-tools/rgba.webp', import.meta.url));
  56  |   const bmp = await readFile(new URL('./fixtures/image-tools/red-and-transparent.bmp', import.meta.url));
  57  |   await pick(page, 'Choose images', [
  58  |     { name: 'still.webp', mimeType: 'image/webp', buffer: webp },
  59  |     { name: 'flat.bmp', mimeType: 'image/bmp', buffer: bmp },
  60  |   ]);
  61  |   await expect(page.locator('[data-status]')).toContainText('of 50 MB');
  62  |   await page.getByLabel('Margins').selectOption('small');
  63  |   await page.getByLabel('Orientation').selectOption('landscape');
  64  |   await page.getByRole('button', { name: 'Create PDF' }).click();
  65  |   const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  66  |   expect(result.name).toBe('images.pdf');
  67  |   expect((await readPages(result.bytes)).numPages).toBe(2);
  68  |   const cont = page.locator('.pdf-result-continue');
  69  |   await expect(cont).toContainText('Merge PDFs');
  70  |   await expect(cont.getByRole('link', { name: 'Merge PDFs' })).toHaveAttribute('href', /merge-pdf/);
  71  | });
  72  | 
  73  | test('app route images-to-pdf builds and links continue to app tools', async ({ page }) => {
  74  |   await page.goto('/app/images-to-pdf/');
  75  |   const webp = await readFile(new URL('./fixtures/image-tools/rgba.webp', import.meta.url));
  76  |   await pick(page, 'Choose images', [{ name: 'still.webp', mimeType: 'image/webp', buffer: webp }]);
  77  |   await page.getByRole('button', { name: 'Create PDF' }).click();
  78  |   const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  79  |   expect(result.name).toBe('images.pdf');
  80  |   expect((await readPages(result.bytes)).numPages).toBe(1);
  81  |   await expect(page.locator('.pdf-result-continue').getByRole('link', { name: 'Merge PDFs' })).toHaveAttribute('href', /\/app\/merge-pdf\//);
  82  | });
  83  | 
  84  | test('converter image panel offers orientation and margins with continue links', async ({ page }) => {
  85  |   await page.goto('/pdf-tools/pdf-converter/');
  86  |   const png = await readFile(new URL('./fixtures/red-and-transparent.png', import.meta.url));
  87  |   await pick(page, 'Choose file', [{ name: 'import.png', mimeType: 'image/png', buffer: png }]);
> 88  |   await expect(page.getByText('One file per conversion.')).toBeVisible();
      |                                                            ^ Error: expect(locator).toBeVisible() failed
  89  |   await expect(page.getByText('Convert to PDF:')).toBeVisible();
  90  |   await page.getByRole('button', { name: 'Landscape' }).click();
  91  |   await page.locator('[data-converter-margin]').selectOption('small');
  92  |   await page.getByRole('button', { name: 'Convert file' }).click();
  93  |   const result = await download(page, page.getByRole('link', { name: /Download converted file/ }));
  94  |   expect(result.name).toBe('import.pdf');
  95  |   expect(result.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  96  |   await expect(page.locator('[data-result-continue]')).toContainText('Compress PDF');
  97  | });
  98  | 
  99  | test('converter shows the PDF output without extra instructions or OCR promises', async ({ page }) => {
  100 |   await page.goto('/pdf-tools/pdf-converter/');
  101 |   const txt = Buffer.from('hello converter');
  102 |   await pick(page, 'Choose file', [{ name: 'note.txt', mimeType: 'text/plain', buffer: txt }]);
  103 |   await expect(page.locator('[data-converter-heading]')).toContainText('Convert to PDF');
  104 |   await expect(page.locator('.converter-panel-note')).toHaveCount(0);
  105 |   await expect(page.getByText('searchable PDF')).toHaveCount(0);
  106 | });
  107 | 
  108 | test('converter accepts a bmp image to pdf', async ({ page }) => {
  109 |   await page.goto('/pdf-tools/pdf-converter/');
  110 |   const bmp = await readFile(new URL('./fixtures/image-tools/red-and-transparent.bmp', import.meta.url));
  111 |   await pick(page, 'Choose file', [{ name: 'flat.bmp', mimeType: 'image/bmp', buffer: bmp }]);
  112 |   await page.getByRole('button', { name: 'Convert file' }).click();
  113 |   const result = await download(page, page.getByRole('link', { name: /Download converted file/ }));
  114 |   expect(result.name).toBe('flat.pdf');
  115 |   expect(result.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  116 | });
  117 | 
```