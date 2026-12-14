import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import jpeg from 'jpeg-js';

const fixture = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url));

test('a guest downloads a JPEG with the original dimensions and a white background', async ({ page }) => {
  const binaryRequests: string[] = [];
  await page.goto('/image-tools/png-to-jpg/');
  await expect(page).toHaveTitle('PNG to JPG Converter — Resize and Set Quality | Scribbleminds');

  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    // The lazy processor may still need to load as a same-origin JavaScript module.
    const asset = url.origin === origin && request.resourceType() === 'script'
      && request.method() === 'GET' && !request.postData()
      && (/^\/_astro\/[\w.-]+\.js$/.test(url.pathname)
        || /^\/src\/tools\/[\w/.-]+\.ts$/.test(url.pathname)
        || /^\/node_modules\/\.vite\/deps\/rolldown-runtime-[\w-]+\.js$/.test(url.pathname))
      && [...url.searchParams].every(([name, value]) => (name === 'import' && !value) || (name === 't' && /^\d+$/.test(value)) || (name === 'v' && /^[a-f0-9]{8}$/.test(value)));
    if (!asset) binaryRequests.push(request.url());
  });
  page.on('websocket', (socket) => binaryRequests.push(socket.url()));

  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PNG' }).click();
  await (await picker).setFiles(fixture);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.getByText('This tool processes files on your device.')).toBeVisible();
  await expect(page.getByText('Transparent areas become white.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  const downloadLink = page.getByRole('link', { name: 'Download JPG' });
  await expect(page.getByRole('status')).toHaveText('Your JPG is ready to download.');
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  expect(download.suggestedFilename()).toBe('red-and-transparent.jpg');

  const artifact = jpeg.decode(await readFile((await download.path())!), { useTArray: true });
  expect([artifact.width, artifact.height]).toEqual([48, 24]);
  const rgba = (x: number, y: number) => artifact.data.slice((y * artifact.width + x) * 4, (y * artifact.width + x) * 4 + 4);
  const [red, green, blue] = rgba(8, 12);
  expect(red).toBeGreaterThan(205);
  expect(green).toBeLessThan(50);
  expect(blue).toBeLessThan(50);
  expect([...rgba(40, 12)]).toEqual([255, 255, 255, 255]);
  expect(binaryRequests).toEqual([]);
});

test('a guest can replace an unsupported or broken file and retry', async ({ page }) => {
  await page.goto('/image-tools/png-to-jpg/');
  const choose = page.getByRole('button', { name: 'Choose PNG' });
  const run = page.getByRole('button', { name: 'Convert PNG to JPG' });

  let picker = page.waitForEvent('filechooser');
  await choose.click();
  await (await picker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') });
  await expect(page.getByText(/Choose PNG \(\.png\)/)).toBeVisible();
  await expect(choose).toHaveAttribute('aria-invalid', 'true');

  picker = page.waitForEvent('filechooser');
  await choose.click();
  await (await picker).setFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not a PNG') });
  await run.click();
  await expect(page.getByRole('alert')).toHaveText('This file could not be read as a PNG. Choose a valid PNG image and try again.');
  await expect(page.getByRole('link', { name: 'Download JPG' })).toBeHidden();
  await expect(run).toBeEnabled();

  picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await choose.click();
  await (await picker).setFiles(fixture);
  await run.click();
  await expect(page.getByRole('link', { name: 'Download JPG' })).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('a desktop guest can reach the picker and download with the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Uses desktop keyboard navigation.');
  await page.goto('/image-tools/png-to-jpg/');
  await expect(page.getByRole('button', { name: 'Choose PNG' })).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('main').getByRole('link', { name: 'Image tools', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Choose PNG' })).toBeFocused();

  const picker = page.waitForEvent('filechooser');
  await page.keyboard.press('Space');
  await (await picker).setFiles(fixture);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  // Resize and quality options sit between the picker and the run button and stay keyboard-operable.
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Width (px)')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Height (px)')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('JPG quality')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Convert PNG to JPG' })).toBeFocused();
  await page.keyboard.press('Enter');

  const downloadLink = page.getByRole('link', { name: 'Download JPG' });
  await expect(downloadLink).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(downloadLink).toBeFocused();
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  expect(download.suggestedFilename()).toBe('red-and-transparent.jpg');
});

test('PNG to JPG rejects animation and fits the documented example inside both dimensions', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/image-tools/png-to-jpg/');
  const sizing = page.getByRole('region', { name: /bounding box/ });
  await expect(sizing).toContainText('48 × 24 px in, 24 × 12 px out');
  await expect(sizing).toContainText('24 ÷ 48 = ×0.5');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  const input = page.locator('input[type=file]');
  const apng = fileURLToPath(new URL('./fixtures/image-tools/motion-apng.png', import.meta.url));
  await input.setInputFiles(apng);
  await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  await expect(page.getByRole('alert')).toContainText('This PNG is animated.');

  await page.goto('/image-tools/png-to-jpg/');
  await input.setInputFiles(fixture);
  await page.getByLabel('Width (px)').fill('24');
  await page.getByLabel('Height (px)').fill('24');
  await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Download JPG' }).click(),
  ]);
  const artifact = jpeg.decode(await readFile((await download.path())!), { useTArray: true });
  expect([artifact.width, artifact.height]).toEqual([24, 12]);
});

