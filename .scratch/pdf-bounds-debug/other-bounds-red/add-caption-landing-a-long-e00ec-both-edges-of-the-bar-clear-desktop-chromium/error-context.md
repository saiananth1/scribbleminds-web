# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: add-caption-landing.spec.ts >> a long caption leaves both edges of the bar clear
- Location: tests/add-caption-landing.spec.ts:193:1

# Error details

```
Error: expect(received).toBeGreaterThanOrEqual(expected)

Expected: >= 3
Received:    0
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
        - generic [ref=e10]: Add Caption
      - link "Sign in" [ref=e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e13]:
    - generic [ref=e14]:
      - heading "Add Caption" [level=1] [ref=e15]
      - region "Add Caption" [ref=e16]:
        - generic [ref=e17]:
          - heading "Add Caption" [level=2] [ref=e18]
          - generic [ref=e19]:
            - region "Input controls" [ref=e20]:
              - generic [ref=e21]:
                - heading "Input" [level=2] [ref=e22]
                - button "Clear" [ref=e27] [cursor=pointer]
              - generic [ref=e28]:
                - generic [ref=e29]:
                  - generic [ref=e30]: Choose file(s)
                  - generic [ref=e31]:
                    - generic [ref=e32] [cursor=pointer]: Choose file
                    - button "Choose file(s) Choose file" [ref=e35]
                    - paragraph [ref=e36]: scene.png (361 B)
                - generic [ref=e37]:
                  - generic [ref=e38]: Caption text
                  - textbox "Caption text" [ref=e39]:
                    - /placeholder: ""
                    - text: WWWWWWWWWWWWWWWWWWWWWWWWW
                - generic [ref=e40]:
                  - generic [ref=e41]: Position
                  - combobox "Position" [ref=e42] [cursor=pointer]:
                    - option "bottom" [selected]
                    - option "top"
              - generic [ref=e43]:
                - button "Add Caption" [ref=e44] [cursor=pointer]
                - generic [ref=e48]: Done · 100% local
            - region "Output" [ref=e49]:
              - generic [ref=e50]:
                - heading "Output" [level=2] [ref=e51]
                - link "Download scene-captioned.png" [active] [ref=e56] [cursor=pointer]:
                  - /url: blob:http://127.0.0.1:4472/2916bf6d-1910-434b-a7cb-7ffe65cdd100
              - paragraph [ref=e57]: Caption “WWWWWWWWWWWWWWWWWWWWWWWWW” added at the bottom.
              - img "Preview of scene-captioned.png" [ref=e59]
          - generic [ref=e60]:
            - paragraph [ref=e61]:
              - generic [ref=e65]: Images are decoded and encoded in your browser — no image bytes are uploaded.
            - generic [ref=e66]:
              - heading "How to use Add Caption" [level=3] [ref=e67]
              - list [ref=e68]:
                - listitem [ref=e69]: Open Add Caption and provide your input.
                - listitem [ref=e70]: Adjust any add caption options shown.
                - listitem [ref=e71]: Add Caption — the result appears instantly, entirely on your device.
    - navigation "Workspace tools" [ref=e72]:
      - generic [ref=e73]:
        - link "Scribbleminds home" [ref=e74] [cursor=pointer]:
          - /url: /app/
        - list [ref=e78]:
          - listitem [ref=e79]:
            - link "Compress" [ref=e80] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e84]:
            - link "Convert" [ref=e85] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e89]:
            - link "Organize" [ref=e90] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e97]:
            - link "Edit" [ref=e98] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e103]:
            - link "Sign" [ref=e104] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e108]:
            - link "More" [ref=e109] [cursor=pointer]:
              - /url: /app/
      - list [ref=e114]:
        - listitem [ref=e115]:
          - link "Documents" [ref=e116] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e121]:
          - link "Account" [ref=e122] [cursor=pointer]:
            - /url: /app/sign-in/
  - generic [ref=e129]:
    - button "Menu" [ref=e130]
    - button "Inspect" [ref=e136]
    - button "Audit" [ref=e140]
    - button "Settings" [ref=e148]
```

# Test source

