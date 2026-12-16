# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ui-smallpdf-layout.spec.ts >> tool pages keep the picker first and match visible copy to structured data
- Location: tests/ui-smallpdf-layout.spec.ts:369:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "before"
Received: "missing"
```

# Page snapshot

```yaml
- generic [active] [ref=f2e1]:
  - link "Skip to main content" [ref=f2e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=f2e3]:
    - generic [ref=f2e4]:
      - generic [ref=f2e5]:
        - link "Scribbleminds" [ref=f2e6] [cursor=pointer]:
          - /url: /
        - group [ref=f2e10]:
          - generic "Tools" [ref=f2e11] [cursor=pointer]
        - navigation "Main navigation" [ref=f2e20]:
          - link "PDF tools" [ref=f2e21] [cursor=pointer]:
            - /url: /pdf-tools/
          - link "Image tools" [ref=f2e22] [cursor=pointer]:
            - /url: /image-tools/
          - link "Guides" [ref=f2e23] [cursor=pointer]:
            - /url: /guides/
      - generic [ref=f2e24]:
        - link "Shared files" [ref=f2e25] [cursor=pointer]:
          - /url: /shared-files/
        - link "Sign in" [ref=f2e28] [cursor=pointer]:
          - /url: /sign-in/
  - main [ref=f2e29]:
    - generic [ref=f2e30]:
      - generic [ref=f2e31]:
        - link "PDF tools" [ref=f2e32] [cursor=pointer]:
          - /url: /pdf-tools/
        - heading "Compress PDF" [level=1] [ref=f2e37]
      - region "Compress PDF" [ref=f2e38]:
        - generic [ref=f2e39]:
          - group "Supported files and limits" [ref=f2e40]:
            - group "PDF file" [ref=f2e42]:
              - generic [ref=f2e44]:
                - button "Choose PDF" [ref=f2e46] [cursor=pointer]
                - generic [ref=f2e49]: or drag files here
              - paragraph
          - generic [ref=f2e50]:
            - region "Which compression level should I use?" [ref=f2e51]:
              - heading "Which compression level should I use?" [level=2] [ref=f2e52]
              - paragraph [ref=f2e53]: Keep text searchable in reports and forms, or shrink scanned pages to fit an upload limit.
              - generic [ref=f2e54]:
                - article [ref=f2e55]:
                  - generic [ref=f2e70]:
                    - heading "Basic" [level=3] [ref=f2e71]
                    - paragraph [ref=f2e72]: Keep selectable text and sharp graphics in reports and forms.
                - article [ref=f2e73]:
                  - generic [ref=f2e86]:
                    - heading "Moderate" [level=3] [ref=f2e87]
                    - paragraph [ref=f2e88]: Start here for scans. Each page becomes an image without searchable text.
                - article [ref=f2e89]:
                  - generic [ref=f2e103]:
                    - heading "Strong" [level=3] [ref=f2e104]
                    - paragraph [ref=f2e105]: Try this if Moderate is still too big. Fine print may look softer.
            - generic [ref=f2e106]:
              - region "How to compress a PDF" [ref=f2e107]:
                - heading "How to compress a PDF" [level=2] [ref=f2e108]
                - list [ref=f2e109]:
                  - listitem [ref=f2e110]:
                    - generic [aria-hidden] [ref=f2e111]: "1"
                    - generic [ref=f2e112]: Choose an unlocked PDF up to 10 MB and 100 pages.
                  - listitem [ref=f2e113]:
                    - generic [aria-hidden] [ref=f2e114]: "2"
                    - generic [ref=f2e115]: Pick a compression level, check the estimate and select Compress PDF.
                  - listitem [ref=f2e116]:
                    - generic [aria-hidden] [ref=f2e117]: "3"
                    - generic [ref=f2e118]: Download the PDF and check the file size and fine print.
                - figure "After you choose a PDF" [ref=f2e119]:
                  - img "Compression strength settings with Basic selected above Moderate and Strong." [ref=f2e122]
              - region "What happens to the fine print?" [ref=f2e123]:
                - heading "What happens to the fine print?" [level=2] [ref=f2e124]
                - paragraph [ref=f2e125]: Basic preserves the sharp edges of digital text. Moderate and Strong turn letters into pixels. Zoom in to check small numbers and footnotes before sending.
                - generic [aria-hidden] [ref=f2e126]:
                  - generic [ref=f2e127]: Basic
                  - generic [ref=f2e131]: Moderate & Strong
                - group [ref=f2e136]:
                  - generic "Technical details and limits" [ref=f2e137] [cursor=pointer]
              - region "Preparing a PDF for upload?" [ref=f2e140]:
                - heading "Preparing a PDF for upload?" [level=2] [ref=f2e141]
                - paragraph [ref=f2e142]: If the PDF still exceeds the limit, remove extra pages or split it into smaller files.
                - list [ref=f2e143]:
                  - listitem [ref=f2e144]:
                    - link [ref=f2e145] [cursor=pointer]:
                      - /url: /pdf-tools/delete-pdf-pages/
                      - generic [ref=f2e147]:
                        - strong [ref=f2e148]: Delete PDF Pages
                        - text: Remove blank or unwanted pages.
                  - listitem [ref=f2e151]:
                    - link [ref=f2e152] [cursor=pointer]:
                      - /url: /pdf-tools/split-pdf/
                      - generic [ref=f2e154]:
                        - strong [ref=f2e155]: Split PDF
                        - text: Send sections as separate files.
                  - listitem [ref=f2e158]:
                    - link [ref=f2e159] [cursor=pointer]:
                      - /url: /pdf-tools/unlock-pdf/
                      - generic [ref=f2e161]:
                        - strong [ref=f2e162]: Unlock PDF
                        - text: Use your password before compressing.
              - region "Compress PDF FAQs" [ref=f2e165]:
                - heading "Compress PDF FAQs" [level=2] [ref=f2e166]
                - generic [ref=f2e167]:
                  - group [ref=f2e168]:
                    - generic "Can I compress to a specific size, such as 500 KB?" [ref=f2e169] [cursor=pointer]
                    - paragraph [ref=f2e173]: You can’t set an exact size. Check the finished file against your limit. If it’s still too large, choose “Try another compress option” to change levels without selecting the file again.
                  - group [ref=f2e174]:
                    - generic "Why did my PDF get bigger after compression?" [ref=f2e175] [cursor=pointer]
                  - group [ref=f2e178]:
                    - generic "Will the page size change?" [ref=f2e179] [cursor=pointer]
                  - group [ref=f2e182]:
                    - generic "Can I compress a password-protected PDF?" [ref=f2e183] [cursor=pointer]
                  - group [ref=f2e186]:
                    - generic "Does Compress PDF upload the document?" [ref=f2e187] [cursor=pointer]
              - region "More PDF guides" [ref=f2e190]:
                - heading "More PDF guides" [level=2] [ref=f2e191]
                - list [ref=f2e192]:
                  - listitem [ref=f2e193]:
                    - link "How to meet a PDF upload limit" [ref=f2e194] [cursor=pointer]:
                      - /url: /guides/compress-pdf-for-portal-limits/
                  - listitem [ref=f2e200]:
                    - link "Turn phone photos and scans into one PDF" [ref=f2e201] [cursor=pointer]:
                      - /url: /guides/combine-scans-and-photos-into-one-pdf/
              - link "Back to tool" [ref=f2e207] [cursor=pointer]:
                - /url: "#tool-start"
  - contentinfo [ref=f2e210]:
    - generic [ref=f2e211]:
      - generic [ref=f2e212]:
        - link "Scribbleminds" [ref=f2e213] [cursor=pointer]:
          - /url: /
        - paragraph [ref=f2e217]: Tools for working with files, images, and data in your browser.
        - link "Open app workspace" [ref=f2e218] [cursor=pointer]:
          - /url: /app/
      - generic [ref=f2e221]:
        - generic [ref=f2e222]:
          - heading "PDF tools" [level=2] [ref=f2e223]
          - list [ref=f2e224]:
            - listitem [ref=f2e225]:
              - link "All PDF tools" [ref=f2e226] [cursor=pointer]:
                - /url: /pdf-tools/
            - listitem [ref=f2e227]:
              - link "PDF Converter" [ref=f2e228] [cursor=pointer]:
                - /url: /pdf-tools/pdf-converter/
            - listitem [ref=f2e229]:
              - link "Compress PDF" [ref=f2e230] [cursor=pointer]:
                - /url: /pdf-tools/compress-pdf/
            - listitem [ref=f2e231]:
              - link "Merge PDFs" [ref=f2e232] [cursor=pointer]:
                - /url: /pdf-tools/merge-pdf/
            - listitem [ref=f2e233]:
              - link "Split PDF" [ref=f2e234] [cursor=pointer]:
                - /url: /pdf-tools/split-pdf/
        - generic [ref=f2e235]:
          - heading "Images & docs" [level=2] [ref=f2e236]
          - list [ref=f2e237]:
            - listitem [ref=f2e238]:
              - link "All Image tools" [ref=f2e239] [cursor=pointer]:
                - /url: /image-tools/
            - listitem [ref=f2e240]:
              - link "PNG to JPG" [ref=f2e241] [cursor=pointer]:
                - /url: /image-tools/png-to-jpg/
            - listitem [ref=f2e242]:
              - link "HEIC to JPG" [ref=f2e243] [cursor=pointer]:
                - /url: /image-tools/heic-to-jpg/
            - listitem [ref=f2e244]:
              - link "Compress Image" [ref=f2e245] [cursor=pointer]:
                - /url: /image-tools/compress-image/
            - listitem [ref=f2e246]:
              - link "TXT to PDF" [ref=f2e247] [cursor=pointer]:
                - /url: /pdf-tools/txt-to-pdf/
        - generic [ref=f2e248]:
          - heading "Guides" [level=2] [ref=f2e249]
          - list [ref=f2e250]:
            - listitem [ref=f2e251]:
              - link "All Guides" [ref=f2e252] [cursor=pointer]:
                - /url: /guides/
            - listitem [ref=f2e253]:
              - link "Portal Upload Limits" [ref=f2e254] [cursor=pointer]:
                - /url: /guides/compress-pdf-for-portal-limits/
            - listitem [ref=f2e255]:
              - link "HEIC vs JPG vs PNG" [ref=f2e256] [cursor=pointer]:
                - /url: /guides/heic-vs-jpg-vs-png-when-to-convert/
            - listitem [ref=f2e257]:
              - link "Scan Photos to PDF" [ref=f2e258] [cursor=pointer]:
                - /url: /guides/combine-scans-and-photos-into-one-pdf/
        - generic [ref=f2e259]:
          - heading "Workspace" [level=2] [ref=f2e260]
          - list [ref=f2e261]:
            - listitem [ref=f2e262]:
              - link "Shared files" [ref=f2e263] [cursor=pointer]:
                - /url: /shared-files/
            - listitem [ref=f2e264]:
              - link "Sign in" [ref=f2e265] [cursor=pointer]:
                - /url: /sign-in/
            - listitem [ref=f2e266]:
              - link "Private Sharing Guide" [ref=f2e267] [cursor=pointer]:
                - /url: /guides/protect-and-share-sensitive-pdfs-privately/
    - generic [ref=f2e268]:
      - heading "Browse by category" [level=2] [ref=f2e269]
      - navigation "Footer navigation" [ref=f2e270]:
        - link "PDF tools" [ref=f2e271] [cursor=pointer]:
          - /url: /pdf-tools/
        - link "Image tools" [ref=f2e272] [cursor=pointer]:
          - /url: /image-tools/
        - link "File & Archive tools" [ref=f2e273] [cursor=pointer]:
          - /url: /files-tools/
        - link "Security & Privacy tools" [ref=f2e274] [cursor=pointer]:
          - /url: /security-tools/
        - link "Text tools" [ref=f2e275] [cursor=pointer]:
          - /url: /text-tools/
        - link "Data tools" [ref=f2e276] [cursor=pointer]:
          - /url: /data-tools/
        - link "Developer tools" [ref=f2e277] [cursor=pointer]:
          - /url: /developer-tools/
        - link "Utilities & Calculators" [ref=f2e278] [cursor=pointer]:
          - /url: /utilities-tools/
        - link "Design & CSS tools" [ref=f2e279] [cursor=pointer]:
          - /url: /design-tools/
        - link "Business & Finance tools" [ref=f2e280] [cursor=pointer]:
          - /url: /business-tools/
        - link "Social & Creator tools" [ref=f2e281] [cursor=pointer]:
          - /url: /social-tools/
        - link "Audio & Video tools" [ref=f2e282] [cursor=pointer]:
          - /url: /media-tools/
        - link "Career & Résumé tools" [ref=f2e283] [cursor=pointer]:
          - /url: /career-tools/
      - paragraph [ref=f2e284]: © 2026 Scribbleminds