test('the published example pair is the tool output: checkerboard PNG beside its white JPG', async ({ page }) => {
  // Assets on disk: the synthetic PNG and the JPG this tool produced from it.
  const pngPath = fileURLToPath(new URL('../public/examples/png-to-jpg/red-fringe-transparent.png', import.meta.url));
  const jpgPath = fileURLToPath(new URL('../public/examples/png-to-jpg/red-fringe-on-white.jpg', import.meta.url));
  const pngBytes = await readFile(pngPath);
  const jpgBytes = await readFile(jpgPath);
  expect(pngBytes.length).toBe(200);
  expect([...pngBytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(pngBytes.readUInt32BE(16)).toBe(96);
  expect(pngBytes.readUInt32BE(20)).toBe(48);
  expect(jpgBytes.length).toBe(903);
  expect([...jpgBytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  expect([...jpgBytes.slice(-2)]).toEqual([0xff, 0xd9]);
  const artifact = jpeg.decode(jpgBytes, { useTArray: true });
  expect([artifact.width, artifact.height]).toEqual([96, 48]);
  const pixel = (x: number, y: number) => [...artifact.data.slice((y * artifact.width + x) * 4, (y * artifact.width + x) * 4 + 4)];
  expect(pixel(80, 24)).toEqual([255, 255, 255, 255]);
  expect(pixel(57, 24)).toEqual([255, 137, 137, 255]);

  await page.goto('/image-tools/png-to-jpg/');
  await expect(page).toHaveTitle('PNG to JPG Converter — Resize and Set Quality | Scribbleminds');
  await expect(page.getByRole('heading', { level: 1, name: 'Convert PNG to JPG' })).toBeVisible();
  for (const [id, label] of [
    ['white-already-decided', 'Transparency becomes white'],
    ['choose-the-format', 'Keep PNG, JPG or WebP?'],
    ['dimensions-and-quality', 'Dimensions & quality'],
    ['still-png-inputs', 'APNG & input limits'],
  ] as const) {
    const heading = page.locator(`#${id}`);
    await expect(heading).toBeVisible();
    await expect(heading).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }
  const source = page.getByRole('img', { name: /Synthetic PNG/ });
  const result = page.getByRole('img', { name: /corresponding JPG/ });
  await expect(source).toHaveAttribute('src', '/examples/png-to-jpg/red-fringe-transparent.png');
  await expect(result).toHaveAttribute('src', '/examples/png-to-jpg/red-fringe-on-white.jpg');
  await expect.poll(() => source.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(96);
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(96);
  await expect(page.getByRole('link', { name: 'Download the synthetic PNG (200 bytes)' })).toHaveAttribute('href', '/examples/png-to-jpg/red-fringe-transparent.png');
  await expect(page.getByRole('link', { name: 'Download its JPG from this tool (903 bytes)' })).toHaveAttribute('href', '/examples/png-to-jpg/red-fringe-on-white.jpg');
  await expect(page.getByText(/903.bytes at the default quality 92/)).toBeVisible();
});

test('a desktop guest can drop a PNG into the workspace', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Uses desktop drag and drop.');
  await page.goto('/image-tools/png-to-jpg/');
  const bytes = [...await readFile(fixture)];
  const files = await page.evaluateHandle((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(data)], 'dropped.png', { type: 'image/png' }));
    return transfer;
  }, bytes);
  await page.locator('[data-drop-zone]').dispatchEvent('drop', { dataTransfer: files });
  await expect(page.getByRole('status')).toHaveText('1 file selected.');
  await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  await expect(page.getByRole('link', { name: 'Download JPG dropped.jpg' })).toBeVisible();
});
