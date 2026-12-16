# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pdf-page-bounds.spec.ts >> Markdown wraps wide unbroken text inside the sheet
- Location: tests/pdf-page-bounds.spec.ts:135:1

# Error details

```
Error: WWWWWWWWWWWWWWWWWWWWWWWWWWWWW

expect(received).toBeGreaterThanOrEqual(expected)

Expected: >= -0.1
Received:    -0.5199999999999818
```

# Page snapshot

```yaml
- generic [ref=e1]:
  - link "Skip to main content" [ref=e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=e3]:
    - generic [ref=e4]:
      - generic [ref=e5]:
        - button "Reset tool" [ref=e6] [cursor=pointer]
        - generic [ref=e10]: Markdown to PDF Converter
      - link "Sign in" [ref=e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e13]:
    - generic [ref=e14]:
      - heading "Markdown to PDF Converter" [level=1] [ref=e15]
      - region "Markdown to PDF Converter" [ref=e16]:
        - generic [ref=e17]:
          - heading "Markdown to PDF Converter" [level=2] [ref=e18]
          - generic [ref=e19]:
            - region "Input controls" [ref=e20]:
              - generic [ref=e21]:
                - heading "Input" [level=2] [ref=e22]
                - button "Clear" [ref=e27] [cursor=pointer]
              - generic [ref=e29]:
                - generic [ref=e30]: Markdown source
                - textbox "Markdown source" [ref=e31]:
                  - /placeholder: ""
                  - text: "# WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW"
              - generic [ref=e32]:
                - button "Export PDF" [ref=e33] [cursor=pointer]
                - generic [ref=e37]: Done · 100% local
            - region "Output" [ref=e38]:
              - generic [ref=e39]:
                - heading "Output" [level=2] [ref=e40]
                - link "Download markdown.pdf" [active] [ref=e45] [cursor=pointer]:
                  - /url: blob:http://127.0.0.1:4472/19954677-b70a-49d3-8805-f2b48b5b6aab
              - paragraph [ref=e46]: Rendered 1 page(s) (0.9 KB).
              - paragraph [ref=e48]: Your results will appear here.
          - generic [ref=e49]:
            - paragraph [ref=e50]:
              - generic [ref=e54]: PDF pages are processed in this tab — your file stays on your device.
            - generic [ref=e55]:
              - heading "How to use Markdown to PDF Converter" [level=3] [ref=e56]
              - list [ref=e57]:
                - listitem [ref=e58]: Write or paste Markdown.
                - listitem [ref=e59]: Download the formatted PDF document.
    - navigation "Workspace tools" [ref=e60]:
      - generic [ref=e61]:
        - link "Scribbleminds home" [ref=e62] [cursor=pointer]:
          - /url: /app/
        - list [ref=e66]:
          - listitem [ref=e67]:
            - link "Compress" [ref=e68] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e72]:
            - link "Convert" [ref=e73] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e77]:
            - link "Organize" [ref=e78] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e85]:
            - link "Edit" [ref=e86] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e91]:
            - link "Sign" [ref=e92] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e96]:
            - link "More" [ref=e97] [cursor=pointer]:
              - /url: /app/
      - list [ref=e102]:
        - listitem [ref=e103]:
          - link "Documents" [ref=e104] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e109]:
          - link "Account" [ref=e110] [cursor=pointer]:
            - /url: /app/sign-in/
  - generic [ref=e117]:
    - button "Menu" [ref=e118]
    - button "Inspect" [ref=e124]
    - button "Audit" [ref=e128]
    - button "Settings" [ref=e136]
```

# Test source

