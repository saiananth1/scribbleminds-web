import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published fixture: a generated 512 × 512 px square logo (red/green/blue/yellow
// quadrants around a white centre). The landing's size table was verified against
// the 12 PNGs this fixture produces through the real controls below.
const examplePng = fileURLToPath(new URL('./fixtures/examples/app-icon-generator/square-logo.png', import.meta.url));
const SIZES = [1024, 512, 192, 180, 167, 152, 144, 128, 120, 96, 72, 48] as const;

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

// The tool downloads one stored ZIP; parse local headers to read its entries.
function zipEntries(buf: Buffer) {
  const entries: { name: string; data: Buffer }[] = [];
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const compSize = buf.readUInt32LE(off + 18);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString();
    const start = off + 30 + nameLen + extraLen;
    entries.push({ name, data: buf.subarray(start, start + compSize) });
    off = start + compSize;
  }
  return entries;
}

async function generate(page: Page) {
  await page.getByRole('button', { name: 'App Icon Generator', exact: true }).click();
  await expect(page.getByText('Generated 12 app-icon sizes as ZIP.', { exact: true })).toBeVisible({ timeout: 60000 });
  const link = page.getByRole('link', { name: 'Download app-icons.zip', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('app-icons.zip');
  return readFile((await download.path())!);
}

test('app-icon-generator landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/app-icon-generator/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/app-icon-generator\/$/);
  await expect(page.getByRole('heading', { name: 'App Icon Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-steps', 'sizes-in-zip', 'crop-and-transparency', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ai-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // The published fixture is the 512 × 512 source the worked example describes.
  const published = await readFile(examplePng);
  await expect(sharp(published).metadata()).resolves.toMatchObject({ format: 'png', width: 512, height: 512 });
  expect(await pixel(published, 4, 4)).toEqual([220, 38, 38, 255]); // top-left red quadrant
  expect(await pixel(published, 508, 4)).toEqual([22, 163, 74, 255]); // top-right green quadrant
  expect(await pixel(published, 256, 256)).toEqual([255, 255, 255, 255]); // white centre

  // Steps quote the real controls; the table lists the exact ZIP contents.
  const steps = page.locator('.ai-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('App Icon Generator');
  await expect(steps).toContainText('Generated 12 app-icon sizes as ZIP.');
  await expect(steps).toContainText('app-icons.zip');
  const rows = page.locator('.ai-table tbody tr');
  await expect(rows).toHaveCount(12);
  for (const size of SIZES) {
    await expect(page.locator('.ai-table')).toContainText(`icon-${size}.png`);
    await expect(page.locator('.ai-table')).toContainText(`${size} × ${size}`);
  }
  await expect(page.locator('section[aria-labelledby="crop-and-transparency"]')).toContainText('no padding added');
  await expect(page.locator('section[aria-labelledby="crop-and-transparency"]')).toContainText('centre kept');
  await expect(page.locator('section[aria-labelledby="crop-and-transparency"]')).toContainText('transparent corners stay transparent in all twelve PNGs');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('Choose a square logo image first.');

  // Visible FAQs and structured data align 1:1 (this tool currently ships none).
  const visibleFaqs = await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim()));
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = (jsonLd['@graph'] ?? []).find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (faqNode) {
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleFaqs);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
      await page.locator('.faq-answer p').allTextContents(),
    );
  } else {
    expect(visibleFaqs).toEqual([]);
  }

  expect(uploads).toEqual([]);
});

test('app-icon-generator fixture runs through the real controls: 12 square PNGs in one ZIP, centre-crop, refusals', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/app-icon-generator/');
  await page.locator('input[type=file]').setInputFiles(examplePng);

  const zip = await generate(page);
  expect(zip.subarray(0, 2).toString()).toBe('PK');
  const entries = zipEntries(zip);
  expect(entries.map((e) => e.name)).toEqual(SIZES.map((s) => `icon-${s}.png`));
  for (const entry of entries) {
    const size = Number(/^icon-(\d+)\.png$/.exec(entry.name)![1]);
    await expect(sharp(entry.data).metadata()).resolves.toMatchObject({ format: 'png', width: size, height: size });
  }
  const icon512 = entries.find((e) => e.name === 'icon-512.png')!.data;
  const tl = await pixel(icon512, 4, 4);
  expect(tl[0]).toBeGreaterThan(180); // red quadrant survives at full size
  expect(tl[2]).toBeLessThan(120);
  const centre = await pixel(icon512, 256, 256);
  expect(centre[0]).toBeGreaterThan(240); // white centre stays centred
  expect(centre[1]).toBeGreaterThan(240);
  expect(centre[2]).toBeGreaterThan(240);

  // Wide source: centre-cropped, never padded. Purple left strip (x < 120 of 480)
  // must be absent from icon-120's left edge; the green middle survives there.
  await page.goto('/image-tools/app-icon-generator/');
  const wideData = Buffer.alloc(480 * 240 * 4);
  for (let y = 0; y < 240; y++) for (let x = 0; x < 480; x++) {
    const o = (y * 480 + x) * 4;
    const rgb = x < 120 ? [128, 0, 128] : [22, 163, 74];
    wideData[o] = rgb[0]; wideData[o + 1] = rgb[1]; wideData[o + 2] = rgb[2]; wideData[o + 3] = 255;
  }
  const wide = await sharp(wideData, { raw: { width: 480, height: 240, channels: 4 } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'wide-logo.png', mimeType: 'image/png', buffer: wide });
  const wideZip = await generate(page);
  const icon120 = zipEntries(wideZip).find((e) => e.name === 'icon-120.png')!.data;
  await expect(sharp(icon120).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 120 });
  const edge = await pixel(icon120, 2, 60);
  expect(edge[1]).toBeGreaterThan(120); // green, not purple: left edge was cropped away
  expect(edge[0]).toBeLessThan(80);

  // Unreadable bytes named .png are refused with an alert and no download.
  await page.goto('/image-tools/app-icon-generator/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await page.getByRole('button', { name: 'App Icon Generator', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download app-icons\.zip/ })).toBeHidden();

  // An empty file is refused the same way.
  await page.locator('input[type=file]').setInputFiles({ name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  await page.getByRole('button', { name: 'App Icon Generator', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download app-icons\.zip/ })).toBeHidden();
});

test('app-icon-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/app-icon-generator/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for app-icon-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/app-icon-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ai-table')).toHaveCount(0);
});
