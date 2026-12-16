# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: csv-to-pdf-landing.spec.ts >> wide CSV header and body values stay inside all twelve columns
- Location: tests/csv-to-pdf-landing.spec.ts:292:1

# Error details

```
Error: expect(received).toMatch(expected)

Expected pattern: /^W+(…|\.\.\.)$/
Received string:  "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW"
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
        - generic [ref=e10]: Convert CSV to PDF
      - link "Sign in" [ref=e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e13]:
    - generic [ref=e14]:
      - heading "Convert CSV to PDF" [level=1] [ref=e15]
      - region "Convert CSV to PDF" [ref=e16]:
        - generic [ref=e19]:
          - generic [ref=e20]:
            - generic [ref=e21]:
              - group "Preview zoom" [ref=e23]:
                - button "Zoom out" [disabled] [ref=e24]: −
                - generic [ref=e25]: 100%
                - button "Zoom in" [disabled] [ref=e26]: +
                - button "Fit to width" [disabled] [ref=e27]: Fit
              - generic [ref=e29]:
                - strong [ref=e30]: wide.csv
                - generic [ref=e31]: Ready to process on this device.
            - paragraph [ref=e32]: wide.csv (1.1 KB)
            - button "Upload again" [ref=e34] [cursor=pointer]
          - complementary [ref=e37]:
            - heading "Convert CSV to PDF" [level=2] [ref=e38]
            - heading "Convert CSV to PDF" [level=3] [ref=e39]
            - generic [ref=e41]:
              - button "Convert CSV to PDF" [ref=e43] [cursor=pointer]
              - status [ref=e44]: Your PDF is ready to download.
              - generic:
                - alert
              - region "Your result" [ref=e45]:
                - heading "Your result" [level=2] [ref=e46]
                - paragraph [ref=e47]: Done · wide.csv · 1.1 KB → wide.pdf · 1.4 KB (+26%)
                - list [ref=e48]:
                  - listitem [ref=e49]:
                    - generic [ref=e50]: wide.pdf · 1.4 KB
                    - generic [ref=e51]:
                      - link "Download PDF wide.pdf" [active] [ref=e52] [cursor=pointer]:
                        - /url: blob:http://127.0.0.1:4472/dd3bee51-8df5-4c79-9f4c-948f0e224c07
                        - text: Download PDF
                      - button "Share privately wide.pdf" [ref=e53] [cursor=pointer]: Share privately
                - navigation "Continue in another tool" [ref=e54]:
                  - paragraph [ref=e55]: Continue in another tool
                  - list [ref=e56]:
                    - listitem [ref=e57]:
                      - link "Continue in Compress PDF" [ref=e58] [cursor=pointer]:
                        - /url: /app/compress-pdf/
                        - text: Compress PDF
                    - listitem [ref=e59]:
                      - link "Continue in Merge PDFs" [ref=e60] [cursor=pointer]:
                        - /url: /app/merge-pdf/
                        - text: Merge PDFs
                    - listitem [ref=e61]:
                      - link "Continue in Split PDF" [ref=e62] [cursor=pointer]:
                        - /url: /app/split-pdf/
                        - text: Split PDF
                    - listitem [ref=e63]:
                      - link "Continue in Protect PDF" [ref=e64] [cursor=pointer]:
                        - /url: /app/protect-pdf/
                        - text: Protect PDF
                    - listitem [ref=e65]:
                      - link "Continue in Sign PDF" [ref=e66] [cursor=pointer]:
                        - /url: /app/sign-pdf/
                        - text: Sign PDF
                - button "Start over" [ref=e68] [cursor=pointer]
              - generic [ref=e70]:
                - paragraph [ref=e71]: This tool processes files on your device.
                - list [ref=e75]:
                  - listitem [ref=e76]: Choose a UTF-8 file up to 256 KiB. The PDF can contain up to 50 pages.
                  - listitem [ref=e77]: The built-in font supports Western European text.
                  - listitem [ref=e78]: Renders up to 200 rows and 12 columns with equal column widths.
                  - listitem [ref=e79]: Long cell values are clipped to fit the table.
    - navigation "Workspace tools" [ref=e80]:
      - generic [ref=e81]:
        - link "Scribbleminds home" [ref=e82] [cursor=pointer]:
          - /url: /app/
        - list [ref=e86]:
          - listitem [ref=e87]:
            - link "Compress" [ref=e88] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e92]:
            - link "Convert" [ref=e93] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e97]:
            - link "Organize" [ref=e98] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e105]:
            - link "Edit" [ref=e106] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e111]:
            - link "Sign" [ref=e112] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e116]:
            - link "More" [ref=e117] [cursor=pointer]:
              - /url: /app/
      - list [ref=e122]:
        - listitem [ref=e123]:
          - link "Documents" [ref=e124] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e129]:
          - link "Account" [ref=e130] [cursor=pointer]:
            - /url: /app/sign-in/
  - generic [ref=e137]:
    - button "Menu" [ref=e138]
    - button "Inspect" [ref=e144]
    - button "Audit" [ref=e148]
    - button "Settings" [ref=e156]
```

