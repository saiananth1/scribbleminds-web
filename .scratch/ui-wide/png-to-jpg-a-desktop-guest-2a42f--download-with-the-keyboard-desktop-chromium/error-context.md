# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: png-to-jpg.spec.ts >> a desktop guest can reach the picker and download with the keyboard
- Location: tests/png-to-jpg.spec.ts:87:1

# Error details

```
Error: expect(locator).toBeFocused() failed

Locator:  getByRole('link', { name: 'Download JPG' })
Expected: focused
Received: inactive
Timeout:  5000ms

Call log:
  - Expect "toBeFocused" getByRole('link', { name: 'Download JPG' }) with timeout 5000ms
  - waiting for getByRole('link', { name: 'Download JPG' })
    14 × locator resolved to <a class="button" download="red-and-transparent.jpg" aria-label="Download JPG red-and-transparent.jpg" href="blob:http://127.0.0.1:4472/8a9a7d9f-67ce-43e7-bafe-ca0081d08238">Download JPG</a>
       - unexpected value "inactive"

```

```yaml
- link "Download JPG red-and-transparent.jpg":
  - /url: blob:http://127.0.0.1:4472/8a9a7d9f-67ce-43e7-bafe-ca0081d08238
  - text: Download JPG
```

# Test source

```ts
  17  |     if (!['http:', 'https:'].includes(url.protocol)) return;
  18  |     // The lazy processor may still need to load as a same-origin JavaScript module.
  19  |     const asset = url.origin === origin && request.resourceType() === 'script'
  20  |       && request.method() === 'GET' && !request.postData()
  21  |       && (/^\/_astro\/[\w.-]+\.js$/.test(url.pathname)
  22  |         || /^\/src\/tools\/[\w/.-]+\.ts$/.test(url.pathname)
  23  |         || /^\/node_modules\/\.vite\/deps\/rolldown-runtime-[\w-]+\.js$/.test(url.pathname))
  24  |       && [...url.searchParams].every(([name, value]) => (name === 'import' && !value) || (name === 't' && /^\d+$/.test(value)) || (name === 'v' && /^[a-f0-9]{8}$/.test(value)));
  25  |     if (!asset) binaryRequests.push(request.url());
  26  |   });
  27  |   page.on('websocket', (socket) => binaryRequests.push(socket.url()));
  28  | 
  29  |   const picker = page.waitForEvent('filechooser');
  30  |   await page.getByRole('button', { name: 'Choose PNG' }).click();
  31  |   await (await picker).setFiles(fixture);
  32  |   await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  33  |   await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  34  |   await expect(page.locator('[data-generic-workspace]').getByText('Transparent areas become white.', { exact: true })).toHaveCount(0);
  35  |   await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  36  |   const downloadLink = page.getByRole('link', { name: 'Download JPG' });
  37  |   await expect(page.getByRole('status')).toHaveText('Your JPG is ready to download.');
  38  |   const comparison = page.getByRole('group', { name: 'Compare images' });
  39  |   const image = page.locator('.result-image');
  40  |   const after = await image.getAttribute('src');
  41  |   await comparison.getByRole('button', { name: 'Before' }).click();
  42  |   await expect(image).not.toHaveAttribute('src', after!);
  43  |   await comparison.getByRole('button', { name: 'After' }).click();
  44  |   await expect(image).toHaveAttribute('src', after!);
  45  |   const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  46  |   expect(download.suggestedFilename()).toBe('red-and-transparent.jpg');
  47  | 
  48  |   const artifact = jpeg.decode(await readFile((await download.path())!), { useTArray: true });
  49  |   expect([artifact.width, artifact.height]).toEqual([48, 24]);
  50  |   const rgba = (x: number, y: number) => artifact.data.slice((y * artifact.width + x) * 4, (y * artifact.width + x) * 4 + 4);
  51  |   const [red, green, blue] = rgba(8, 12);
  52  |   expect(red).toBeGreaterThan(205);
  53  |   expect(green).toBeLessThan(50);
  54  |   expect(blue).toBeLessThan(50);
  55  |   expect([...rgba(40, 12)]).toEqual([255, 255, 255, 255]);
  56  |   expect(binaryRequests).toEqual([]);
  57  | });
  58  | 
  59  | test('a guest can replace an unsupported or broken file and retry', async ({ page }) => {
  60  |   await page.goto('/image-tools/png-to-jpg/');
  61  |   const choose = page.getByRole('button', { name: 'Choose PNG' });
  62  |   const run = page.getByRole('button', { name: 'Convert PNG to JPG' });
  63  | 
  64  |   let picker = page.waitForEvent('filechooser');
  65  |   await choose.click();
  66  |   await (await picker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') });
  67  |   await expect(page.getByText(/Choose PNG \(\.png\)/)).toBeVisible();
  68  |   await expect(choose).toHaveAttribute('aria-invalid', 'true');
  69  | 
  70  |   picker = page.waitForEvent('filechooser');
  71  |   await choose.click();
  72  |   await (await picker).setFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not a PNG') });
  73  |   await run.click();
  74  |   await expect(page.getByRole('alert')).toHaveText('This file could not be read as a PNG. Choose a valid PNG image and try again.');
  75  |   await expect(page.getByRole('link', { name: 'Download JPG' })).toBeHidden();
  76  |   await expect(run).toBeEnabled();
  77  | 
  78  |   picker = page.waitForEvent('filechooser');
  79  |   await page.getByRole('button', { name: 'Reset tool' }).click();
  80  |   await choose.click();
  81  |   await (await picker).setFiles(fixture);
  82  |   await run.click();
  83  |   await expect(page.getByRole('link', { name: 'Download JPG' })).toBeVisible();
  84  |   await expect(page.getByRole('alert')).toBeHidden();
  85  | });
  86  | 
  87  | test('a desktop guest can reach the picker and download with the keyboard', async ({ page, isMobile }) => {
  88  |   test.skip(isMobile, 'Uses desktop keyboard navigation.');
  89  |   await page.goto('/image-tools/png-to-jpg/');
  90  |   await expect(page.getByRole('button', { name: 'Choose PNG' })).toBeEnabled();
  91  |   await page.keyboard.press('Tab');
  92  |   await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  93  |   await page.keyboard.press('Enter');
  94  |   await page.keyboard.press('Tab');
  95  |   await expect(page.getByRole('main').getByRole('link', { name: 'Image tools', exact: true })).toBeFocused();
  96  |   await page.keyboard.press('Tab');
  97  |   await expect(page.getByRole('button', { name: 'Choose PNG' })).toBeFocused();
  98  | 
  99  |   const picker = page.waitForEvent('filechooser');
  100 |   await page.keyboard.press('Space');
  101 |   await (await picker).setFiles(fixture);
  102 |   await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  103 |   // Resize and quality options sit between the picker and the run button and stay keyboard-operable.
  104 |   await page.keyboard.press('Tab');
  105 |   await expect(page.getByLabel('Width (px)')).toBeFocused();
  106 |   await page.keyboard.press('Tab');
  107 |   await expect(page.getByLabel('Height (px)')).toBeFocused();
  108 |   await page.keyboard.press('Tab');
  109 |   await expect(page.getByLabel('JPG quality')).toBeFocused();
  110 |   await page.keyboard.press('Tab');
  111 |   await expect(page.getByRole('button', { name: 'Convert PNG to JPG' })).toBeFocused();
  112 |   await page.keyboard.press('Enter');
  113 | 
  114 |   const downloadLink = page.getByRole('link', { name: 'Download JPG' });
  115 |   await expect(downloadLink).toBeVisible();
  116 |   await page.keyboard.press('Tab');
> 117 |   await expect(downloadLink).toBeFocused();
      |                              ^ Error: expect(locator).toBeFocused() failed
  118 |   const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  119 |   expect(download.suggestedFilename()).toBe('red-and-transparent.jpg');
  120 | });
  121 | 
  122 | test('PNG to JPG rejects animation and fits an image inside both dimensions', async ({ page }) => {
  123 |   await page.setViewportSize({ width: 320, height: 640 });
  124 |   await page.goto('/image-tools/png-to-jpg/');
  125 |   await expect(page.locator('#dimensions-and-quality + p')).toContainText('both to fit inside a box');
  126 |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  127 | 
  128 |   const input = page.locator('input[type=file]');
  129 |   const apng = fileURLToPath(new URL('./fixtures/image-tools/motion-apng.png', import.meta.url));
  130 |   await input.setInputFiles(apng);
  131 |   await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  132 |   await expect(page.getByRole('alert')).toContainText('This PNG is animated.');
  133 | 
  134 |   await page.goto('/image-tools/png-to-jpg/');
  135 |   await input.setInputFiles(fixture);
  136 |   await page.getByLabel('Width (px)').fill('24');
  137 |   await page.getByLabel('Height (px)').fill('24');
  138 |   await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  139 |   const [download] = await Promise.all([
  140 |     page.waitForEvent('download'),
  141 |     page.getByRole('link', { name: 'Download JPG' }).click(),
  142 |   ]);
  143 |   const artifact = jpeg.decode(await readFile((await download.path())!), { useTArray: true });
  144 |   expect([artifact.width, artifact.height]).toEqual([24, 12]);
  145 | });
  146 | 
  147 | test('transparency fixtures stay available to tests and off the public page', async ({ page }) => {
  148 |   // Assets on disk: the synthetic PNG and the JPG this tool produced from it.
  149 |   const pngPath = fileURLToPath(new URL('./fixtures/examples/png-to-jpg/red-fringe-transparent.png', import.meta.url));
  150 |   const jpgPath = fileURLToPath(new URL('./fixtures/examples/png-to-jpg/red-fringe-on-white.jpg', import.meta.url));
  151 |   const pngBytes = await readFile(pngPath);
  152 |   const jpgBytes = await readFile(jpgPath);
  153 |   expect(pngBytes.length).toBe(200);
  154 |   expect([...pngBytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  155 |   expect(pngBytes.readUInt32BE(16)).toBe(96);
  156 |   expect(pngBytes.readUInt32BE(20)).toBe(48);
  157 |   expect(jpgBytes.length).toBe(903);
  158 |   expect([...jpgBytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  159 |   expect([...jpgBytes.slice(-2)]).toEqual([0xff, 0xd9]);
  160 |   const artifact = jpeg.decode(jpgBytes, { useTArray: true });
  161 |   expect([artifact.width, artifact.height]).toEqual([96, 48]);
  162 |   const pixel = (x: number, y: number) => [...artifact.data.slice((y * artifact.width + x) * 4, (y * artifact.width + x) * 4 + 4)];
  163 |   expect(pixel(80, 24)).toEqual([255, 255, 255, 255]);
  164 |   expect(pixel(57, 24)).toEqual([255, 137, 137, 255]);
  165 | 
  166 |   await page.goto('/image-tools/png-to-jpg/');
  167 |   await expect(page).toHaveTitle('PNG to JPG Converter — Resize and Set Quality | Scribbleminds');
  168 |   await expect(page.getByRole('heading', { level: 1, name: 'Convert PNG to JPG' })).toBeVisible();
  169 |   for (const [id, label] of [
  170 |     ['choose-the-format', 'Keep PNG, JPG or WebP?'],
  171 |     ['dimensions-and-quality', 'Dimensions & quality'],
  172 |     ['still-png-inputs', 'APNG & input limits'],
  173 |   ] as const) {
  174 |     const heading = page.locator(`#${id}`);
  175 |     await expect(heading).toBeVisible();
  176 |     await expect(heading).toHaveAttribute('tabindex', '-1');
  177 |     void label;
  178 |   }
  179 |   await expect(page.locator('.tool-section-links')).toHaveCount(0);
  180 |   await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);
  181 | });
  182 | 
  183 | test('a desktop guest can drop a PNG into the workspace', async ({ page, isMobile }) => {
  184 |   test.skip(isMobile, 'Uses desktop drag and drop.');
  185 |   await page.goto('/image-tools/png-to-jpg/');
  186 |   const bytes = [...await readFile(fixture)];
  187 |   const files = await page.evaluateHandle((data) => {
  188 |     const transfer = new DataTransfer();
  189 |     transfer.items.add(new File([new Uint8Array(data)], 'dropped.png', { type: 'image/png' }));
  190 |     return transfer;
  191 |   }, bytes);
  192 |   await page.locator('[data-drop-zone]').dispatchEvent('drop', { dataTransfer: files });
  193 |   await expect(page.locator('[data-generic-meta]')).toHaveText('dropped.png');
  194 |   await expect(page.getByText('1 file selected.')).toHaveCount(0);
  195 |   await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  196 |   await expect(page.getByRole('link', { name: 'Download JPG dropped.jpg' })).toBeVisible();
  197 | });
  198 | 
```