# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: number-watermark-previews.spec.ts >> watermark opacity updates each preview, survives zoom and is saved on every page
- Location: tests/number-watermark-previews.spec.ts:147:1

# Error details

```
Error: expect(locator).toHaveValue(expected) failed

Locator: getByRole('slider', { name: 'Watermark opacity' })
Expected: "30"
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toHaveValue" getByRole('slider', { name: 'Watermark opacity' }) with timeout 5000ms
  - waiting for getByRole('slider', { name: 'Watermark opacity' })

```

```yaml
- link "Skip to main content":
  - /url: "#main-content"
- banner:
  - button "Reset tool"
  - text: Watermark PDF
  - link "Sign in":
    - /url: /app/sign-in/
- main:
  - heading "Watermark PDF" [level=1]
  - region "Watermark PDF":
    - group "Preview zoom":
      - button "Zoom out": −
      - text: 100%
      - button "Zoom in": +
      - button "Fit to width": Fit
    - text: 2 pages
    - figure "Page 1 of 2"
    - figure "Page 2 of 2"
    - paragraph: opacity.pdf (1 KB)
    - button "Upload again"
    - complementary:
      - heading "Watermark PDF" [level=2]
      - heading "Add watermark" [level=3]
      - group "Output options":
        - text: Output options Watermark text
        - textbox "Watermark text": DRAFT
        - text: For example, DRAFT or CONFIDENTIAL.
        - paragraph: 5 / 80
        - paragraph: Preview shows placement. The saved stamp is a centred diagonal mark in translucent grey, auto-sized to fit each page.
        - paragraph: Applied to all 2 pages.
      - button "Add watermark"
      - status
      - alert
      - paragraph: This tool processes files on your device.
      - list:
        - listitem: One PDF (.pdf), up to 20 MB and 100 pages.
        - listitem: Use an unlocked PDF. Password-protected files need to be unlocked first.
        - listitem: One PDF at a time — the stamp is applied to every page.
        - listitem: Use one line of Latin text and common punctuation, up to 80 characters. The output can be up to 80 MB.
        - listitem: Document-level features such as bookmarks, interactive forms and digital signatures may not carry over.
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
  117 |   await expect(page.getByRole('button', { name: 'Add watermark' })).toBeDisabled();
  118 |   await field.fill('DRAFT');
  119 |   await expect(page.getByRole('button', { name: 'Add watermark' })).toBeEnabled();
  120 | 
  121 |   // Live translucent preview renders on every preview page and tracks zoom.
  122 |   const overlays = page.locator('[data-watermark-preview]');
  123 |   await expect(overlays).toHaveCount(3);
  124 |   await expect(overlays.first()).toContainText('DRAFT');
  125 |   await page.getByRole('button', { name: 'Zoom in' }).click();
  126 |   await expect(overlays.first()).toContainText('DRAFT');
  127 | 
  128 |   // Unsupported glyphs are rejected inline without running.
  129 |   await field.fill('CONFIDENTIEL héllo ✓');
  130 |   await page.getByRole('button', { name: 'Add watermark' }).click();
  131 |   await expect(page.getByText(/latin.*punctuation|unavailable in the watermark font/i).first()).toBeVisible();
  132 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  133 | 
  134 |   // A valid run downloads the stamped file with a confirmation line.
  135 |   await field.fill('DRAFT');
  136 |   await page.getByRole('button', { name: 'Add watermark' }).click();
  137 |   const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  138 |   expect(result.name).toBe('input-watermarked.pdf');
  139 |   const placed = await readPlaced(result.bytes);
  140 |   expect(placed).toHaveLength(3);
  141 |   for (const items of placed) {
  142 |     expect(items.some((item) => item.text.includes('DRAFT'))).toBe(true);
  143 |   }
  144 |   await expect(page.getByText(/stamped with.*DRAFT.*all 3 pages/i)).toBeVisible();
  145 | });
  146 | 
  147 | test('watermark opacity updates each preview, survives zoom and is saved on every page', async ({ page }) => {
  148 |   await page.goto('/app/watermark-pdf/');
  149 |   const file = await sourcePdf('opacity.pdf', ['One', 'Two']);
  150 |   await pick(page, 'Choose PDF', [file]);
  151 |   const slider = page.getByRole('slider', { name: 'Watermark opacity' });
  152 |   const marks = page.locator('[data-watermark-preview] text');
  153 |   await page.getByLabel('Watermark text').fill('DRAFT');
  154 |   const check = async (percent: number) => {
> 155 |     await expect(slider).toHaveValue(String(percent));
      |                          ^ Error: expect(locator).toHaveValue(expected) failed
  156 |     await expect(page.locator('output[for="field-opacity"]')).toHaveText(`${percent}%`);
  157 |     await expect(marks).toHaveCount(2);
  158 |     for (const mark of await marks.all()) await expect(mark).toHaveCSS('opacity', String(percent / 100));
  159 |   };
  160 |   await check(30);
  161 |   await slider.press('Home');
  162 |   await check(1);
  163 |   await slider.press('End');
  164 |   await check(100);
  165 |   await slider.press('ArrowLeft');
  166 |   await check(99);
  167 |   await slider.fill('65');
  168 |   await page.getByRole('button', { name: 'Zoom in' }).click();
  169 |   await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  170 |   await check(65);
  171 |   await page.getByRole('button', { name: 'Add watermark' }).click();
  172 |   const { bytes } = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  173 |   const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  174 |   try {
  175 |     const pdf = await task.promise;
  176 |     expect(pdf.numPages).toBe(2);
  177 |     for (let i = 1; i <= pdf.numPages; i++) {
  178 |       const ops = await (await pdf.getPage(i)).getOperatorList();
  179 |       const states = ops.argsArray.filter((_, index) => ops.fnArray[index] === OPS.setGState);
  180 |       expect(states.flat(2)).toContainEqual(['ca', 0.65]);
  181 |     }
  182 |   } finally {
  183 |     await task.destroy();
  184 |   }
  185 |   await page.getByRole('button', { name: 'Start over' }).click();
  186 |   await pick(page, 'Choose PDF', [file]);
  187 |   await page.getByLabel('Watermark text').fill('DRAFT');
  188 |   await check(30);
  189 | });
  190 | 
  191 | test('app routes complete the core flows with keyboard, reflow and no uploads', async ({ page, isMobile }) => {
  192 |   await page.setViewportSize({ width: 320, height: 568 });
  193 |   const origin = new URL((await page.goto('/app/number-pdf-pages/'))!.url()).origin;
  194 |   const uploads: string[] = [];
  195 |   page.on('request', (request) => {
  196 |     if (!request.url().startsWith(origin) || request.method() !== 'GET' || request.postDataBuffer()) {
  197 |       uploads.push(`${request.method()} ${request.url()}`);
  198 |     }
  199 |   });
  200 |   await pick(page, 'Choose PDF', [await sourcePdf('app.pdf', ['First page', 'Second page'])]);
  201 |   await expect(page.getByRole('radio', { name: /bottom c/i }).first()).toBeChecked();
  202 |   // Keyboard-only: arrow through the position group, then run from the keyboard.
  203 |   await page.getByRole('radio', { name: /top left/i }).first().focus();
  204 |   await page.keyboard.press('ArrowRight');
  205 |   await expect(page.getByRole('radio', { name: /top center/i }).first()).toBeChecked();
  206 |   await page.getByLabel('First page number').fill('9');
  207 |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  208 |   const run = page.getByRole('button', { name: 'Add page numbers' });
  209 |   await run.focus();
  210 |   await page.keyboard.press('Enter');
  211 |   const numbered = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  212 |   expect(numbered.name).toBe('app-numbered.pdf');
  213 |   expect((await readPlaced(numbered.bytes)).map((items) => items.map((item) => item.text))).toEqual([
  214 |     expect.arrayContaining(['First page', '9']),
  215 |     expect.arrayContaining(['Second page', '10']),
  216 |   ]);
  217 |   await expect(page.getByText(/numbered 2 pages, 9.10/i)).toBeVisible();
  218 |   await page.getByRole('button', { name: 'Start over' }).press('Enter');
  219 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  220 |   expect(uploads).toEqual([]);
  221 | 
  222 |   await page.goto('/app/watermark-pdf/');
  223 |   await pick(page, 'Choose PDF', [await sourcePdf('app.pdf', ['Only page'])]);
  224 |   const field = page.getByLabel('Watermark text');
  225 |   await field.focus();
  226 |   await page.keyboard.type('DRAFT');
  227 |   await expect(page.locator('[data-watermark-preview]').first()).toContainText('DRAFT');
  228 |   await expect(page.getByText(/applied to 1 page/i)).toBeVisible();
  229 |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  230 |   await page.keyboard.press('Tab');
  231 |   // Tab from the text field reaches the run button or a nearer control; run via keyboard regardless.
  232 |   await page.getByRole('button', { name: 'Add watermark' }).press('Enter');
  233 |   const stamped = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  234 |   expect(stamped.name).toBe('app-watermarked.pdf');
  235 |   expect(uploads).toEqual([]);
  236 | });
  237 | 
```