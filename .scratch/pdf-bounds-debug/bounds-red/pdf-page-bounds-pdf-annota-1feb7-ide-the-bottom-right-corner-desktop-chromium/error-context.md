# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pdf-page-bounds.spec.ts >> pdf-annotator keeps the full item inside the bottom-right corner
- Location: tests/pdf-page-bounds.spec.ts:105:3

# Error details

```
Error: expect(received).toBeLessThanOrEqual(expected)

Expected: <= 0.5
Received:    152.234375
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
        - generic [ref=e10]: Annotate PDF
      - link "Sign in" [ref=e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e13]:
    - generic [ref=e14]:
      - heading "Annotate PDF" [level=1] [ref=e15]
      - region "Annotate PDF" [ref=e16]:
        - generic [ref=e18]:
          - generic [ref=e19]:
            - generic [ref=e20]:
              - button "Previous page" [disabled] [ref=e21]: ←
              - generic [ref=e22]:
                - spinbutton "Page number" [ref=e23]: "1"
                - generic [ref=e24]: of 1
              - button "Next page" [disabled] [ref=e25]: →
              - button "Zoom out" [ref=e26] [cursor=pointer]: −
              - generic [ref=e27]: 100%
              - button "Zoom in" [ref=e28] [cursor=pointer]: +
              - button "Fit width" [ref=e29] [cursor=pointer]
            - region "PDF preview" [ref=e30]:
              - generic [ref=e31]:
                - button "Work on the page. Press Enter to place the current annotation at the page centre." [ref=e32]:
                  - button "Note 1 at left 95%, top 95%, page 1 of 1 — “WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW”. Press arrow keys to move, plus and minus to resize, Delete to remove." [active] [ref=e33]: WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
                - button "Resize selected annotation" [ref=e34]: ↘
                - img "Preview of page 1" [ref=e35]
            - status [ref=e36]: Page 1 ready.
            - status [ref=e37]: Note 1 at left 95%, top 95%, page 1 of 1 — “WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW”.
          - generic [ref=e38]:
            - heading "Mark up the page" [level=2] [ref=e39]
            - paragraph [ref=e41]: Pick an annotation, then select the preview to place it — or draw directly with Draw. Drag an item to move it, or focus it and use the arrow keys. Resize with the handle or the plus and minus keys.
            - group "Annotation to place" [ref=e42]:
              - generic [ref=e44]:
                - radio "Highlight" [ref=e45]
                - text: Highlight
              - generic [ref=e46]:
                - radio "Draw" [ref=e47]
                - text: Draw
              - generic [ref=e48]:
                - radio "Note" [checked] [ref=e49]
                - text: Note
              - generic [ref=e50]:
                - radio "Rectangle" [ref=e51]
                - text: Rectangle
              - generic [ref=e52]:
                - radio "Ellipse" [ref=e53]
                - text: Ellipse
              - generic [ref=e54]:
                - radio "Arrow" [ref=e55]
                - text: Arrow
            - paragraph [ref=e56]: Annotations are drawn onto the page, so they look identical in every reader and survive the flatten option.
            - generic [ref=e58]:
              - text: Note text
              - textbox "Note text" [ref=e59]:
                - /placeholder: Check this figure
                - text: WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
            - group "Colour" [ref=e60]:
              - generic [ref=e62]:
                - radio "Yellow" [checked] [ref=e63]
                - text: Yellow
              - generic [ref=e64]:
                - radio "Black" [ref=e65]
                - text: Black
              - generic [ref=e66]:
                - radio "Blue" [ref=e67]
                - text: Blue
              - generic [ref=e68]:
                - radio "Red" [ref=e69]
                - text: Red
            - generic [ref=e71]:
              - text: Stroke width
              - combobox "Stroke width" [ref=e72] [cursor=pointer]:
                - option "Medium" [selected]
                - option "Thin"
                - option "Thick"
                - option "Extra thick"
            - generic [ref=e74]:
              - checkbox "Filled shape" [ref=e75]
              - text: Filled shape
            - generic [ref=e76]:
              - generic [ref=e77]:
                - checkbox "Flatten form fields on export" [ref=e78]
                - text: Flatten form fields on export
              - paragraph [ref=e79]: Reuses Flatten tool behaviour for standard form fields so completed entries stay permanent next to your annotations.
            - generic [ref=e80]:
              - heading "Placed annotations" [level=3] [ref=e81]
              - list [ref=e82]:
                - listitem [ref=e83]:
                  - text: Note 1 · page 1
                  - generic [ref=e84]:
                    - button "Select Note 1" [ref=e85] [cursor=pointer]: Select
                    - button "Delete Note 1" [ref=e86] [cursor=pointer]: Delete
            - generic [ref=e87]:
              - button "Save PDF" [ref=e88] [cursor=pointer]
              - button "Choose another PDF" [ref=e89] [cursor=pointer]
            - group [ref=e90]:
              - generic "Local processing and limits" [ref=e91] [cursor=pointer]
    - navigation "Workspace tools" [ref=e92]:
      - generic [ref=e93]:
        - link "Scribbleminds home" [ref=e94] [cursor=pointer]:
          - /url: /app/
        - list [ref=e98]:
          - listitem [ref=e99]:
            - link "Compress" [ref=e100] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e104]:
            - link "Convert" [ref=e105] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e109]:
            - link "Organize" [ref=e110] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e117]:
            - link "Edit" [ref=e118] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e123]:
            - link "Sign" [ref=e124] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e128]:
            - link "More" [ref=e129] [cursor=pointer]:
              - /url: /app/
      - list [ref=e134]:
        - listitem [ref=e135]:
          - link "Documents" [ref=e136] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e141]:
          - link "Account" [ref=e142] [cursor=pointer]:
            - /url: /app/sign-in/
  - generic [ref=e149]:
    - button "Menu" [ref=e150]
    - button "Inspect" [ref=e156]
    - button "Audit" [ref=e160]
    - button "Settings" [ref=e168]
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
> 36  |     expect(spill).toBeLessThanOrEqual(0.5);
      |                   ^ Error: expect(received).toBeLessThanOrEqual(expected)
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
  61  |             expect(Math.min(u, v, view.width - u, view.height - v), item.str).toBeGreaterThanOrEqual(-0.1);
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
```