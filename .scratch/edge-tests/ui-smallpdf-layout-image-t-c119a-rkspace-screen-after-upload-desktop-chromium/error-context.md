# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ui-smallpdf-layout.spec.ts >> image tools open a separate workspace screen after upload
- Location: tests/ui-smallpdf-layout.spec.ts:122:1

# Error details

```
Error: expect(received).toBeGreaterThan(expected)

Expected: > 92
Received:   85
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
        - generic [ref=e10]: Convert PNG to JPG
      - link "Sign in" [ref=e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e13]:
    - region "Convert PNG to JPG" [ref=e15]:
      - generic [ref=e18]:
        - generic [ref=e19]:
          - generic [ref=e20]:
            - group "Preview zoom" [ref=e22]:
              - button "Zoom out" [ref=e23] [cursor=pointer]: −
              - generic [ref=e24]: 100%
              - button "Zoom in" [ref=e25] [cursor=pointer]: +
              - button "Fit to width" [ref=e26] [cursor=pointer]: Fit
            - img "1 file selected." [ref=e28]
          - paragraph [ref=e29]: red-and-transparent.png (109 B)
          - button "Upload again" [ref=e31] [cursor=pointer]
        - complementary [ref=e34]:
          - heading "Convert PNG to JPG" [active] [level=2] [ref=e35]
          - heading "Convert PNG to JPG" [level=3] [ref=e36]
          - group "Output options" [ref=e39]:
            - generic [ref=e41]:
              - generic [ref=e42]:
                - generic [ref=e43]: Width (px)
                - spinbutton "Width (px)" [ref=e44]
              - generic [ref=e45]:
                - generic [ref=e46]: Height (px)
                - spinbutton "Height (px)" [ref=e47]
              - generic [ref=e48]:
                - generic [ref=e49]: JPG quality
                - spinbutton "JPG quality" [ref=e50]
          - generic [ref=e51]:
            - button "Convert PNG to JPG" [ref=e53] [cursor=pointer]
            - status [ref=e54]: 1 file selected.
            - generic:
              - alert
    - navigation "Workspace tools" [ref=e55]:
      - generic [ref=e56]:
        - link "Scribbleminds home" [ref=e57] [cursor=pointer]:
          - /url: /app/
        - list [ref=e61]:
          - listitem [ref=e62]:
            - link "Compress" [ref=e63] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e67]:
            - link "Convert" [ref=e68] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e72]:
            - link "Organize" [ref=e73] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e80]:
            - link "Edit" [ref=e81] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e86]:
            - link "Sign" [ref=e87] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e91]:
            - link "More" [ref=e92] [cursor=pointer]:
              - /url: /app/
      - list [ref=e97]:
        - listitem [ref=e98]:
          - link "Documents" [ref=e99] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e104]:
          - link "Account" [ref=e105] [cursor=pointer]:
            - /url: /app/sign-in/
```

# Test source

