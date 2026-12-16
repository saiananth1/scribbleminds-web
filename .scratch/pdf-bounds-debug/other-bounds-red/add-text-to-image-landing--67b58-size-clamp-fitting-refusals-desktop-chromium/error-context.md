# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: add-text-to-image-landing.spec.ts >> add-text-to-image fixture runs through the real controls: placement, outline, size clamp, fitting, refusals
- Location: tests/add-text-to-image-landing.spec.ts:152:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 0
Received: 66
```

# Page snapshot

```yaml
- generic [ref=f4e1]:
  - link "Skip to main content" [ref=f4e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=f4e3]:
    - generic [ref=f4e4]:
      - generic [ref=f4e5]:
        - button "Reset tool" [ref=f4e6] [cursor=pointer]
        - generic [ref=f4e10]: Add Text To Image
      - link "Sign in" [ref=f4e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=f4e13]:
    - region "Add Text To Image" [ref=f4e15]:
      - generic [ref=f4e16]:
        - heading "Add Text To Image" [level=2] [ref=f4e17]
        - generic [ref=f4e18]:
          - region "Input controls" [ref=f4e19]:
            - generic [ref=f4e20]:
              - heading "Input" [level=2] [ref=f4e21]
              - button "Clear" [ref=f4e26] [cursor=pointer]
            - generic [ref=f4e27]:
              - generic [ref=f4e28]:
                - generic [ref=f4e29]: Choose file(s)
                - generic [ref=f4e30]:
                  - generic [ref=f4e31] [cursor=pointer]: Choose file
                  - button "Choose file(s) Choose file" [ref=f4e34]
                  - paragraph [ref=f4e35]: scene.png (361 B)
              - generic [ref=f4e36]:
                - generic [ref=f4e37]: Text
                - textbox "Text" [ref=f4e38]:
                  - /placeholder: ""
                  - text: Harbour lights at dawn over the quiet bay
              - generic [ref=f4e39]:
                - generic [ref=f4e40]: Size
                - spinbutton "Size" [ref=f4e41]: "6"
              - generic [ref=f4e42]:
                - generic [ref=f4e43]: Position
                - combobox "Position" [ref=f4e44] [cursor=pointer]:
                  - option "bottom-center" [selected]
                  - option "top-center"
                  - option "bottom-left"
                  - option "bottom-right"
                  - option "center"
              - generic [ref=f4e45]:
                - generic [ref=f4e46]: Color
                - textbox "Color" [ref=f4e47] [cursor=pointer]: "#ffffff"
              - generic [ref=f4e49] [cursor=pointer]:
                - checkbox "Draw outline" [checked] [ref=f4e50]
                - generic [ref=f4e51]: Draw outline
            - generic [ref=f4e52]:
              - button "Add Text To Image" [ref=f4e53] [cursor=pointer]
              - generic [ref=f4e57]: Done · 100% local
          - region "Output" [ref=f4e58]:
            - generic [ref=f4e59]:
              - heading "Output" [level=2] [ref=f4e60]
              - link "Download scene-text.png" [active] [ref=f4e65] [cursor=pointer]:
                - /url: blob:http://127.0.0.1:4472/33ccc750-951b-487d-a430-b3b758bf1cf9
            - paragraph [ref=f4e66]: Text placed (bottom-center).
            - img "Preview of scene-text.png" [ref=f4e68]
    - navigation "Workspace tools" [ref=f4e69]:
      - generic [ref=f4e70]:
        - link "Scribbleminds home" [ref=f4e71] [cursor=pointer]:
          - /url: /app/
        - list [ref=f4e75]:
          - listitem [ref=f4e76]:
            - link "Compress" [ref=f4e77] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=f4e81]:
            - link "Convert" [ref=f4e82] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=f4e86]:
            - link "Organize" [ref=f4e87] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=f4e94]:
            - link "Edit" [ref=f4e95] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=f4e100]:
            - link "Sign" [ref=f4e101] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=f4e105]:
            - link "More" [ref=f4e106] [cursor=pointer]:
              - /url: /app/
      - list [ref=f4e111]:
        - listitem [ref=f4e112]:
          - link "Documents" [ref=f4e113] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=f4e118]:
          - link "Account" [ref=f4e119] [cursor=pointer]:
            - /url: /app/sign-in/
  - generic [ref=f4e126]:
    - button "Menu" [ref=f4e127]
    - button "Inspect" [ref=f4e133]
    - button "Audit" [ref=f4e137]
    - button "Settings" [ref=f4e145]
