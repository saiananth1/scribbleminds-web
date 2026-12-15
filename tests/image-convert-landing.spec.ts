import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: hand-rolled RGBA PNG from .scratch/image-convert-probe/probe.mjs
// (32x24, left half opaque red, right half fully transparent, one
// half-transparent blue pixel). The live processor (images-extras.ts,
// slug 'image-convert') decodes with createImageBitmap, draws 1:1 onto a
// canvas and encodes with canvas.toBlob at Format png|jpg|webp, Quality
// rounded + clamped to 1-100 then /100. Browser byte counts differ from any
// Node encoder, so replays assert magic bytes, format, dimensions and pixels.
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/image-convert/${name}`, import.meta.url));
const alphaPng = fixture('probe-alpha.png');
const casesPath = fixture('cases.json');

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

const isPng = (b: Buffer) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpeg = (b: Buffer) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isWebp = (b: Buffer) =>
  b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';

async function downloadNamed(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

async function runConvert(page: Page) {
  await page.locator('[data-wb-run], [data-run]').click();
}

async function uploadAlpha(page: Page) {
  await page.goto('/image-tools/image-convert/');
  await page.locator('input[type=file]').setInputFiles(alphaPng);
}

test('image-convert landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/image-convert/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-convert\/$/);
  await expect(page.getByRole('heading', { name: 'Image Converter', level: 1 })).toBeVisible();

  for (const id of ['format-consequences', 'worked-example', 'quality-per-format', 'limits-downloads']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.faq-item')).toHaveCount(0);

  // No trust phrases, and no download affordance in the guide or output stage yet.
  const stackText = (await page.locator('.tool-marketing-stack').textContent()) ?? '';
  for (const pattern of BANNED) {
    expect(stackText, String(pattern)).not.toMatch(pattern);
  }
  await expect(page.locator('.tool-marketing-stack').getByRole('link', { name: /Download/ })).toHaveCount(0);
  await expect(page.locator('[data-wb-output] a')).toHaveCount(0);

  // Fixture matches the probe record quoted in the landed worked example.
  const cases = JSON.parse(await readFile(casesPath, 'utf8')) as {
    fixture: { bytes: number; width: number; height: number; pixels: Record<string, number[]> };
  };
  expect(cases.fixture).toMatchObject({ bytes: 111, width: 32, height: 24 });
  expect(cases.fixture.pixels.opaqueRed_8_12).toEqual([204, 32, 32, 255]);
  expect(cases.fixture.pixels.transparent_20_4).toEqual([255, 0, 255, 0]);
  expect(cases.fixture.pixels.semiBlue_24_12).toEqual([0, 64, 255, 128]);
  const fixtureBytes = await readFile(alphaPng);
  expect(fixtureBytes.length).toBe(cases.fixture.bytes);
  expect(isPng(fixtureBytes)).toBe(true);
  await expect(sharp(fixtureBytes).metadata()).resolves.toMatchObject({ format: 'png', width: 32, height: 24, hasAlpha: true });

  // Format consequences, scoped to their sections (strict-mode safe).
  const consequences = page.locator('section[aria-labelledby="format-consequences"]');
  await expect(consequences).toContainText('alpha channel');
  await expect(consequences).toContainText('cannot bring the clear areas back');
  await expect(consequences.locator('a[href="/image-tools/png-to-jpg/"]')).toBeVisible();
  await expect(consequences.locator('a[href="/image-tools/png-to-webp/"]')).toBeVisible();
  await expect(consequences).toContainText('no lossless switch');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const text of ['probe-alpha.png', '32 × 24', '111', '204, 32, 32', 'probe-alpha.webp', 'probe-alpha.jpg', 'paints no fill', 'chosen by the encoder']) {
    await expect(worked).toContainText(text);
  }

  const quality = page.locator('section[aria-labelledby="quality-per-format"]');
  await expect(quality).toContainText('starts at 85');
  await expect(quality).toContainText('rounded and clamped to 1–100');
  await expect(quality).toContainText('encodes as 1');
  await expect(quality).toContainText('does not shrink a PNG output');
  await expect(quality).toContainText('no lossless WebP mode');
  await expect(quality).toContainText('adds another lossy generation');

  // Limits stay in a closed disclosure until opened.
  const limits = page.locator('section[aria-labelledby="limits-downloads"]');
  const details = limits.locator('details.ic-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('summary')).toContainText('Technical details and limits');
  const limitsText = (await limits.textContent()) ?? '';
  expect(limitsText).toContain('40,000,000 pixels');
  expect(limitsText).toContain('archive.tar.webp');
  expect(limitsText).toContain('not renumbered');
  expect(limitsText).toContain('converted-images.zip');
  await details.locator('summary').click();
  await expect(details).toContainText('Choose at least one image first.');
  await expect(details).toContainText('Image exceeds the 40-megapixel browser canvas limit.');

  expect(uploads).toEqual([]);
});

test('image-convert replays the probe fixture to PNG, JPG and WebP at unchanged dimensions', async ({ page }) => {
  test.setTimeout(120_000);

  // PNG (default format): alpha kept, quality value irrelevant to the format.
  await uploadAlpha(page);
  await expect(page.locator('#wb-image-convert-format')).toHaveValue('png');
  await expect(page.getByRole('spinbutton', { name: 'Quality' })).toHaveValue('85');
  await runConvert(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to PNG.', { timeout: 60000 });
  const png = await downloadNamed(page, 'probe-alpha.png');
  expect(isPng(png)).toBe(true);
  await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png', width: 32, height: 24, hasAlpha: true });
  const [pr, pg, pb, pa] = await pixel(png, 8, 12);
  expect(Math.abs(pr - 204)).toBeLessThanOrEqual(6);
  expect(Math.abs(pg - 32)).toBeLessThanOrEqual(6);
  expect(Math.abs(pb - 32)).toBeLessThanOrEqual(6);
  expect(pa).toBe(255);
  expect((await pixel(png, 20, 4))[3]).toBe(0); // transparent half kept
  const semi = await pixel(png, 24, 12);
  expect(Math.abs(semi[3] - 128)).toBeLessThanOrEqual(10);

  // JPG at Quality 50: alpha gone — the transparent half is one opaque,
  // near-neutral solid (encoder-chosen background; this tool paints no fill).
  await uploadAlpha(page);
  await page.locator('#wb-image-convert-format').selectOption('jpg');
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('50');
  await runConvert(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to JPG.', { timeout: 60000 });
  const jpg = await downloadNamed(page, 'probe-alpha.jpg');
  expect(isJpeg(jpg)).toBe(true);
  await expect(sharp(jpg).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 24, hasAlpha: false });
  const [jr, jg, jb] = await pixel(jpg, 8, 12);
  expect(Math.abs(jr - 204)).toBeLessThanOrEqual(15);
  expect(Math.abs(jg - 32)).toBeLessThanOrEqual(15);
  expect(Math.abs(jb - 32)).toBeLessThanOrEqual(15);
  const corner = await pixel(jpg, 20, 4);
  expect(corner[3]).toBe(255); // opaque now: no alpha in JPEG
  expect(Math.max(...corner.slice(0, 3)) - Math.min(...corner.slice(0, 3))).toBeLessThanOrEqual(12); // neutral solid, not the stored magenta

  // WebP at Quality 85: alpha kept. WebKit canvas may write PNG bytes under
  // the .webp name; the filename, dimensions and alpha are the contract.
  await uploadAlpha(page);
  await page.locator('#wb-image-convert-format').selectOption('webp');
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('85');
  await runConvert(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to WEBP.', { timeout: 60000 });
  const webp = await downloadNamed(page, 'probe-alpha.webp');
  expect(isWebp(webp) || isPng(webp)).toBe(true);
  const webpMeta = await sharp(webp).metadata();
  expect(['webp', 'png']).toContain(webpMeta.format);
  expect(webpMeta).toMatchObject({ width: 32, height: 24, hasAlpha: true });
  expect((await pixel(webp, 20, 4))[3]).toBe(0); // transparent half kept
});

test('image-convert quality is rounded and clamped, and does not change a PNG output', async ({ page }) => {
  test.setTimeout(120_000);

  // Quality 10 at Format png: still a PNG with alpha — the number has no
  // lossy PNG encoding to govern, and out-of-default values are not refused.
  await uploadAlpha(page);
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('10');
  await runConvert(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to PNG.', { timeout: 60000 });
  const png = await downloadNamed(page, 'probe-alpha.png');
  expect(isPng(png)).toBe(true);
  await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png', width: 32, height: 24, hasAlpha: true });

  // Quality 101 clamps to 100 in the processor instead of erroring.
  await uploadAlpha(page);
  await page.locator('#wb-image-convert-format').selectOption('jpg');
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('101');
  await runConvert(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to JPG.', { timeout: 60000 });
  await expect(page.getByRole('alert')).toBeHidden();
  const jpg101 = await downloadNamed(page, 'probe-alpha.jpg');
  expect(isJpeg(jpg101)).toBe(true);
  await expect(sharp(jpg101).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 24 });

  // Quality 0 clamps to 1 the same way.
  await uploadAlpha(page);
  await page.locator('#wb-image-convert-format').selectOption('jpg');
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('0');
  await runConvert(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to JPG.', { timeout: 60000 });
  const jpg0 = await downloadNamed(page, 'probe-alpha.jpg');
  expect(isJpeg(jpg0)).toBe(true);
  await expect(sharp(jpg0).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 24 });
});

test('image-convert refuses an undecodable file with an alert and no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/image-convert/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
  ]);
  await runConvert(page);
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('image-convert landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-convert/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-convert stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-convert/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ic-section')).toHaveCount(0);
});