```

# Test source

```ts
  283 |       img.addEventListener('error', r, { once: true });
  284 |       // Verify every asset, including icons the browser defers until scrolling.
  285 |       img.loading = 'eager';
  286 |     }));
  287 |     await Promise.all((imgs as HTMLImageElement[]).map(wait));
  288 |     return (imgs as HTMLImageElement[])
  289 |       .filter((img) => !img.complete || img.naturalWidth === 0)
  290 |       .map((img) => img.getAttribute('src'));
  291 |   });
  292 |   expect(brokenIcons).toEqual([]);
  293 |   if (isMobile) {
  294 |     await expect(page.locator('.workspace-rail')).toBeHidden();
  295 |     await page.getByLabel('Workspace menu').click();
  296 |     const navigation = page.getByRole('navigation', { name: 'Workspace navigation' });
  297 |     await navigation.getByRole('link', { name: 'Documents' }).click();
  298 |     await expect(page).toHaveURL(/\/app\/documents\/$/);
  299 |     await page.waitForLoadState('load');
  300 |     await expect(page.getByRole('heading', { name: 'Shared files', level: 1 })).toBeVisible();
  301 |     await page.getByLabel('Workspace menu').click();
  302 |     await expect(navigation.getByRole('link', { name: 'Documents' })).toHaveAttribute('aria-current', 'page');
  303 |     await page.getByLabel('Workspace menu').press('Escape');
  304 |     await expect(navigation).toBeHidden();
  305 |     await page.goto('/app/');
  306 |   } else {
  307 |     const rail = page.locator('.workspace-rail');
  308 |     await expect(rail).toBeVisible();
  309 |     expect((await rail.boundingBox())!.y).toBe(0);
  310 |   }
  311 |   await page.locator('.app-grid').getByRole('link', { name: 'Merge PDFs', exact: true }).click();
  312 |   await expect(page).toHaveURL(/\/app\/merge-pdf\/$/);
  313 |   await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  314 |   await expect(page.locator('body')).toHaveClass(/app-shell/);
  315 |   await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  316 |   await expect(page.locator('body')).toHaveClass(/app-empty/);
  317 |   await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  318 |   await expect(page.locator('.site-footer')).toBeHidden();
  319 |   await expect(page.locator('.site-header .app-header-title')).toHaveText('Merge PDFs');
  320 |   await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  321 | 
  322 |   const firstPdf = await PDFDocument.create();
  323 |   firstPdf.addPage([200, 200]);
  324 |   const secondPdf = await PDFDocument.create();
  325 |   secondPdf.addPage([200, 200]);
  326 |   const mergePicker = page.waitForEvent('filechooser');
  327 |   await page.getByRole('button', { name: 'Choose PDFs' }).click();
  328 |   await (await mergePicker).setFiles([
  329 |     { name: 'one.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await firstPdf.save()) },
  330 |     { name: 'two.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await secondPdf.save()) },
  331 |   ]);
  332 |   await expect(page.locator('body')).not.toHaveClass(/app-empty/);
  333 |   await expect(page.locator('.site-header').getByRole('button', { name: 'Reset tool' })).toBeVisible();
  334 |   await expect(page.getByRole('button', { name: 'Add more files' })).toBeVisible();
  335 |   await page.getByRole('button', { name: 'Reset tool' }).click();
  336 |   await expect(page.locator('body')).toHaveClass(/app-empty/);
  337 |   await expect(page.getByRole('button', { name: 'Choose PDFs' })).toBeVisible();
  338 | 
  339 |   if (!isMobile) {
  340 |     await page.locator('.workspace-rail').getByRole('link', { name: 'Compress' }).click();
  341 |     await expect(page).toHaveURL(/\/app\/compress-pdf\/$/);
  342 |     await expect(page.locator('.site-header .app-header-title')).toHaveText('Compress PDF');
  343 |     await expect(page.locator('body')).toHaveClass(/app-empty/);
  344 | 
  345 |     await page.locator('.workspace-rail').getByRole('link', { name: 'Documents' }).click();
  346 |     await expect(page).toHaveURL(/\/app\/documents\/$/);
  347 |     await expect(page.locator('.site-header .app-header-title')).toHaveText('Documents');
  348 |     await expect(page.locator('.workspace-rail')).toBeVisible();
  349 |     await expect(page.locator('.workspace-rail').getByRole('link', { name: 'Documents' })).toHaveAttribute('aria-current', 'page');
  350 |     await expect(page.locator('.site-footer')).toBeHidden();
  351 |     await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
  352 |     await expect(page).toHaveURL(/\/app\/sign-in\/\?next=%2Fapp%2Fdocuments%2F$/);
  353 |     await expect(page.locator('.site-header .app-header-title')).toHaveText('Sign in');
  354 |     await expect(page.locator('.workspace-rail')).toBeVisible();
  355 |     await expect(page.locator('.workspace-rail').getByRole('link', { name: 'Account' })).toHaveAttribute('aria-current', 'page');
  356 |     await expect(page.locator('.site-footer')).toBeHidden();
  357 | 
  358 |     await page.locator('.workspace-rail').getByRole('link', { name: 'Scribbleminds home' }).click();
  359 |     await expect(page).toHaveURL(/\/app\/$/);
  360 |   }
  361 | });
  362 | test('tool page options move into the workspace screen after upload', async ({ page }) => {
  363 |   await page.goto('/image-tools/compress-image/');
  364 |   await page.locator('input[type=file]').setInputFiles(pngFixture);
  365 |   await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  366 |   await expect(page.locator('[data-generic-workspace] [data-option] input').first()).toBeVisible();
  367 | });
  368 | 
  369 | test('tool pages keep the picker first and match visible copy to structured data', async ({ page, isMobile }) => {
  370 |   for (const path of ['/pdf-tools/pdf-converter/', '/pdf-tools/merge-pdf/', '/pdf-tools/compress-pdf/', '/pdf-tools/split-pdf/', '/pdf-tools/pdf-to-jpg/', '/image-tools/png-to-jpg/', '/image-tools/compress-image/']) {
  371 |     await page.goto(path);
  372 |     const heading = page.getByRole('heading', { level: 1 });
  373 |     await expect(heading).toBeVisible();
  374 |     await expect(page.locator('.trust-list')).toHaveCount(0);
  375 |     // Keep controls and validation beside the picker, before the reading section.
  376 |     const panelPosition = await page.evaluate(() => {
  377 |       const marketing = document.querySelector('.tool-marketing-stack');
  378 |       const panel = document.querySelector('.tool-workflow-panel, .pdf-drawer.tool-workflow-panel');
  379 |       if (!marketing || !panel) return 'missing';
  380 |       return (marketing.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 ? 'after' : 'before';
  381 |     });
  382 |     const expectedPosition = path === '/pdf-tools/pdf-converter/' ? 'missing' : 'before';
> 383 |     expect(panelPosition).toBe(expectedPosition);
      |                           ^ Error: expect(received).toBe(expected) // Object.is equality
  384 |     const optionsBeforeMarketing = await page.evaluate(() => {
  385 |       const options = document.querySelector('.tool-hero-options');
  386 |       const marketing = document.querySelector('.tool-marketing-stack');
  387 |       if (!options || !marketing) return true;
  388 |       return (options.compareDocumentPosition(marketing) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  389 |     });
  390 |     expect(optionsBeforeMarketing).toBe(true);
  391 |     await expect(page.locator('.tool-guide-content > section').first()).toBeVisible();
  392 |     await expect(page.locator('.tool-section-links')).toHaveCount(0);
  393 |     await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);
  394 |     await expect(page.locator('.faq-item').first()).toBeVisible();
  395 |     // Only Compress PDF includes these follow-up links in its guide.
  396 |     if (path === '/pdf-tools/compress-pdf/') {
  397 |       await expect(page.locator('.tool-guide-content .tool-links a')).toHaveCount(3);
  398 |       await expect(page.locator('.tool-guide-content .guides a')).toHaveCount(2);
  399 |     }
  400 |     await expect(page.locator('.guides-section')).toHaveCount(0);
  401 |     await expect(page.locator('.related-section')).toHaveCount(0);
  402 |     await expect(page.locator('.tool-directory')).toHaveCount(0);
  403 | 
  404 |     const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  405 |     const [tool, faq] = jsonLd['@graph'];
  406 |     expect(tool).toMatchObject({
  407 |       '@type': 'WebApplication',
  408 |       name: await heading.innerText(),
  409 |       description: await page.locator('.sub-lead').innerText(),
  410 |       url: await page.locator('link[rel="canonical"]').getAttribute('href'),
  411 |       offers: { '@type': 'Offer', price: 0 },
  412 |     });
  413 |     expect(faq['@type']).toBe('FAQPage');
  414 |     expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
  415 |       await page.locator('.faq-item summary').allTextContents().then((values) => values.map((value) => value.trim())),
  416 |     );
  417 |     expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
  418 |       await page.locator('.faq-answer p').allTextContents(),
  419 |     );
  420 |   }
  421 | 
  422 |   // Test FAQ accordion toggle + desktop Tools mega-menu
  423 |   await page.goto('/pdf-tools/pdf-converter/');
  424 |   const secondFaq = page.locator('.faq-item').nth(1);
  425 |   await expect(secondFaq).not.toHaveAttribute('open', '');
  426 |   await secondFaq.locator('summary').click();
  427 |   await expect(secondFaq).toHaveAttribute('open', '');
  428 | 
  429 |   if (!isMobile) {
  430 |     const toolsTrigger = page.locator('[data-tools-menu] > summary');
  431 |     await toolsTrigger.click();
  432 |     await expect(page.locator('[data-tools-menu]')).toHaveAttribute('open', '');
  433 |     await page.keyboard.press('Escape');
  434 |     await expect(page.locator('[data-tools-menu]')).not.toHaveAttribute('open', '');
  435 |   }
  436 | });
  437 | 
  438 | test('tool landing pages omit On this page nav while footer anchor returns to tool', async ({ page, isMobile }) => {
  439 |   await page.setViewportSize({ width: isMobile ? 320 : 1280, height: 720 });
  440 |   await page.goto('/image-tools/jpg-to-png/');
  441 |   const guide = page.locator('.tool-guide-content');
  442 |   await expect(page.locator('.tool-section-links')).toHaveCount(0);
  443 |   await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);
  444 |   await expect(page.locator('#faq-title')).toHaveAttribute('tabindex', '-1');
  445 |   await guide.getByRole('link', { name: 'Back to tool', exact: true }).last().press('Enter');
  446 |   await expect(page).toHaveURL(/#tool-start$/);
  447 |   await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  448 |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(isMobile ? 320 : 1280);
  449 | });
  450 | 
  451 | test('merge and compression landing pages explain their actual outputs', async ({ page }) => {
  452 |   await page.setViewportSize({ width: 320, height: 720 });
  453 | 
  454 |   await page.goto('/pdf-tools/merge-pdf/');
  455 |   await expect(page).toHaveTitle('Merge PDFs in the Order You Choose | Scribbleminds');
  456 |   await expect(page.locator('#merge-order-title').locator('..')).toContainText('merged.pdf');
  457 |   await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);
  458 |   await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  459 | 
  460 |   await page.goto('/pdf-tools/compress-pdf/');
  461 |   await expect(page).toHaveTitle('Compress PDF — Compare Three Compression Levels | Scribbleminds');
  462 |   const levels = page.locator('#choose-level').locator('..').getByRole('article');
  463 |   await expect(levels.filter({ has: page.getByRole('heading', { name: 'Basic', exact: true }) })).toContainText(/selectable text/i);
  464 |   await expect(levels.filter({ has: page.getByRole('heading', { name: 'Moderate', exact: true }) })).toContainText('without searchable text');
  465 |   await expect(levels.filter({ has: page.getByRole('heading', { name: 'Strong', exact: true }) })).toContainText('Fine print');
  466 |   await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  467 |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  468 | 
  469 |   for (const slug of ['merge-pdf', 'compress-pdf']) {
  470 |     await page.goto(`/app/${slug}/`);
  471 |     await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  472 |     await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  473 |   }
  474 | });
  475 | 
  476 | test('text workbench guidance matches its available controls', async ({ page }) => {
  477 |   await page.goto('/text-tools/word-count/');
  478 |   const main = page.getByRole('main');
  479 |   await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
  480 |   await expect(main.getByRole('button', { name: 'Try sample' })).toHaveCount(0);
  481 |   await expect(main.locator('.howto-steps > li').first()).toBeVisible();
  482 |   await expect(main).not.toContainText('Optional Recipient-Only Sharing');
  483 |   await expect(main).not.toContainText('click Share privately');
```