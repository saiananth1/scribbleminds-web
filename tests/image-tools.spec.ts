import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const fixture = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url));

async function downloadImage(page: Page, action: string, filename: string) {
  await page.getByRole('button', { name: action, exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('PNG to WebP exports a real image with its alpha and dimensions intact', async ({ page }) => {
  await page.goto('/image-tools/png-to-webp/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  const bytes = await downloadImage(page, 'Convert PNG to WebP', 'red-and-transparent.webp');
  expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
  const image = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/webp' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    return [canvas.width, canvas.height, context.getImageData(40, 12, 1, 1).data[3]];
  }, [...bytes]);
  expect(image).toEqual([48, 24, 0]);
});

test('compression respects the actual byte ceiling and reports an unreachable limit', async ({ page }) => {
  await page.goto('/image-tools/compress-image/');
  await expect(page.getByRole('heading', { name: 'Compress image', level: 1 })).toBeVisible({ timeout: 2000 });
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByLabel('Maximum bytes').fill('750');
  const bytes = await downloadImage(page, 'Compress image', 'red-and-transparent-compress.jpg');
  expect(bytes.length).toBeLessThanOrEqual(750);
  expect(bytes.subarray(0, 3)).toEqual(Buffer.from([255, 216, 255]));

  await page.getByLabel('Maximum bytes').fill('10');
  await page.getByRole('button', { name: 'Compress image' }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not reach this byte ceiling/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

const fixtures = (name: string) => fileURLToPath(new URL(`./fixtures/image-tools/${name}`, import.meta.url));
const scenario = {
  jpg: ['JPG', 'rgb.jpg', false],
  png: ['PNG', 'red-and-transparent.png', true],
  webp: ['WebP', 'rgba.webp', true],
  avif: ['AVIF', 'rgba.avif', true],
  gif: ['GIF', 'rgba.gif', true],
  tiff: ['TIFF', 'rgba.tiff', true],
  heic: ['HEIC', 'still.heic', false],
  svg: ['SVG', 'local.svg', true],
  psd: ['PSD', 'layers.psd', true],
  dng: ['DNG', 'bayer.dng', false],
  bmp: ['BMP', 'red-and-transparent.bmp', false],
  ico: ['ICO', 'red-and-transparent.ico', true],
  tga: ['TGA', 'red-and-transparent.tga', true],
} as const;
const destination = { jpg: 'jpeg', png: 'png', webp: 'webp', avif: 'heif', gif: 'gif', tiff: 'tiff' } as const;
type Destination = keyof typeof destination;
const destinations: Destination[] = ['jpg', 'png', 'webp', 'avif', 'gif', 'tiff'];

for (const [source, [label, sourceName, alpha]] of Object.entries(scenario)) {
  for (const target of destinations) {
    if (source === target || (source === 'png' && target === 'jpg')) continue;
    test(`${source} to ${target} downloads the expected format, dimensions and color`, async ({ page }) => {
      const title = `Convert ${label} to ${scenario[target][0]}`;
      await page.goto(`/image-tools/${source}-to-${target}/`);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible({ timeout: 2000 });
      await page.locator('input[type=file]').setInputFiles(source === 'png' ? fixture : fixtures(sourceName));
      const bytes = await downloadImage(page, title, sourceName.replace(/\.[^.]+$/, `.${target}`));
      const metadata = await sharp(bytes).metadata();
      expect(metadata.format).toBe(destination[target]);
      if (target === 'avif') expect(metadata.compression).toBe('av1');
      const width = source === 'dng' ? 96 : 48;
      const height = source === 'dng' ? 64 : 24;
      expect([metadata.width, metadata.height]).toEqual([width, height]);
      const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer();
      const red = (width * 12 + 8) * 4;
      expect(pixels[red]).toBeGreaterThan(pixels[red + 1] + 55);
      expect(pixels[red]).toBeGreaterThan(pixels[red + 2] + 55);
      if (alpha) {
        const right = (width * 12 + 40) * 4;
        if (target === 'jpg') expect([...pixels.subarray(right, right + 4)]).toEqual([255, 255, 255, 255]);
        else expect(pixels[right + 3]).toBe(0);
      }
    });
  }
}

for (const order of ['smallest-first', 'largest-first'] as const) {
  test(`ICO with the largest entry ${order === 'smallest-first' ? 'last' : 'first'} exports the 48x48 entry`, async ({ page }) => {
    for (const target of destinations) {
      const title = `Convert ICO to ${scenario[target][0]}`;
      await page.goto(`/image-tools/ico-to-${target}/`);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible({ timeout: 2000 });
      await page.locator('input[type=file]').setInputFiles(fixtures(`multi-size-${order}.ico`));
      const bytes = await downloadImage(page, title, `multi-size-${order}.${target}`);
      const metadata = await sharp(bytes).metadata();
      expect(metadata.format).toBe(destination[target]);
      expect([metadata.width, metadata.height]).toEqual([48, 48]);
      const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer();
      const red = (48 * 12 + 8) * 4;
      expect(pixels[red]).toBeGreaterThan(pixels[red + 1] + 55);
      expect(pixels[red]).toBeGreaterThan(pixels[red + 2] + 55);
      const right = (48 * 12 + 40) * 4;
      if (target === 'jpg') expect([...pixels.subarray(right, right + 4)]).toEqual([255, 255, 255, 255]);
      else expect(pixels[right + 3]).toBe(0);
    }
  });
}

test('ICO largest entry also applies on the app route', async ({ page }) => {
  await page.goto('/app/ico-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtures('multi-size-smallest-first.ico'));
  const bytes = await downloadImage(page, 'Convert ICO to PNG', 'multi-size-smallest-first.png');
  expect(await sharp(bytes).metadata()).toMatchObject({ format: 'png', width: 48, height: 48 });
  const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer();
  expect(pixels[(48 * 12 + 40) * 4 + 3]).toBe(0);
});

test('GIF and WebP keep frame timing, looping and transparent disposal when converted', async ({ page }) => {
  for (const [source, target, name, loop] of [
    ['gif', 'webp', 'motion', 3],
    ['webp', 'gif', 'motion', 3],
    ['gif', 'webp', 'motion-once', 1],
  ] as const) {
    const title = `Convert ${scenario[source][0]} to ${scenario[target][0]}`;
    await page.goto(`/image-tools/${source}-to-${target}/`);
    await page.locator('input[type=file]').setInputFiles(fixtures(`${name}.${source}`));
    const bytes = await downloadImage(page, title, `${name}.${target}`);
    const metadata = await sharp(bytes, { animated: true }).metadata();
    expect([metadata.width, metadata.pageHeight, metadata.pages]).toEqual([48, 24, 3]);
    expect(metadata.delay).toEqual([70, 140, 230]);
    expect(metadata.loop).toBe(loop);
    const pixels = await sharp(bytes, { animated: true }).ensureAlpha().raw().toBuffer();
    expect(pixels[(48 * 7 + 3) * 4 + 3]).toBe(255);
    expect(pixels[(48 * (7 + 24) + 3) * 4 + 3]).toBe(0);
    expect(pixels[(48 * (7 + 24) + 20) * 4 + 3]).toBe(255);
    expect(pixels[(48 * (7 + 2 * 24) + 20) * 4 + 3]).toBe(0);
  }
});

test('conversion applies EXIF orientation and exports the first TIFF page', async ({ page }) => {
  await page.goto('/image-tools/jpg-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtures('oriented.jpg'));
  const oriented = await downloadImage(page, 'Convert JPG to PNG', 'oriented.png');
  expect(await sharp(oriented).metadata()).toMatchObject({ width: 24, height: 48 });
  const rotated = await sharp(oriented).ensureAlpha().raw().toBuffer();
  expect(rotated[96 * 6 + 8 * 4]).toBeGreaterThan(170);
  expect(rotated[96 * 6 + 8 * 4 + 1]).toBeLessThan(100);
  expect([...rotated.subarray(96 * 40 + 8 * 4, 96 * 40 + 8 * 4 + 4)]).toEqual([255, 255, 255, 255]);

  await page.goto('/image-tools/tiff-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtures('two-pages.tiff'));
  const first = await downloadImage(page, 'Convert TIFF to PNG', 'two-pages.png');
  expect(await sharp(first).metadata()).toMatchObject({ width: 12, height: 8 });
  expect([...((await sharp(first).ensureAlpha().raw().toBuffer()).subarray(0, 4))]).toEqual([10, 190, 40, 255]);
});

test('file selection, processing and SVG retry make no file upload or external resource request', async ({ page, baseURL }) => {
  await page.goto('/image-tools/svg-to-png/');
  const unexpected: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const appAsset = url.pathname === '/sw.js'
      || (/^\/(?:_astro|src\/tools|node_modules)\//.test(url.pathname) && /\.(?:ts|m?js|wasm)$/.test(url.pathname));
    const builds = new URL(baseURL!).origin === url.origin
      && appAsset
      && [...url.searchParams].every(([key, value]) => ['', '1', 'module'].includes(value)
        || ((key === 'v' || key === 't') && /^[a-f0-9]+$/.test(value)));
    if (!builds || request.method() !== 'GET' || request.postDataBuffer()) unexpected.push(request.url());
  });
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><bad>'),
  });
  await page.getByRole('button', { name: 'Convert SVG to PNG' }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read/);
  await page.locator('input[type=file]').setInputFiles(fixtures('local.svg'));
  await downloadImage(page, 'Convert SVG to PNG', 'local.png');
  expect(unexpected).toEqual([]);
});

test('a broken or mislabeled image gives a retry and animated PNG is disclosed and rejected', async ({ page }) => {
  await page.goto('/image-tools/png-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'wrong.png', mimeType: 'image/png', buffer: await readFile(fixtures('rgb.jpg')) });
  await page.getByRole('button', { name: 'Convert PNG to WebP' }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read/);
  await page.locator('input[type=file]').setInputFiles(fixtures('motion-apng.png'));
  await page.getByRole('button', { name: 'Convert PNG to WebP' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Image sequences in these formats are unsupported/);
  await page.locator('input[type=file]').setInputFiles(fixture);
  await downloadImage(page, 'Convert PNG to WebP', 'red-and-transparent.webp');
});

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

test('resize supports exact dimensions, proportional fit and a percentage for every bulk download', async ({ page }) => {
  await page.goto('/image-tools/resize-image/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByLabel('Width (px)').fill('20');
  await page.getByLabel('Height (px)').fill('20');
  const fit = await downloadImage(page, 'Resize image', 'red-and-transparent-resize.png');
  expect(await sharp(fit).metadata()).toMatchObject({ width: 20, height: 10 });
  await page.getByLabel('Resize method').selectOption('exact');
  const exact = await downloadImage(page, 'Resize image', 'red-and-transparent-resize.png');
  expect(await sharp(exact).metadata()).toMatchObject({ width: 20, height: 20 });

  await page.goto('/image-tools/bulk-resize-images/');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose images' }).click();
  await (await picker).setFiles([fixture, fixtures('scene.png')]);
  await page.getByLabel('Resize method').selectOption('scale');
  await page.getByLabel('Scale (%)').fill('25');
  await page.getByRole('button', { name: 'Bulk resize images' }).click();
  for (const [filename, width, height] of [['red-and-transparent-resize.png', 12, 6], ['scene-resize.png', 30, 20]] as const) {
    const link = page.getByRole('link', { name: `Download image ${filename}` });
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(await sharp(await readFile((await download.path())!)).metadata()).toMatchObject({ width, height });
  }
});

test('crop, rotate, flip and upscale affect the downloaded image geometry', async ({ page }) => {
  await page.goto('/image-tools/crop-image/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await expect(page.getByRole('img', { name: 'Preview of the original image' })).toBeVisible();
  await page.getByLabel('Left edge (%)').fill('50');
  await page.getByLabel('Area height (%)').fill('100');
  let bytes = await downloadImage(page, 'Crop image', 'red-and-transparent-crop.png');
  expect(await sharp(bytes).metadata()).toMatchObject({ width: 24, height: 24 });
  expect((await pixel(bytes, 8, 6))[3]).toBe(0);

  await page.goto('/image-tools/rotate-image/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  bytes = await downloadImage(page, 'Rotate image', 'red-and-transparent-rotate.png');
  expect(await sharp(bytes).metadata()).toMatchObject({ width: 24, height: 48 });
  expect((await pixel(bytes, 8, 8))[3]).toBe(255);
  expect((await pixel(bytes, 8, 40))[3]).toBe(0);

  await page.goto('/image-tools/flip-image/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  bytes = await downloadImage(page, 'Flip image', 'red-and-transparent-flip.png');
  expect((await pixel(bytes, 8, 8))[3]).toBe(0);
  expect((await pixel(bytes, 40, 8))[3]).toBe(255);

  await page.goto('/image-tools/upscale-image/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByLabel('Enlargement').selectOption('3');
  bytes = await downloadImage(page, 'Upscale image', 'red-and-transparent-upscale.png');
  expect(await sharp(bytes).metadata()).toMatchObject({ width: 144, height: 72 });
  expect((await pixel(bytes, 24, 24))[3]).toBe(255);
  expect((await pixel(bytes, 120, 24))[3]).toBe(0);
});

test('photo controls and watermark text change the downloaded pixels', async ({ page }) => {
  await page.goto('/image-tools/photo-editor/');
  await page.locator('input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Saturation (%)').fill('0');
  await page.getByLabel('Caption text').fill('Scribbleminds');
  const edit = await downloadImage(page, 'Edit photo', 'scene-photo.png');
  const [red, green, blue] = await pixel(edit, 50, 35);
  expect(red).toBe(green);
  expect(red).toBe(blue);

  await page.goto('/image-tools/watermark-image/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Watermark text').fill('Scribbleminds');
  await page.getByLabel('Watermark opacity (%)').fill('100');
  await page.getByLabel('Text placement').selectOption('center');
  const watermarked = await downloadImage(page, 'Watermark image', 'scene-watermark.png');
  const original = await readFile(fixtures('scene.png'));
  expect(await pixel(watermarked, 10, 10)).toEqual(await pixel(original, 10, 10));
  const originalRow = await sharp(original).extract({ left: 15, top: 25, width: 90, height: 30 }).ensureAlpha().raw().toBuffer();
  const markedRow = await sharp(watermarked).extract({ left: 15, top: 25, width: 90, height: 30 }).ensureAlpha().raw().toBuffer();
  expect(markedRow).not.toEqual(originalRow);
});

test('face blur changes the chosen area and background removal exports genuine transparency', async ({ page }) => {
  const original = await readFile(fixtures('scene.png'));
  await page.goto('/image-tools/blur-faces/');
  await page.locator('input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Left edge (%)', { exact: true }).fill('25');
  await page.getByLabel('Top edge (%)', { exact: true }).fill('20');
  const blurred = await downloadImage(page, 'Blur faces', 'scene-blur.png');
  expect(await pixel(blurred, 100, 65)).toEqual(await pixel(original, 100, 65));
  expect(await pixel(blurred, 50, 35)).not.toEqual(await pixel(original, 50, 35));
  expect(await sharp(blurred).metadata()).toMatchObject({ width: 120, height: 80 });

  await page.goto('/image-tools/remove-image-background/');
  await page.locator('input[type=file]').setInputFiles(fixtures('scene.png'));
  const transparent = await downloadImage(page, 'Remove image background', 'scene-background.png');
  expect(await sharp(transparent).metadata()).toMatchObject({ width: 120, height: 80, hasAlpha: true });
  expect((await pixel(transparent, 8, 8))[3]).toBe(0);
  expect(await pixel(transparent, 50, 35)).toEqual(await pixel(original, 50, 35));
  await expect(page.getByRole('img', { name: 'Preview of the finished image' })).toBeVisible();
});

test('face blur covers every included area in one download and skips excluded areas', async ({ page }) => {
  const original = await readFile(fixtures('scene.png'));
  await page.goto('/image-tools/blur-faces/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Include second area').check();
  const blurred = await downloadImage(page, 'Blur faces', 'scene-blur.png');
  expect(await sharp(blurred).metadata()).toMatchObject({ width: 120, height: 80 });
  expect(await pixel(blurred, 50, 35)).not.toEqual(await pixel(original, 50, 35));
  expect(await pixel(blurred, 100, 65)).not.toEqual(await pixel(original, 100, 65));
  expect(await pixel(blurred, 90, 10)).toEqual(await pixel(original, 90, 10));
});

test('an unchecked extra blur area stays sharp and an oversized extra area is rejected', async ({ page }) => {
  const original = await readFile(fixtures('scene.png'));
  await page.goto('/image-tools/blur-faces/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  const blurred = await downloadImage(page, 'Blur faces', 'scene-blur.png');
  expect(await pixel(blurred, 100, 65)).toEqual(await pixel(original, 100, 65));
  expect(await pixel(blurred, 50, 35)).not.toEqual(await pixel(original, 50, 35));

  await page.getByLabel('Include second area').check();
  await page.getByLabel('Second area left edge (%)').fill('80');
  await page.getByLabel('Second area width (%)').fill('50');
  await page.getByRole('button', { name: 'Blur faces' }).click();
  await expect(page.getByRole('alert')).toHaveText(/must fit within the image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('logo watermark stamps the chosen corner in one run', async ({ page }) => {
  const original = await readFile(fixtures('scene.png'));
  await page.goto('/image-tools/watermark-image/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.locator('[data-group="logo"] input[type=file]').setInputFiles(fixture);
  await page.getByLabel('Watermark type').selectOption('logo');
  await page.getByLabel('Logo corner').selectOption('top-left');
  await page.getByLabel('Watermark opacity (%)').fill('100');
  const stamped = await downloadImage(page, 'Watermark image', 'scene-watermark.png');
  expect(await sharp(stamped).metadata()).toMatchObject({ width: 120, height: 80 });
  expect(await pixel(stamped, 8, 6)).not.toEqual(await pixel(original, 8, 6));
  expect(await pixel(stamped, 110, 70)).toEqual(await pixel(original, 110, 70));
});

test('logo watermark mode needs a logo file and text mode still works', async ({ page }) => {
  await page.goto('/image-tools/watermark-image/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Watermark type').selectOption('logo');
  await page.getByRole('button', { name: 'Watermark image' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Check the image settings/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  await page.getByLabel('Watermark type').selectOption('text');
  await page.getByLabel('Watermark text').fill('Scribbleminds');
  const watermarked = await downloadImage(page, 'Watermark image', 'scene-watermark.png');
  expect(await sharp(watermarked).metadata()).toMatchObject({ width: 120, height: 80 });
});

test('editing upgrades reflow at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/image-tools/blur-faces/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await expect(page.getByLabel('Include second area')).toBeVisible();
  await expect(page.getByLabel('Include third area')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto('/image-tools/watermark-image/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Watermark type').selectOption('logo');
  await expect(page.getByLabel('Logo corner')).toBeVisible();
  await expect(page.getByLabel('Logo size (%)')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('multi-face blur and logo watermark also run on the app routes', async ({ page }) => {
  const original = await readFile(fixtures('scene.png'));
  await page.goto('/app/blur-faces/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Include third area').check();
  const blurred = await downloadImage(page, 'Blur faces', 'scene-blur.png');
  expect(await sharp(blurred).metadata()).toMatchObject({ width: 120, height: 80 });
  expect(await pixel(blurred, 50, 35)).not.toEqual(await pixel(original, 50, 35));

  await page.goto('/app/watermark-image/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.locator('[data-group="logo"] input[type=file]').setInputFiles(fixture);
  await page.getByLabel('Watermark type').selectOption('logo');
  const stamped = await downloadImage(page, 'Watermark image', 'scene-watermark.png');
  expect(await sharp(stamped).metadata()).toMatchObject({ width: 120, height: 80 });
  expect(await pixel(stamped, 10, 10)).toEqual(await pixel(original, 10, 10));
  expect(await pixel(stamped, 96, 68)).not.toEqual(await pixel(original, 96, 68));
});

test('crop selection and export controls reflow at 320 px', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/image-tools/crop-image/');
  const picker = page.waitForEvent('filechooser');
  if (isMobile) await page.getByRole('button', { name: 'Choose image' }).tap();
  else await page.getByRole('button', { name: 'Choose image' }).click();
  await (await picker).setFiles(fixtures('scene.png'));
  const preview = page.getByRole('img', { name: 'Preview of the original image' });
  await expect(preview).toBeVisible();
  const bounds = (await preview.boundingBox())!;
  if (isMobile) await preview.tap({ position: { x: bounds.width * 0.6, y: bounds.height * 0.6 } });
  else await preview.click({ position: { x: bounds.width * 0.6, y: bounds.height * 0.6 } });
  await expect(page.getByLabel('Left edge (%)')).toHaveValue('35');
  await downloadImage(page, 'Crop image', 'scene-crop.png');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

for (const target of ['jpg', 'png'] as const) {
  test(`a full-size Canon CR2 develops into a downloadable ${target.toUpperCase()}`, async ({ page }) => {
    const title = `Convert CR2 to ${target.toUpperCase()}`;
    await page.goto(`/image-tools/cr2-to-${target}/`);
    await page.locator('input[type=file]').setInputFiles(fixtures('canon-eos-20d.cr2'));
    const bytes = await downloadImage(page, title, `canon-eos-20d.${target}`);
    const image = sharp(bytes);
    expect(await image.metadata()).toMatchObject({ format: destination[target], width: 3522, height: 2348 });
    const { channels } = await image.stats();
    for (const channel of channels) {
      expect(channel.max - channel.min).toBeGreaterThan(150);
      expect(channel.stdev).toBeGreaterThan(20);
    }
  });
}

test('a bad member does not discard valid bulk resize downloads', async ({ page }) => {
  await page.goto('/image-tools/bulk-resize-images/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') },
    { name: 'valid.png', mimeType: 'image/png', buffer: await readFile(fixture) },
  ]);
  await page.getByLabel('Resize method').selectOption('scale');
  const bytes = await downloadImage(page, 'Bulk resize images', 'valid-resize.png');
  expect(await sharp(bytes).metadata()).toMatchObject({ width: 24, height: 12 });
  await expect(page.getByRole('alert')).toHaveText(/broken.png.+could not be read/);
});

test('HEIC to JPG handles a full 4032 × 3024 photo', async ({ page }) => {
  await page.goto('/image-tools/heic-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixtures('phone-size.heic'));
  const bytes = await downloadImage(page, 'Convert HEIC to JPG', 'phone-size.jpg');
  expect(await sharp(bytes).metadata()).toMatchObject({ format: 'jpeg', width: 4032, height: 3024 });
});

test('WebP with fractional GIF timing rounds to the nearest centisecond and still loops forever', async ({ page }) => {
  await page.goto('/image-tools/webp-to-gif/');
  await page.locator('input[type=file]').setInputFiles(fixtures('motion-fractional.webp'));
  const bytes = await downloadImage(page, 'Convert WebP to GIF', 'motion-fractional.gif');
  expect(await sharp(bytes, { animated: true }).metadata()).toMatchObject({
    pages: 3, delay: [70, 150, 240], loop: 0,
  });
});

test('image previews, editing and downloads make no file or derived-data request', async ({ page, baseURL }) => {
  await page.goto('/image-tools/photo-editor/');
  const unexpected: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const appAsset = url.pathname === '/sw.js'
      || /^\/(?:_astro|src\/tools|node_modules)\/.+\.(?:ts|m?js|wasm)$/.test(url.pathname);
    if (url.origin !== new URL(baseURL!).origin || request.method() !== 'GET' || request.postDataBuffer()
      || !appAsset
      || /private-caption|source-file\.png/.test(url.href)) unexpected.push(request.url());
  });
  await page.locator('input[type=file]').setInputFiles({
    name: 'source-file.png', mimeType: 'image/png', buffer: await readFile(fixtures('scene.png')),
  });
  await expect(page.getByRole('img', { name: 'Preview of the original image' })).toBeVisible();
  await page.getByLabel('Caption text').fill('private-caption');
  await downloadImage(page, 'Edit photo', 'source-file-photo.png');
  await expect(page.getByRole('img', { name: 'Preview of the finished image' })).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('conversion gives a recovery message for a dimension above the published limit', async ({ page }) => {
  const bytes = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).png().toBuffer();
  await page.goto('/image-tools/png-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.png', mimeType: 'image/png', buffer: bytes });
  await page.getByRole('button', { name: 'Convert PNG to WebP' }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('compression can shrink dimensions to meet a byte limit if enabled', async ({ page }) => {
  await page.goto('/image-tools/compress-image/');
  await page.locator('input[type=file]').setInputFiles(fixtures('scene.png'));
  await page.getByLabel('Maximum bytes').fill('400');
  await page.getByRole('button', { name: 'Compress image' }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not reach this byte ceiling/);
  await page.getByLabel('Allow smaller dimensions').check();
  const bytes = await downloadImage(page, 'Compress image', 'scene-compress.jpg');
  expect(bytes.length).toBeLessThanOrEqual(400);
  expect((await sharp(bytes).metadata()).width).toBeLessThan(120);
  await expect(page.getByText(`${bytes.length} bytes`, { exact: true })).toBeVisible();
});
