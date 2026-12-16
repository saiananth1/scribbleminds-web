# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: edit-pdf.spec.ts >> image and shape inserts survive export with an announced preview
- Location: tests/edit-pdf.spec.ts:140:1

# Error details

```
Error: page.goto: Test ended.
Call log:
  - navigating to "http://127.0.0.1:4472/pdf-tools/edit-pdf/", waiting until "load"

```

# Test source

```ts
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
> 142 |   await page.goto('/pdf-tools/edit-pdf/');
      |              ^ Error: page.goto: Test ended.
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
  221 |   await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  222 |   await expect(page.getByText('Page 1 ready.')).toBeVisible();
  223 | 
  224 |   // Saving with no objects explains what to do.
  225 |   await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  226 |   await expect(page.locator('[data-error]')).toContainText('Add at least one');
  227 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  228 | 
  229 |   // Non-Latin text is flagged before saving.
  230 |   await page.getByLabel('Text to add').fill('Amelia 😀');
  231 |   await placeCurrent(page);
  232 |   await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  233 |   await expect(page.locator('[data-error]')).toContainText('Latin');
  234 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  235 | 
  236 |   // Non-image uploads are rejected with guidance.
  237 |   await page.getByLabel('Image', { exact: true }).check();
  238 |   const imagePicker = page.waitForEvent('filechooser');
  239 |   await page.getByRole('button', { name: 'Choose image', exact: true }).click();
  240 |   await (await imagePicker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  241 |   await expect(page.locator('[data-error]')).toContainText('PNG or JPEG');
  242 |   expect(privateRequests).toEqual([]);
```