```

# Test source

```ts
  115 |   await expect(failures).toContainText('Choose an image first.');
  116 |   await expect(failures).toContainText('40-megapixel browser canvas limit');
  117 | 
  118 |   // Probe fixtures match the quoted worked example (geometry, preserved pixels, outline).
  119 |   const scene = await readFile(fixtureScene);
  120 |   const bottom = await readFile(fixtureBottom);
  121 |   const top = await readFile(fixtureTop);
  122 |   const noOutline = await readFile(fixtureNoOutline);
  123 |   await expect(sharp(scene).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  124 |   await expect(sharp(bottom).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  125 |   expect(await pixel(scene, 50, 35)).toEqual([207, 23, 23, 255]);
  126 |   expect(await pixel(bottom, 50, 35)).toEqual([207, 23, 23, 255]); // picture pixel above the text band
  127 |   expect(await pixel(bottom, 2, 2)).toEqual([233, 236, 239, 255]); // far corner unchanged
  128 |   expect((await bandCounts(scene, 55, 80)).dark).toBe(0); // source band has no dark pixels
  129 |   expect((await bandCounts(bottom, 55, 80)).white).toBeGreaterThan(20); // white glyphs at bottom
  130 |   expect((await bandCounts(bottom, 55, 80)).dark).toBeGreaterThan(50); // outline stroke present
  131 |   expect((await bandCounts(bottom, 0, 25)).white).toBe(0); // nothing landed at the top
  132 |   expect((await bandCounts(top, 0, 25)).white).toBeGreaterThan(20); // top-center variant
  133 |   expect((await bandCounts(noOutline, 55, 80)).white).toBeGreaterThan(20);
  134 |   expect((await bandCounts(noOutline, 55, 80)).dark).toBe(0); // outline off: no stroke pixels
  135 | 
  136 |   // Visible FAQs and structured data align 1:1 when an FAQ node is emitted.
  137 |   const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  138 |   const faqNode = jsonLd['@graph']?.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  139 |   const visibleFaqs = await page.locator('.faq-item').count();
  140 |   if (faqNode) {
  141 |     expect(faqNode.mainEntity).toHaveLength(visibleFaqs);
  142 |     expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
  143 |       await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  144 |     );
  145 |   } else {
  146 |     expect(visibleFaqs).toBe(0);
  147 |   }
  148 | 
  149 |   expect(uploads).toEqual([]);
  150 | });
  151 | 
  152 | test('add-text-to-image fixture runs through the real controls: placement, outline, size clamp, fitting, refusals', async ({ page }) => {
  153 |   test.setTimeout(300_000);
  154 |   const uploads: string[] = [];
  155 |   page.on('request', (request) => {
  156 |     if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  157 |   });
  158 | 
  159 |   // Defaults at the registry values: Text empty, Size 6, Color #ffffff, bottom-center, outline on.
  160 |   await runAtDefaults(page);
  161 |   await expect(page.locator('[name="size"]')).toHaveValue('6');
  162 |   await expect(page.locator('[name="color"]')).toHaveValue('#ffffff');
  163 |   await expect(page.locator('[name="position"]')).toHaveValue('bottom-center');
  164 |   await expect(page.locator('[name="outline"]')).toBeChecked();
  165 | 
  166 |   // Bottom-center (the worked example): same 120 × 80 size, white glyphs + dark outline in the
  167 |   // bottom band only, picture pixels outside the band unchanged.
  168 |   const bottom = await addText(page, 'scene-text.png');
  169 |   await expect(sharp(bottom).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  170 |   expect(await pixel(bottom, 50, 35)).toEqual([207, 23, 23, 255]);
  171 |   expect(await pixel(bottom, 2, 2)).toEqual([233, 236, 239, 255]);
  172 |   expect((await bandCounts(bottom, 55, 80)).white).toBeGreaterThan(20);
  173 |   expect((await bandCounts(bottom, 55, 80)).dark).toBeGreaterThan(30);
  174 |   expect((await bandCounts(bottom, 0, 25)).white).toBe(0);
  175 |   await expect(page.locator('[data-wb-meta]')).toContainText('Text placed (bottom-center).');
  176 |   const defaultWhite = (await bandCounts(bottom, 55, 80)).white;
  177 | 
  178 |   // Outline off: same white glyphs, but the stroke pixels are gone — the band has no dark pixels.
  179 |   await runAtDefaults(page);
  180 |   await page.locator('[name="outline"]').uncheck();
  181 |   const plain = await addText(page, 'scene-text.png');
  182 |   expect((await bandCounts(plain, 55, 80)).white).toBeGreaterThan(20);
  183 |   expect((await bandCounts(plain, 55, 80)).dark).toBe(0);
  184 | 
  185 |   // Top-center: the glyphs move to the top band and leave the bottom band empty.
  186 |   await runAtDefaults(page);
  187 |   await page.locator('[name="position"]').selectOption('top-center');
  188 |   const top = await addText(page, 'scene-text.png');
  189 |   await expect(sharp(top).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  190 |   expect((await bandCounts(top, 0, 25)).white).toBeGreaterThan(20);
  191 |   expect((await bandCounts(top, 0, 25)).dark).toBeGreaterThan(30);
  192 |   expect((await bandCounts(top, 55, 80)).white).toBe(0);
  193 |   await expect(page.locator('[data-wb-meta]')).toContainText('Text placed (top-center).');
  194 | 
  195 |   // Size 30 on this 80 px tall picture: fontPx 24 (the clamp ceiling), so far more glyph pixels
  196 |   // land in the bottom band than at the default 12 px floor.
  197 |   await runAtDefaults(page);
  198 |   await page.locator('[name="size"]').fill('30');
  199 |   const big = await addText(page, 'scene-text.png');
  200 |   expect((await bandCounts(big, 55, 80)).white).toBeGreaterThan(defaultWhite);
  201 | 
  202 |   // A long line fits in the bottom band with both edges of the image untouched.
  203 |   await runAtDefaults(page, 'Harbour lights at dawn over the quiet bay');
  204 |   const long = await addText(page, 'scene-text.png');
  205 |   await expect(sharp(long).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  206 |   const { data, info } = await sharp(long).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  207 |   const src = await sharp(await readFile(fixtureScene)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  208 |   let edgeChanged = 0;
  209 |   for (let y = 55; y < 80; y++) {
  210 |     for (const x of [0, 1, 2, info.width - 3, info.width - 2, info.width - 1]) {
  211 |       const o = (y * info.width + x) * 4;
  212 |       if (data[o] !== src.data[o] || data[o + 1] !== src.data[o + 1] || data[o + 2] !== src.data[o + 2]) edgeChanged++;
  213 |     }
  214 |   }
> 215 |   expect(edgeChanged).toBe(0);
      |                       ^ Error: expect(received).toBe(expected) // Object.is equality
  216 |   expect((await bandCounts(long, 55, 80)).dark).toBeGreaterThan(10);
  217 | 
  218 |   // Empty text is refused with the published message and produces no download.
  219 |   // Reload first: the workbench keeps the previous run's download visible after a refused rerun.
  220 |   await page.goto('/image-tools/add-text-to-image/');
  221 |   await page.locator('input[type=file]').setInputFiles(fixtureScene);
  222 |   await page.locator('[data-wb-run]').click();
  223 |   await expect(page.getByRole('alert')).toHaveText(/Enter text to place on the image\./);
  224 |   await expect(page.getByRole('link', { name: /Download .*\.png/ })).toHaveCount(0);
  225 | 
  226 |   // Running with no file selected cannot be triggered from the landing stage:
  227 |   // the run button stays hidden until a file is chosen, so the processor's
  228 |   // "Choose an image first." guard is unreachable here (guide quotes it from code).
  229 | 
  230 |   // (The >40MP canvas refusal is code-verified in makeCanvas but not live-tested
  231 |   // here: decoding a >40MP picture in a headless browser is the slow path this
  232 |   // suite avoids. The guide states the cap from code.)
  233 | 
  234 |   // A non-image named .png is refused by the decoder, not annotated.
  235 |   await page.goto('/image-tools/add-text-to-image/');
  236 |   await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  237 |   await page.locator('[name="text"]').fill('Harbour');
  238 |   await page.locator('[data-wb-run]').click();
  239 |   await expect(page.getByRole('alert')).toBeVisible();
  240 |   await expect(page.getByRole('alert')).toHaveText(/createImageBitmap|could not be decoded/i);
  241 |   await expect(page.getByRole('link', { name: /Download .*\.png/ })).toHaveCount(0);
  242 | 
  243 |   expect(uploads).toEqual([]);
  244 | });
  245 | 
  246 | test('add-text-to-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  247 |   for (const width of [768, 1440]) {
  248 |     await page.setViewportSize({ width, height: 900 });
  249 |     await page.goto('/image-tools/add-text-to-image/');
  250 |     await expectPublicGuide(page);
  251 |     await expect(page.locator('.at-steps')).toBeVisible();
  252 |     expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  253 |   }
  254 | });
  255 | 
  256 | test('app workspace for add-text-to-image stays noindex and carries no landing guide', async ({ page }) => {
  257 |   await page.goto('/app/add-text-to-image/');
  258 |   await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  259 |   await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  260 |   await expect(page.locator('.at-diagram')).toHaveCount(0);
  261 | });
  262 | 
```