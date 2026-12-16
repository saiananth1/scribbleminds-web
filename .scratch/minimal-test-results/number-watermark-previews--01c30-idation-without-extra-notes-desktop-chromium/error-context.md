# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: number-watermark-previews.spec.ts >> watermark keeps controls, counter, live preview and inline validation without extra notes
- Location: tests/number-watermark-previews.spec.ts:98:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  getByText(/latin.*punctuation|unavailable in the watermark font/i).first()
Expected: visible
Received: hidden
Timeout:  5000ms

Call log:
  - Expect "toBeVisible" getByText(/latin.*punctuation|unavailable in the watermark font/i).first() with timeout 5000ms
  - waiting for getByText(/latin.*punctuation|unavailable in the watermark font/i).first()
    14 × locator resolved to <li data-astro-cid-d3pidv3g="">…</li>
       - unexpected value "hidden"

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
  - region "Watermark PDF":
    - group "Preview zoom":
      - button "Zoom out": −
      - text: 125%
      - button "Zoom in": +
      - button "Fit to width": Fit
    - text: 3 pages
    - figure "Page 1 of 3"
    - figure "Page 2 of 3"
    - figure "Page 3 of 3"
    - paragraph: input.pdf (1.2 KB)
    - button "Upload again"
    - complementary:
      - heading "Watermark PDF" [level=2]
      - heading "Add watermark" [level=3]
      - group "Output options":
        - text: Output options Watermark text
        - textbox "Watermark text":
          - /placeholder: DRAFT
          - text: CONFIDENTIEL héllo ✓
        - paragraph: 20 / 80
        - text: Watermark opacity
        - status: 30%
        - slider "Watermark opacity": "30"
      - button "Add watermark"
      - status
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
  98  | test('watermark keeps controls, counter, live preview and inline validation without extra notes', async ({ page }) => {
  99  |   await page.goto('/pdf-tools/watermark-pdf/');
  100 |   await pick(page, 'Choose PDF', [await sourcePdf('input.pdf', ['One', 'Two', 'Three'])]);
  101 | 
  102 |   const panel = page.locator('[data-generic-workspace] .converter-panel');
  103 |   await expect(panel).not.toContainText(/one PDF at a time|centred diagonal|on your device|unlocked PDF|up to 80 characters/i);
  104 |   await expect(panel.locator('.hint, .limitations, .stamp-note, .workspace-meta')).toHaveCount(0);
  105 |   await expect(page.locator('[data-preview-count]')).toHaveText('3 pages');
  106 | 
  107 |   // Character counter updates per keystroke.
  108 |   const field = page.getByLabel('Watermark text');
  109 |   await expect(page.getByText('0 / 80')).toBeVisible();
  110 |   await field.fill('DRAFT');
  111 |   await expect(page.getByText('5 / 80')).toBeVisible();
  112 | 
  113 |   // Run is disabled for empty/whitespace text.
  114 |   await field.fill('   ');
  115 |   await expect(page.getByRole('button', { name: 'Add watermark' })).toBeDisabled();
  116 |   await field.fill('DRAFT');
  117 |   await expect(page.getByRole('button', { name: 'Add watermark' })).toBeEnabled();
  118 | 
  119 |   // Live translucent preview renders on every preview page and tracks zoom.
  120 |   const overlays = page.locator('[data-watermark-preview]');
  121 |   await expect(overlays).toHaveCount(3);
  122 |   await expect(overlays.first()).toContainText('DRAFT');
  123 |   await page.getByRole('button', { name: 'Zoom in' }).click();
  124 |   await expect(overlays.first()).toContainText('DRAFT');
  125 | 
  126 |   // Unsupported glyphs are rejected inline without running.
  127 |   await field.fill('CONFIDENTIEL héllo ✓');
  128 |   await page.getByRole('button', { name: 'Add watermark' }).click();
> 129 |   await expect(page.getByText(/latin.*punctuation|unavailable in the watermark font/i).first()).toBeVisible();
      |                                                                                                 ^ Error: expect(locator).toBeVisible() failed
  130 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  131 | 
  132 |   // A valid run downloads the stamped file with a confirmation line.
  133 |   await field.fill('DRAFT');
  134 |   await page.getByRole('button', { name: 'Add watermark' }).click();
  135 |   const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  136 |   expect(result.name).toBe('input-watermarked.pdf');
  137 |   const placed = await readPlaced(result.bytes);
  138 |   expect(placed).toHaveLength(3);
  139 |   for (const items of placed) {
  140 |     expect(items.some((item) => item.text.includes('DRAFT'))).toBe(true);
  141 |   }
  142 |   await expect(page.getByText(/stamped with.*DRAFT.*all 3 pages/i)).toBeVisible();
  143 | });
  144 | 
  145 | test('watermark opacity updates each preview, survives zoom and is saved on every page', async ({ page }) => {
  146 |   await page.goto('/app/watermark-pdf/');
  147 |   const file = await sourcePdf('opacity.pdf', ['One', 'Two']);
  148 |   await pick(page, 'Choose PDF', [file]);
  149 |   const slider = page.getByRole('slider', { name: 'Watermark opacity' });
  150 |   const marks = page.locator('[data-watermark-preview] text');
  151 |   await page.getByLabel('Watermark text').fill('DRAFT');
  152 |   const check = async (percent: number) => {
  153 |     await expect(slider).toHaveValue(String(percent));
  154 |     await expect(slider).toHaveAttribute('aria-valuetext', `${percent}%`);
  155 |     await expect(page.locator('output[for="field-opacity"]')).toHaveText(`${percent}%`);
  156 |     await expect(marks).toHaveCount(2);
  157 |     for (const mark of await marks.all()) await expect(mark).toHaveCSS('opacity', String(percent / 100));
  158 |   };
  159 |   await check(30);
  160 |   await slider.press('Home');
  161 |   await check(1);
  162 |   await slider.press('End');
  163 |   await check(100);
  164 |   await slider.press('ArrowLeft');
  165 |   await check(99);
  166 |   await slider.fill('65');
  167 |   await page.getByRole('button', { name: 'Zoom in' }).click();
  168 |   await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  169 |   await check(65);
  170 |   await page.getByRole('button', { name: 'Add watermark' }).click();
  171 |   const { bytes } = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  172 |   const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  173 |   try {
  174 |     const pdf = await task.promise;
  175 |     expect(pdf.numPages).toBe(2);
  176 |     for (let i = 1; i <= pdf.numPages; i++) {
  177 |       const ops = await (await pdf.getPage(i)).getOperatorList();
  178 |       const states = ops.argsArray.filter((_, index) => ops.fnArray[index] === OPS.setGState);
  179 |       expect(states.flat(2)).toContainEqual(['ca', 0.65]);
  180 |     }
  181 |   } finally {
  182 |     await task.destroy();
  183 |   }
  184 |   await page.getByRole('button', { name: 'Start over' }).click();
  185 |   await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeVisible();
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
  228 |   await expect(page.locator('[data-preview-count]')).toHaveText('1 page');
  229 |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
```