```ts
  103 |   expect(await pixel(scene, 50, 35)).toEqual([207, 23, 23, 255]);
  104 |   expect(await pixel(bottom, 50, 35)).toEqual([207, 23, 23, 255]); // picture pixel unchanged
  105 |   expect(await pixel(bottom, 2, 112)).toEqual([17, 24, 39, 255]); // bottom bar #111827
  106 |   expect(await pixel(bottom, 60, 80)).toEqual([17, 24, 39, 255]); // first bar row
  107 |   expect(await pixel(top, 2, 2)).toEqual([17, 24, 39, 255]); // top bar #111827
  108 |   expect(await pixel(top, 50, 70)).toEqual([207, 23, 23, 255]); // picture shifted down 35 px
  109 |   expect(await whiteInBand(bottom, 80, 115)).toBeGreaterThan(50); // caption text present
  110 | 
  111 |   // Visible FAQs and structured data align 1:1 when an FAQ node is emitted.
  112 |   const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  113 |   const faqNode = jsonLd['@graph']?.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  114 |   const visibleFaqs = await page.locator('.faq-item').count();
  115 |   if (faqNode) {
  116 |     expect(faqNode.mainEntity).toHaveLength(visibleFaqs);
  117 |     expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
  118 |       await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  119 |     );
  120 |   } else {
  121 |     expect(visibleFaqs).toBe(0);
  122 |   }
  123 | 
  124 |   expect(uploads).toEqual([]);
  125 | });
  126 | 
  127 | test('add-caption fixture runs through the real controls: bottom and top bars, verified pixels, refusals', async ({ page }) => {
  128 |   test.setTimeout(90_000);
  129 |   const uploads: string[] = [];
  130 |   page.on('request', (request) => {
  131 |     if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  132 |   });
  133 | 
  134 |   await page.goto('/image-tools/add-caption/');
  135 |   await page.locator('input[type=file]').setInputFiles(fixtureScene);
  136 |   await page.getByLabel(/Caption text/).fill('Harbour');
  137 | 
  138 |   // Bottom (default): 120 × 115 PNG, dark bar, picture pixel preserved, white text in band.
  139 |   const bottom = await caption(page, 'scene-captioned.png');
  140 |   await expect(sharp(bottom).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 115 });
  141 |   expect(await pixel(bottom, 50, 35)).toEqual([207, 23, 23, 255]);
  142 |   expect(await pixel(bottom, 2, 112)).toEqual([17, 24, 39, 255]);
  143 |   expect(await pixel(bottom, 60, 80)).toEqual([17, 24, 39, 255]);
  144 |   expect(await whiteInBand(bottom, 80, 115)).toBeGreaterThan(30);
  145 |   await expect(page.locator('[data-wb-meta]')).toContainText('Caption “Harbour” added at the bottom.');
  146 | 
  147 |   // Top: same dimensions, bar first, picture shifted down by the 35 px bar.
  148 |   await page.locator('[name="position"]').selectOption('top');
  149 |   const top = await caption(page, 'scene-captioned.png');
  150 |   await expect(sharp(top).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 115 });
  151 |   expect(await pixel(top, 2, 2)).toEqual([17, 24, 39, 255]);
  152 |   expect(await pixel(top, 50, 70)).toEqual([207, 23, 23, 255]);
  153 |   expect(await whiteInBand(top, 0, 35)).toBeGreaterThan(30);
  154 |   await expect(page.locator('[data-wb-meta]')).toContainText('added at the top.');
  155 | 
  156 |   // Empty caption is refused with the published message and produces no download.
  157 |   // Reload first: the workbench keeps the previous run's download visible after a refused rerun.
  158 |   await page.goto('/image-tools/add-caption/');
  159 |   await page.locator('input[type=file]').setInputFiles(fixtureScene);
  160 |   await page.getByRole('button', { name: 'Add Caption', exact: true }).click();
  161 |   await expect(page.getByRole('alert')).toHaveText(/Enter a caption\./);
  162 |   await expect(page.getByRole('link', { name: /Download scene-captioned\.png/ })).toBeHidden();
  163 | 
  164 |   // A picture whose captioned canvas passes 40 megapixels is refused with the published message.
  165 |   await page.goto('/image-tools/add-caption/');
  166 |   const huge = await sharp({ create: { width: 10000, height: 4001, channels: 3, background: 'white' } }).png().toBuffer();
  167 |   await page.locator('input[type=file]').setInputFiles({ name: 'huge.png', mimeType: 'image/png', buffer: huge });
  168 |   await page.getByLabel(/Caption text/).fill('Harbour');
  169 |   await page.getByRole('button', { name: 'Add Caption', exact: true }).click();
  170 |   await expect(page.getByRole('alert')).toHaveText(/Image exceeds the 40-megapixel browser canvas limit\./);
  171 |   await expect(page.getByRole('link', { name: /Download .*huge.*\.png/ })).toBeHidden();
  172 | 
  173 |   expect(uploads).toEqual([]);
  174 | });
  175 | 
  176 | test('add-caption landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  177 |   for (const width of [768, 1440]) {
  178 |     await page.setViewportSize({ width, height: 900 });
  179 |     await page.goto('/image-tools/add-caption/');
  180 |     await expectPublicGuide(page);
  181 |     await expect(page.locator('.ac-steps')).toBeVisible();
  182 |     expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  183 |   }
  184 | });
  185 | 
  186 | test('app workspace for add-caption stays noindex and carries no landing guide', async ({ page }) => {
  187 |   await page.goto('/app/add-caption/');
  188 |   await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  189 |   await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  190 |   await expect(page.locator('.ac-diagram')).toHaveCount(0);
  191 | });
  192 | 
  193 | test('a long caption leaves both edges of the bar clear', async ({ page }) => {
  194 |   await page.goto('/app/add-caption/');
  195 |   await page.locator('input[type=file]').setInputFiles(fixtureScene);
  196 |   await page.getByLabel(/Caption text/).fill('W'.repeat(25));
  197 |   const png = await caption(page, 'scene-captioned.png');
  198 |   const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  199 |   let letters = 0;
  200 |   for (let y = 80; y < info.height; y++) {
  201 |     for (let x = 0; x < info.width; x++) {
  202 |       if (data[4 * (y * info.width + x)] > 50) {
> 203 |         expect(Math.min(x, info.width - x - 1)).toBeGreaterThanOrEqual(3);
      |                                                 ^ Error: expect(received).toBeGreaterThanOrEqual(expected)
  204 |         letters++;
  205 |       }
  206 |     }
  207 |   }
  208 |   expect(letters).toBeGreaterThan(30);
  209 | });
  210 | 
```