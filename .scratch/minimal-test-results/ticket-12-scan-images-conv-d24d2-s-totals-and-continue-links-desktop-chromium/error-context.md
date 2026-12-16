# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ticket-12-scan-images-converter.spec.ts >> images accepts webp and bmp stills with margins, totals and continue links
- Location: tests/ticket-12-scan-images-converter.spec.ts:52:1

# Error details

```
Error: locator.selectOption: Error: strict mode violation: getByLabel('Orientation') resolved to 2 elements:
    1) <select data-orientation="">…</select> aka getByLabel('OrientationPortraitLandscape')
    2) <section data-astro-cid-jety6v7c="" aria-labelledby="margins-orientation-title">…</section> aka getByLabel('Orientation and white space')

Call log:
  - waiting for getByLabel('Orientation')

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - link "Skip to main content" [ref=e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=e3]:
    - generic [ref=e4]:
      - generic [ref=e5]:
        - button "Reset tool" [ref=e6] [cursor=pointer]
        - generic [ref=e10]: Images to PDF
      - link "Sign in" [ref=e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e13]:
    - region "Images to PDF" [ref=e15]:
      - group "Pages and preview" [ref=e17]:
        - generic [ref=e19]:
          - generic [ref=e20]:
            - generic [ref=e21]:
              - button "Add more files" [ref=e22] [cursor=pointer]
              - generic [ref=e25]:
                - generic [ref=e26]: Paper size
                - combobox "Paper size" [ref=e27] [cursor=pointer]:
                  - option "Fit each image" [selected]
                  - option "A4"
                  - option "US Letter"
              - generic [ref=e28]:
                - generic [ref=e29]: Orientation
                - combobox "Orientation" [ref=e30] [cursor=pointer]:
                  - option "Portrait" [selected]
                  - option "Landscape"
              - generic [ref=e31]:
                - generic [ref=e32]: Margins
                - combobox "Margins" [ref=e33] [cursor=pointer]:
                  - option "None"
                  - option "Small" [selected]
                  - option "Large"
            - button "Create PDF" [ref=e35] [cursor=pointer]
          - generic [ref=e36]:
            - status [ref=e37]: 2 images selected · 3.5 KB of 50 MB.
            - alert
            - list "Pages" [ref=e38]:
              - listitem [ref=e39]:
                - generic [aria-hidden] [ref=e41]: ⠿
                - generic [ref=e42]: 1. still.webp
                - generic [ref=e43]: Use still photos; animated images export their opening frame.
                - generic [ref=e44]:
                  - button "Preview still.webp" [ref=e45] [cursor=pointer]: Preview
                  - button "Move still.webp up" [disabled] [ref=e46]: Move up
                  - button "Move still.webp down" [ref=e47] [cursor=pointer]: Move down
                  - button "Rotate still.webp right" [ref=e48] [cursor=pointer]: Rotate right
                  - button "Remove still.webp" [ref=e49] [cursor=pointer]: Remove
              - listitem [ref=e50]:
                - generic [aria-hidden] [ref=e52]: ⠿
                - generic [ref=e53]: 2. flat.bmp
                - generic [ref=e54]: Use still photos; animated images export their opening frame.
                - generic [ref=e55]:
                  - button "Preview flat.bmp" [ref=e56] [cursor=pointer]: Preview
                  - button "Move flat.bmp up" [ref=e57] [cursor=pointer]: Move up
                  - button "Move flat.bmp down" [disabled] [ref=e58]: Move down
                  - button "Rotate flat.bmp right" [ref=e59] [cursor=pointer]: Rotate right
                  - button "Remove flat.bmp" [ref=e60] [cursor=pointer]: Remove
              - listitem [ref=e61]:
                - button "+ Add images" [ref=e62] [cursor=pointer]
            - generic [ref=e63]:
              - generic [ref=e64]:
                - generic [ref=e65]:
                  - button "Previous page" [disabled] [ref=e66]
                  - generic [ref=e67]:
                    - text: Page
                    - spinbutton "Page number" [ref=e68]: "1"
                    - generic [ref=e69]: of 2
                  - button "Next page" [ref=e70] [cursor=pointer]
                - generic [ref=e71]:
                  - button "Zoom out" [ref=e72] [cursor=pointer]
                  - generic [ref=e73]: 100%
                  - button "Zoom in" [ref=e74] [cursor=pointer]
                  - button "Fit width" [ref=e75] [cursor=pointer]
                  - button "Close preview" [ref=e76] [cursor=pointer]
              - region "Scrollable image preview" [ref=e77]
              - status [ref=e78]: Rendering still.webp…
    - navigation "Workspace tools" [ref=e79]:
      - generic [ref=e80]:
        - link "Scribbleminds home" [ref=e81] [cursor=pointer]:
          - /url: /app/
        - list [ref=e85]:
          - listitem [ref=e86]:
            - link "Compress" [ref=e87] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e91]:
            - link "Convert" [ref=e92] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e96]:
            - link "Organize" [ref=e97] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e104]:
            - link "Edit" [ref=e105] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e110]:
            - link "Sign" [ref=e111] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e115]:
            - link "More" [ref=e116] [cursor=pointer]:
              - /url: /app/
      - list [ref=e121]:
        - listitem [ref=e122]:
          - link "Documents" [ref=e123] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e128]:
          - link "Account" [ref=e129] [cursor=pointer]:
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
> 63  |   await page.getByLabel('Orientation').selectOption('landscape');
      |                                        ^ Error: locator.selectOption: Error: strict mode violation: getByLabel('Orientation') resolved to 2 elements:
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
  88  |   await expect(page.getByText('One file per conversion.')).toBeVisible();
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