# Test source

```ts
  204 |     'Priya', 'Porto', CLIPPED,
  205 |   ]);
  206 |   expect(read.pages[0].items[0].x).toBeCloseTo(40, 2);
  207 |   expect(read.pages[0].items[1].x).toBeCloseTo(220, 2);
  208 |   expect(read.pages[0].items[2].x).toBeCloseTo(400, 2);
  209 |   // The clipped remainder is not in the PDF.
  210 |   expect(read.pages[0].text).not.toContain('beyond forty eight');
  211 | 
  212 |   // Semicolon file: fixed comma only, so each line is a single cell.
  213 |   await page.goto('/pdf-tools/csv-to-pdf/');
  214 |   await chooseCsv(page, 'semi.csv', Buffer.from('name;city\nAna;Porto\n', 'utf-8'));
  215 |   const semi = await convertAndDownload(page, 'semi.pdf');
  216 |   const semiRead = await pdfjsRead(semi);
  217 |   expect(semiRead.pages[0].items.map((item) => item.str)).toEqual(['name;city', 'Ana;Porto']);
  218 | 
  219 |   // Ragged rows: widest row sets 3 columns, short row padded with empty cell.
  220 |   await page.goto('/pdf-tools/csv-to-pdf/');
  221 |   await chooseCsv(page, 'ragged.csv', Buffer.from('a,b,c\nx,y\n', 'utf-8'));
  222 |   const ragged = await convertAndDownload(page, 'ragged.pdf');
  223 |   const raggedRead = await pdfjsRead(ragged);
  224 |   expect(raggedRead.pages[0].items.map((item) => item.str)).toEqual(['a', 'b', 'c', 'x', 'y']);
  225 |   expect(raggedRead.pages[0].items[0].x).toBeCloseTo(40, 2);
  226 |   expect(raggedRead.pages[0].items[1].x).toBeCloseTo(220, 2);
  227 | 
  228 |   // Whitespace-only: refused as invalid, no download.
  229 |   await page.goto('/pdf-tools/csv-to-pdf/');
  230 |   await chooseCsv(page, 'blank.csv', Buffer.from('  \n  \n', 'utf-8'));
  231 |   await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  232 |   await expect(page.getByRole('alert')).toHaveText('Choose a nonempty, valid UTF-8 document.', { timeout: 60000 });
  233 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  234 | 
  235 |   // 13 columns in the widest row: refused as invalid, no download.
  236 |   await page.goto('/pdf-tools/csv-to-pdf/');
  237 |   const wide = `${Array.from({ length: 13 }, (_, i) => `c${i}`).join(',')}\nx,y\n`;
  238 |   await chooseCsv(page, 'wide.csv', Buffer.from(wide, 'utf-8'));
  239 |   await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  240 |   await expect(page.getByRole('alert')).toHaveText('Choose a nonempty, valid UTF-8 document.', { timeout: 60000 });
  241 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  242 | 
  243 |   // Unsupported character: whole file refused, no download.
  244 |   await page.goto('/pdf-tools/csv-to-pdf/');
  245 |   await chooseCsv(page, 'emoji.csv', Buffer.from('name,note\nAna,ok 🚀\n', 'utf-8'));
  246 |   await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  247 |   await expect(page.getByRole('alert')).toHaveText('The document contains characters outside the supported Western European font.', { timeout: 60000 });
  248 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  249 | 
  250 |   // Quoted line break: parses as one cell, then refused as unsupported character.
  251 |   await page.goto('/pdf-tools/csv-to-pdf/');
  252 |   await chooseCsv(page, 'break.csv', Buffer.from('"line1\nline2",x\ny,z\n', 'utf-8'));
  253 |   await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  254 |   await expect(page.getByRole('alert')).toHaveText('The document contains characters outside the supported Western European font.', { timeout: 60000 });
  255 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  256 | 
  257 |   // 201 non-empty rows: refused with the pages wording, no download.
  258 |   await page.goto('/pdf-tools/csv-to-pdf/');
  259 |   const many = ['h1,h2', ...Array.from({ length: 200 }, (_, i) => `r${i},v`)].join('\n') + '\n';
  260 |   await chooseCsv(page, 'many.csv', Buffer.from(many, 'utf-8'));
  261 |   await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  262 |   await expect(page.getByRole('alert')).toHaveText('This document would exceed 50 PDF pages. Split it into smaller files.', { timeout: 60000 });
  263 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  264 | 
  265 |   // Over 256 KiB: stopped when chosen, before conversion; no workspace run.
  266 |   await page.goto('/pdf-tools/csv-to-pdf/');
  267 |   const oversize = Buffer.from(`h\n${'a'.repeat(262144)}\n`, 'utf-8');
  268 |   expect(oversize.length).toBeGreaterThan(262144);
  269 |   await chooseCsv(page, 'oversize.csv', oversize);
  270 |   await expect(page.locator('[data-group-error]')).toContainText('exceeds 256 KB. Choose a smaller file.');
  271 |   await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  272 | 
  273 |   expect(uploads).toEqual([]);
  274 | });
  275 | 
  276 | test('csv-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  277 |   for (const width of [768, 1440]) {
  278 |     await page.setViewportSize({ width, height: 900 });
  279 |     await page.goto('/pdf-tools/csv-to-pdf/');
  280 |     await expectPublicGuide(page);
  281 |     expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  282 |   }
  283 | });
  284 | 
  285 | test('app workspace for csv-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  286 |   await page.goto('/app/csv-to-pdf/');
  287 |   await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  288 |   await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  289 |   await expect(page.locator('.cv-guide')).toHaveCount(0);
  290 | });
  291 | 
  292 | test('wide CSV header and body values stay inside all twelve columns', async ({ page }) => {
  293 |   await page.goto('/app/csv-to-pdf/');
  294 |   const row = Array(12).fill('W'.repeat(48)).join(',');
  295 |   await chooseCsv(page, 'wide.csv', Buffer.from(row + '\n' + row));
  296 |   const bytes = await convertAndDownload(page, 'wide.pdf');
  297 |   const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  298 |   try {
  299 |     const sheet = await (await task.promise).getPage(1);
  300 |     const content = await sheet.getTextContent();
  301 |     const cells = content.items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
  302 |     expect(cells).toHaveLength(24);
  303 |     cells.forEach((cell, index) => {
> 304 |       expect(cell.str).toMatch(/^W+(…|\.\.\.)$/);
      |                        ^ Error: expect(received).toMatch(expected)
  305 |       expect(cell.transform[4] + cell.width).toBeLessThanOrEqual(36 + (index % 12 + 1) * 45 - 3.9);
  306 |     });
  307 |   } finally {
  308 |     await task.destroy();
  309 |   }
  310 | });
  311 | 
```