```ts
  1   | import { readFile } from 'node:fs/promises';
  2   | import { expect, test, type Locator, type Page } from '@playwright/test';
  3   | import { degrees, PDFDocument } from 'pdf-lib';
  4   | import { getDocument, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
  5   | 
  6   | async function openTool(page: Page, slug: string, mixed = false) {
  7   |   const source = await PDFDocument.create();
  8   |   source.addPage([612, 792]);
  9   |   if (mixed) {
  10  |     for (const rotation of [90, 180, 270]) {
  11  |       const sheet = source.addPage([400, 600]);
  12  |       sheet.setCropBox(50, 100, 90, 390);
  13  |       sheet.setRotation(degrees(rotation));
  14  |     }
  15  |   }
  16  |   await page.goto(`/app/${slug}/`);
  17  |   const file = { name: 'bounds.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) };
  18  |   if (await page.locator('[data-wb-file]').count()) {
  19  |     await page.locator('[data-wb-file]').setInputFiles(file);
  20  |   } else {
  21  |     const chooser = page.waitForEvent('filechooser');
  22  |     await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  23  |     await (await chooser).setFiles(file);
  24  |   }
  25  | }
  26  | 
  27  | async function insidePaper(items: Locator, count: number) {
  28  |   await expect(items).toHaveCount(count);
  29  |   for (const item of await items.all()) {
  30  |     await expect(item).toBeVisible();
  31  |     const spill = await item.evaluate(el => {
  32  |       const paper = el.closest('figure, [data-sheet]')!.querySelector('canvas')!.getBoundingClientRect();
  33  |       const box = el.getBoundingClientRect();
  34  |       return Math.max(paper.left - box.left, paper.top - box.top, box.right - paper.right, box.bottom - paper.bottom);
  35  |     });
  36  |     expect(spill).toBeLessThanOrEqual(0.5);
  37  |   }
  38  | }
  39  | 
  40  | async function checkDownload(page: Page, count: number, expected: (index: number) => string) {
  41  |   const pending = page.waitForEvent('download');
  42  |   await page.getByRole('link', { name: /Download .*pdf/i }).first().click();
  43  |   const data = new Uint8Array(await readFile(await (await pending).path()!));
  44  |   const task = getDocument({ data, useSystemFonts: true });
  45  |   try {
  46  |     const doc = await task.promise;
  47  |     expect(doc.numPages).toBe(count);
  48  |     for (let i = 0; i < count; i++) {
  49  |       const sheet = await doc.getPage(i + 1);
  50  |       const view = sheet.getViewport({ scale: 1 });
  51  |       let content = '';
  52  |       for (const item of (await sheet.getTextContent()).items) {
  53  |         if (!('str' in item) || !item.str) continue;
  54  |         content += item.str;
  55  |         const [a,b,c,d,x,y] = Util.transform(view.transform, item.transform);
  56  |         const size = Math.hypot(a, b);
  57  |         for (const end of [0, item.width / size]) {
  58  |           for (const h of [-0.22, 0.8]) {
  59  |             const u = x + a * end + c * h;
  60  |             const v = y + b * end + d * h;
> 61  |             expect(Math.min(u, v, view.width - u, view.height - v), item.str).toBeGreaterThanOrEqual(-0.1);
      |                                                                               ^ Error: WWWWWWWWWWWWWWWWWWWWWWWWWWWWW
  62  |           }
  63  |         }
  64  |       }
  65  |       expect(content.replace(/\s/g, '')).toContain(expected(i).replace(/\s/g, ''));
  66  |     }
  67  |   } finally {
  68  |     await task.destroy();
  69  |   }
  70  | }
  71  | 
  72  | test('watermarks fit each actual canvas and saved page through zoom, resize and wide text', async ({ page }) => {
  73  |   await openTool(page, 'watermark-pdf', true);
  74  |   const field = page.getByLabel('Watermark text');
  75  |   const marks = page.locator('[data-watermark-preview] > *');
  76  |   for (const value of ['Hellosdsddssdsfa', 'W'.repeat(80), 'i', 'W'.repeat(80)]) {
  77  |     await field.fill(value);
  78  |     await expect(marks.first()).toHaveText(value);
  79  |     await insidePaper(marks, 4);
  80  |   }
  81  |   await page.getByRole('button', { name: 'Zoom in' }).click();
  82  |   await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  83  |   await page.setViewportSize({ width: 320, height: 700 });
  84  |   await insidePaper(marks, 4);
  85  |   await page.getByRole('button', { name: 'Add watermark' }).click();
  86  |   await checkDownload(page, 4, () => 'W'.repeat(80));
  87  | });
  88  | 
  89  | test('page numbers stay within the paper in every corner', async ({ page }) => {
  90  |   await openTool(page, 'number-pdf-pages', true);
  91  |   await page.getByLabel('First page number').fill('999999');
  92  |   for (const side of ['top-left', 'bottom-left', 'top-right', 'bottom-right']) {
  93  |     await page.locator(`input[name="position"][value="${side}"]`).check();
  94  |     await insidePaper(page.locator('[data-number-preview]'), 4);
  95  |   }
  96  |   await page.getByRole('button', { name: 'Add page numbers' }).click();
  97  |   await checkDownload(page, 4, i => String(999999 + i));
  98  | });
  99  | 
  100 | for (const [slug, selector, text] of [
  101 |   ['sign-pdf', '[data-sig-chip]', 'Amelia Reyes'],
  102 |   ['edit-pdf', '[data-edit-object]', 'W'.repeat(60)],
  103 |   ['pdf-annotator', '[data-annotation]', 'W'.repeat(90)],
  104 | ]) {
  105 |   test(`${slug} keeps the full item inside the bottom-right corner`, async ({ page }) => {
  106 |     await openTool(page, slug);
  107 |     await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  108 |     if (slug === 'sign-pdf') await page.getByLabel('Full name', { exact: true }).fill(text);
  109 |     if (slug === 'edit-pdf') await page.locator('[data-text]').fill(text);
  110 |     if (slug === 'pdf-annotator') {
  111 |       await page.locator('input[data-kind][value="note"]').check();
  112 |       await page.locator('[data-note]').fill(text);
  113 |     }
  114 |     const overlay = page.locator('[data-overlay]');
  115 |     const box = (await overlay.boundingBox())!;
  116 |     await overlay.click({ position: { x: box.width - 3, y: box.height - 3 } });
  117 |     await insidePaper(page.locator(selector), 1);
  118 |     await page.locator(selector).press('Shift+ArrowRight');
  119 |     await insidePaper(page.locator(selector), 1);
  120 |     await page.locator('[data-sign], [data-save]').click();
  121 |     await checkDownload(page, 1, () => text);
  122 |   });
  123 | }
  124 | 
  125 | for (const [slug, length] of [['pdf-bates', 32], ['pdf-header-footer', 64], ['pdf-add-date', 32]] as const) {
  126 |   test(`${slug} fits full labels on cropped and rotated pages`, async ({ page }) => {
  127 |     await openTool(page, slug, true);
  128 |     const text = 'W'.repeat(length);
  129 |     await page.locator('input[type=text][data-wb-field]').fill(text);
  130 |     await page.locator('[data-wb-run]').click();
  131 |     await checkDownload(page, 4, i => slug === 'pdf-bates' ? text + '-0000' + (i + 1) : text);
  132 |   });
  133 | }
  134 | 
  135 | test('Markdown wraps wide unbroken text inside the sheet', async ({ page }) => {
  136 |   await page.goto('/app/markdown-to-pdf/');
  137 |   const text = 'W'.repeat(80);
  138 |   await page.getByLabel('Markdown source').fill('# ' + text);
  139 |   await page.locator('[data-wb-run]').click();
  140 |   await checkDownload(page, 1, () => text);
  141 | });
  142 | 
```