```ts
  45  |   await page.getByRole('button', { name: 'Convert file' }).click();
  46  |   let dl = page.waitForEvent('download');
  47  |   await page.getByRole('link', { name: /Download converted file notes\.pdf/ }).click();
  48  |   const txtPdfBytes = await readFile((await (await dl).path())!);
  49  |   expect((await readPdfText(txtPdfBytes)).join(' ')).toContain('Universal converter check.');
  50  | 
  51  |   // 2. PNG -> PDF
  52  |   await page.getByRole('button', { name: 'Reset tool' }).click();
  53  |   picker = page.waitForEvent('filechooser');
  54  |   await page.getByRole('button', { name: 'Choose file' }).click();
  55  |   await (await picker).setFiles(pngFixture);
  56  |   await page.getByRole('button', { name: 'Convert file' }).click();
  57  |   dl = page.waitForEvent('download');
  58  |   await page.getByRole('link', { name: /Download converted file red-and-transparent\.pdf/ }).click();
  59  |   const imgPdfBytes = await readFile((await (await dl).path())!);
  60  |   expect(await readPdfText(imgPdfBytes)).toHaveLength(1);
  61  | 
  62  |   // 3. PDF -> PNG
  63  |   await page.getByRole('button', { name: 'Reset tool' }).click();
  64  |   const sourcePdf = await PDFDocument.create();
  65  |   sourcePdf.addPage([240, 320]);
  66  |   picker = page.waitForEvent('filechooser');
  67  |   await page.getByRole('button', { name: 'Choose file' }).click();
  68  |   await (await picker).setFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await sourcePdf.save()) });
  69  |   await page.locator('[data-panel="pdf"] [data-format-value="png"]').click();
  70  |   await page.getByRole('button', { name: 'Convert file' }).click();
  71  |   dl = page.waitForEvent('download');
  72  |   await page.getByRole('link', { name: /Download converted file sample-page-1\.png/ }).click();
  73  |   const pngBytes = await readFile((await (await dl).path())!);
  74  |   expect([...pngBytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  75  | 
  76  |   expect(uploads).toEqual([]);
  77  | });
  78  | 
  79  | test('PDF Converter opens Smallpdf-style workspace after upload', async ({ page }) => {
  80  |   await page.goto('/pdf-tools/pdf-converter/');
  81  |   await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  82  |   await expect(page.getByRole('button', { name: 'Upload again' })).toBeHidden();
  83  | 
  84  |   const sourcePdf = await PDFDocument.create();
  85  |   sourcePdf.addPage([240, 320]).drawText('Workspace UI check', { x: 40, y: 200, size: 14 });
  86  |   const picker = page.waitForEvent('filechooser');
  87  |   await page.getByRole('button', { name: 'Choose file' }).click();
  88  |   await (await picker).setFiles({
  89  |     name: 'workspace.pdf',
  90  |     mimeType: 'application/pdf',
  91  |     buffer: Buffer.from(await sourcePdf.save()),
  92  |   });
  93  |   await expect(page.locator('.converter-workspace')).toBeVisible();
  94  |   await expect(page.locator('.site-header').getByRole('button', { name: 'Reset tool' })).toBeVisible();
  95  |   await expect(page.getByRole('button', { name: 'Upload again' })).toBeVisible();
  96  |   await expect(page.locator('[data-converter-meta]')).toContainText('workspace.pdf');
  97  |   await expect(page.locator('[data-panel="pdf"]')).toBeVisible();
  98  |   await expect(page.locator('[data-panel="pdf"] .converter-tile[aria-pressed="true"]')).toHaveCount(1);
  99  |   await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  100 |   await page.locator('[data-format-value="png"]').click();
  101 |   await expect(page.locator('select[name="pdf-output"]')).toHaveValue('png');
  102 | 
  103 |   const reupload = page.waitForEvent('filechooser');
  104 |   await page.getByRole('button', { name: 'Upload again' }).click();
  105 |   await (await reupload).setFiles({ name: 'next.txt', mimeType: 'text/plain', buffer: Buffer.from('Second upload.') });
  106 |   await expect(page.locator('[data-converter-meta]')).toContainText('next.txt');
  107 |   await expect(page.locator('[data-converter-heading]')).toContainText('Convert to PDF');
  108 |   await expect(page.locator('[data-panel]:visible')).toHaveCount(0);
  109 | 
  110 |   await page.getByRole('button', { name: 'Reset tool' }).click();
  111 |   await expect(page.locator('.converter-workspace')).toBeHidden();
  112 |   await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  113 |   await expect(page.locator('body')).toHaveClass(/app-empty/);
  114 |   await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  115 |   await expect(page.locator('.site-footer')).toBeHidden();
  116 |   await expect(page.locator('.site-header .app-header-title')).toHaveText('PDF Converter');
  117 |   await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  118 |   await expect(page.locator('.hero-controls')).toBeVisible();
  119 |   await expect(page.locator('select[name="pdf-output"]')).toHaveValue('jpg');
  120 | });
  121 | 
  122 | test('image tools open a separate workspace screen after upload', async ({ page, isMobile }) => {
  123 |   await page.goto('/image-tools/png-to-jpg/');
  124 |   await expect(page.locator('.tool-marketing-stack')).toBeVisible();
  125 |   await expect(page.locator('[data-generic-workspace]')).toBeHidden();
  126 |   await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  127 |   await expect(page.getByRole('button', { name: 'Upload again' })).toBeHidden();
  128 | 
  129 |   await page.locator('input[type=file]').setInputFiles(pngFixture);
  130 |   await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  131 |   await expect(page.locator('[data-generic-meta]')).toContainText('red-and-transparent.png');
  132 |   await expect(page.locator('[data-generic-preview] img')).toBeVisible();
  133 |   await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  134 |   await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  135 |   await expect(page.locator('.tool-hero-shell .hero-controls')).toBeHidden();
  136 | 
  137 |   // Second screen sits clear of the left rail and fills the remaining width.
  138 |   const workspaceBox = await page.locator('[data-generic-workspace]').boundingBox();
  139 |   const viewport = page.viewportSize();
  140 |   const railOffset = isMobile ? 0 : 76;
  141 |   expect(workspaceBox!.x).toBeGreaterThanOrEqual(railOffset);
  142 |   expect(workspaceBox!.width).toBeGreaterThan(viewport!.width - railOffset - 48);
  143 |   if (!isMobile) {
  144 |     const zoomOutBox = await page.locator('[data-zoom-out]').boundingBox();
> 145 |     expect(zoomOutBox!.x).toBeGreaterThan(railOffset + 16);
      |                           ^ Error: expect(received).toBeGreaterThan(expected)
  146 |   }
  147 | 
  148 |   // App-style header: reset button + tool title + Sign in, with no Tools menu or footer.
  149 |   await expect(page.locator('.site-header .desktop-nav')).toBeHidden();
  150 |   await expect(page.locator('.site-header .mobile-nav')).toBeHidden();
  151 |   await expect(page.locator('.site-header [data-tools-menu]')).toBeHidden();
  152 |   await expect(page.locator('.site-footer')).toBeHidden();
  153 |   await expect(page.locator('.converter-workspace-top')).toHaveCount(0);
  154 |   const headerBox = await page.locator('.site-header').boundingBox();
  155 |   expect(headerBox!.x).toBe(isMobile ? 0 : 76);
  156 |   expect(headerBox!.width).toBeGreaterThan((isMobile ? viewport!.width : viewport!.width - 76) - 2);
  157 |   await expect(page.locator('.site-header').getByRole('button', { name: 'Reset tool' })).toBeVisible();
  158 |   await expect(page.getByRole('button', { name: 'Upload again' })).toBeVisible();
  159 |   await expect(page.locator('.site-header .app-header-title')).toHaveText('Convert PNG to JPG');
  160 |   await expect(page.locator('.site-header').getByRole('link', { name: 'Sign in' })).toBeVisible();
  161 |   await expect(page.locator('.site-header').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', /\/app\/sign-in\/$/);
  162 | 
  163 |   // Upload again replaces the file right inside the second screen.
  164 |   const uploadAgainPicker = page.waitForEvent('filechooser');
  165 |   await page.getByRole('button', { name: 'Upload again' }).click();
  166 |   await (await uploadAgainPicker).setFiles({
  167 |     name: 'replacement.png',
  168 |     mimeType: 'image/png',
  169 |     buffer: await readFile(pngFixture),
  170 |   });
  171 |   await expect(page.locator('[data-generic-meta]')).toContainText('replacement.png');
  172 | 
  173 |   // Zoom controls scale the preview and report the level.
  174 |   await expect(page.locator('[data-zoom-label]')).toHaveText('100%');
  175 |   await page.getByRole('button', { name: 'Zoom in' }).click();
  176 |   await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  177 |   await page.getByRole('button', { name: 'Fit to width' }).click();
  178 |   await expect(page.locator('[data-zoom-label]')).toHaveText('100%');
  179 | 
  180 |   const dl = page.waitForEvent('download');
  181 |   await page.getByRole('button', { name: 'Convert PNG to JPG', exact: true }).click();
  182 |   await page.getByRole('link', { name: 'Download JPG replacement.jpg' }).click();
  183 |   await readFile((await (await dl).path())!);
  184 | 
  185 |   await page.getByRole('button', { name: 'Reset tool' }).click();
  186 |   await expect(page.locator('[data-generic-workspace]')).toBeHidden();
  187 |   await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  188 |   await expect(page.locator('body')).toHaveClass(/app-empty/);
  189 |   await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  190 |   await expect(page.locator('.site-footer')).toBeHidden();
  191 |   await expect(page.locator('.site-header .app-header-title')).toHaveText('Convert PNG to JPG');
  192 |   await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  193 |   await expect(page.getByRole('button', { name: 'Upload again' })).toBeHidden();
  194 |   await expect(page.getByRole('button', { name: 'Choose PNG' })).toBeVisible();
  195 |   if (!isMobile) {
  196 |     await expect(page.locator('.workspace-rail')).toBeVisible();
  197 |   }
  198 | 
  199 |   // Selecting a file from the empty app screen opens the loaded workspace again.
  200 |   await page.locator('input[type=file]').setInputFiles(pngFixture);
  201 |   await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  202 |   await expect(page.locator('body')).not.toHaveClass(/app-empty/);
  203 |   await expect(page.locator('.site-header [data-app-reset]')).toBeVisible();
  204 | });
  205 | 
  206 | test('PDF previews paginate, zoom, and scroll inside the workspace', async ({ page }) => {
  207 |   await page.goto('/pdf-tools/compress-pdf/');
  208 |   const sourcePdf = await PDFDocument.create();
  209 |   for (let index = 0; index < 3; index += 1) {
  210 |     sourcePdf.addPage([240, 320]).drawText(`Workspace page ${index + 1}`, { x: 40, y: 200, size: 14 });
  211 |   }
  212 |   const picker = page.waitForEvent('filechooser');
  213 |   await page.getByRole('button', { name: 'Choose PDF' }).click();
  214 |   await (await picker).setFiles({
  215 |     name: 'three-pages.pdf',
  216 |     mimeType: 'application/pdf',
  217 |     buffer: Buffer.from(await sourcePdf.save()),
  218 |   });
  219 |   await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  220 |   await expect(page.locator('[data-preview-count]')).toContainText('3 pages');
  221 |   await expect(page.locator('[data-generic-preview] .preview-page')).toHaveCount(3);
  222 |   const offsets = await page.locator('.preview-toolbar').evaluate((bar) => {
  223 |     const column = bar.closest('.converter-preview')!.getBoundingClientRect();
  224 |     const rect = bar.getBoundingClientRect();
  225 |     return [rect.left - column.left, rect.top - column.top, column.right - rect.right];
  226 |   });
  227 |   // Only the column's one-pixel border may separate the toolbar from its edges.
  228 |   for (const offset of offsets) expect(Math.abs(offset)).toBeLessThanOrEqual(1);
  229 |   const scrollable = await page.locator('[data-generic-preview]').evaluate((stage) =>
  230 |     stage.scrollHeight > stage.clientHeight + 4,
  231 |   );
  232 |   expect(scrollable).toBe(true);
  233 |   await page.getByRole('button', { name: 'Zoom in' }).click();
  234 |   await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  235 | });
  236 | 
  237 | test('workspace shows an app rail with tool shortcuts on desktop', async ({ page, isMobile }) => {
  238 |   await page.goto('/pdf-tools/compress-pdf/');
  239 |   const sourcePdf = await PDFDocument.create();
  240 |   sourcePdf.addPage([200, 200]);
  241 |   const picker = page.waitForEvent('filechooser');
  242 |   await page.getByRole('button', { name: 'Choose PDF' }).click();
  243 |   await (await picker).setFiles({
  244 |     name: 'rail.pdf',
  245 |     mimeType: 'application/pdf',
```