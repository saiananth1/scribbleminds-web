# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: edit-pdf.spec.ts >> cover plus retype discloses its limits and the export keeps both layers honest
- Location: tests/edit-pdf.spec.ts:111:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('New content is drawn over the page: original text is not reflowed.')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('New content is drawn over the page: original text is not reflowed.') with timeout 5000ms
  - waiting for getByText('New content is drawn over the page: original text is not reflowed.')

```

```yaml
- link "Skip to main content":
  - /url: "#main-content"
- banner:
  - button "Reset tool"
  - text: Edit PDF
  - link "Sign in":
    - /url: /app/sign-in/
- main:
  - region "Edit PDF":
    - button "Previous page" [disabled]: ←
    - spinbutton "Page number": "1"
    - text: of 2
    - button "Next page": →
    - button "Zoom out": −
    - text: 100%
    - button "Zoom in": +
    - button "Fit width"
    - region "PDF preview":
      - button "Place new item. Press Enter to place the current item at the page centre."
      - img "Preview of page 1"
    - status: Page 1 ready.
    - status: No items yet on page 1 of 2.
    - heading "Place edits on the page" [level=2]
    - paragraph: Select an item, then click the page to place it.
    - group "Item to place":
      - text: Item to place
      - radio "Text box" [checked]
      - text: Text box
      - radio "Cover box"
      - text: Cover box
      - radio "Image"
      - text: Image
      - radio "Rectangle"
      - text: Rectangle
      - radio "Line"
      - text: Line
    - paragraph: Cover boxes leave text searchable. Use Redact PDF to remove it.
    - text: Text to add
    - textbox "Text to add":
      - /placeholder: Approved by Dana
    - text: Font
    - combobox "Font":
      - option "Helvetica" [selected]
      - option "Helvetica bold"
      - option "Times"
      - option "Typewriter"
    - text: Text size
    - spinbutton "Text size": "18"
    - group "Text colour":
      - text: Text colour
      - radio "Ink black" [checked]
      - text: Ink black
      - radio "Signing blue"
      - text: Signing blue
      - radio "Signature red"
      - text: Signature red
    - button "Choose image"
    - group "Shape colour":
      - text: Shape colour
      - radio "Black" [checked]
      - text: Black
      - radio "Blue"
      - text: Blue
      - radio "Red"
      - text: Red
      - radio "White"
      - text: White
    - checkbox "Filled rectangle"
    - text: Filled rectangle Line direction
    - combobox "Line direction":
      - option "Horizontal" [selected]
      - option "Vertical"
    - heading "Placed items" [level=3]
    - list
    - button "Save PDF"
    - button "Choose another PDF"
    - status: report.pdf · 2 pages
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
  20  | 
  21  | async function pickPdf(page: Page, bytes: Uint8Array, name = 'report.pdf') {
  22  |   const picker = page.waitForEvent('filechooser');
  23  |   await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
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
> 120 |   await expect(page.getByText('New content is drawn over the page: original text is not reflowed.')).toBeVisible();
      |                                                                                                      ^ Error: expect(locator).toBeVisible() failed
  121 | 
  122 |   await page.getByLabel('Cover box', { exact: true }).check();
  123 |   await placeAt(page, 0.2, 0.15);
  124 |   await page.getByLabel('Text box', { exact: true }).check();
  125 |   await page.getByLabel('Text to add').fill('Corrected heading');
  126 |   await placeAt(page, 0.6, 0.5);
  127 |   await expect(page.locator('[data-edit-object]')).toHaveCount(2);
  128 | 
  129 |   await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  130 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  131 |   const edited = await downloadPdf(page);
  132 |   const { text } = await readText(edited);
  133 |   expect(text[0]).toContain('Corrected heading');
  134 |   // The cover only hides the original heading: its glyphs stay in the file.
  135 |   expect(text[0]).toContain('Original report line one');
  136 |   const paints = await paintTypes(edited, 1);
  137 |   expect(paints).toContain(OPS.fill);
  138 | });
  139 | 
  140 | test('image and shape inserts survive export with an announced preview', async ({ page }) => {
  141 |   test.setTimeout(120_000);
  142 |   await page.goto('/pdf-tools/edit-pdf/');
  143 |   await pickPdf(page, await twoPagePdf());
  144 |   await expect(page.locator('[data-workspace]')).toBeVisible();
  145 |   await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  146 |   await expect(page.getByText('Page 1 ready.')).toBeVisible();
  147 | 
  148 |   await page.getByLabel('Image', { exact: true }).check();
  149 |   const imagePicker = page.waitForEvent('filechooser');
  150 |   await page.getByRole('button', { name: 'Choose image', exact: true }).click();
  151 |   await (await imagePicker).setFiles({ name: 'stamp.jpg', mimeType: 'image/jpeg', buffer: sampleJpeg() });
  152 |   await placeAt(page, 0.2, 0.2);
  153 |   await expect(page.locator('[data-objects]')).toContainText('Image');
  154 | 
  155 |   await page.getByLabel('Rectangle', { exact: true }).check();
  156 |   await placeAt(page, 0.62, 0.55);
  157 |   await page.getByLabel('Line', { exact: true }).check();
  158 |   await placeAt(page, 0.62, 0.8);
  159 |   await expect(page.locator('[data-edit-object]')).toHaveCount(3);
  160 |   await expect(page.locator('[data-objects]')).toContainText('Rectangle');
  161 |   await expect(page.locator('[data-objects]')).toContainText('Line');
  162 | 
  163 |   await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  164 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  165 |   const edited = await downloadPdf(page);
  166 |   const { pages } = await readText(edited);
  167 |   expect(pages).toBe(2);
  168 |   expect(Buffer.from(edited).toString('latin1')).toContain('/Image');
  169 |   const { names, paints } = await inspectOperators(edited, 1);
  170 |   expect(names).toContain('paintImageXObject');
  171 |   expect(paints).toContain(OPS.stroke);
  172 | });
  173 | 
  174 | test('keyboard-only editing moves, resizes, and deletes objects at 320px', async ({ page }) => {
  175 |   await page.goto('/pdf-tools/edit-pdf/');
  176 |   await pickPdf(page, await twoPagePdf());
  177 |   await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  178 |   await expect(page.getByText('Page 1 ready.')).toBeVisible();
  179 |   await page.getByLabel('Text to add').fill('Keyboard edit');
  180 |   // Keyboard placement: focus the overlay and press Enter to place at the page centre.
  181 |   await page.locator('[data-overlay]').focus();
  182 |   await page.keyboard.press('Enter');
  183 |   const chip = page.locator('[data-edit-object]');
  184 |   await expect(chip).toHaveCount(1);
  185 |   await chip.focus();
  186 |   const before = await chip.evaluate((node) => (node as HTMLElement).style.left);
  187 |   await page.keyboard.press('ArrowRight');
  188 |   await page.keyboard.press('ArrowDown');
  189 |   const after = await chip.evaluate((node) => (node as HTMLElement).style.left);
  190 |   expect(after).not.toBe(before);
  191 |   await expect(page.locator('[data-edit-position]')).not.toBeEmpty();
  192 |   const sizeBefore = await chip.evaluate((node) => (node as HTMLElement).dataset.size ?? '');
  193 |   await page.keyboard.press('+');
  194 |   const sizeAfter = await chip.evaluate((node) => (node as HTMLElement).dataset.size ?? '');
  195 |   expect(sizeAfter).not.toBe(sizeBefore);
  196 |   await page.keyboard.press('Delete');
  197 |   await expect(chip).toHaveCount(0);
  198 | 
  199 |   await page.setViewportSize({ width: 320, height: 700 });
  200 |   const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  201 |   expect(fits).toBe(true);
  202 | });
  203 | 
  204 | test('invalid inputs fail with guidance and nothing uploads', async ({ page }) => {
  205 |   await page.goto('/pdf-tools/edit-pdf/');
  206 |   const origin = new URL(page.url()).origin;
  207 |   const privateRequests: string[] = [];
  208 |   page.on('request', (request) => {
  209 |     if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
  210 |       privateRequests.push(`${request.method()} ${request.url()}`);
  211 |     }
  212 |   });
  213 | 
  214 |   const picker = page.waitForEvent('filechooser');
  215 |   await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  216 |   await (await picker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  217 |   await expect(page.locator('[data-pick-error], [data-error]').first()).not.toBeEmpty();
  218 | 
  219 |   await pickPdf(page, await twoPagePdf());
  220 |   await expect(page.locator('[data-workspace]')).toBeVisible();
```