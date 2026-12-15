import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: still.heic is a copy of tests/fixtures/image-tools/still.heic — 48 × 24 px,
// 514 bytes, ftyp major brand "heic" (compatible brands mif1, MiPr, miaf, MiHB, heic),
// no alpha, no ICC, already sRGB. Decoded with this tool's decode settings to a PNG
// mirror it has five colours: left half 219, 35, 35 (plus a 219, 35, 37 boundary variant)
// and three near-whites on the right (255, 255, 255 / 255, 255, 253 / 255, 254, 255).
// The published still.gif beside it is the code-equivalent Node probe output (repo
// @imagemagick/magick-wasm x86 build, following image-codecs.ts: frameCount 1,
// auto-orient, sRGB handling, strip, depth 8, no GIF prepareOutput branch): GIF89a,
// 148 bytes, 48 × 24 px, one frame, 8-entry global colour table (LSD packed byte 0xf2
// at offset 10). Decoded GIF pixels: (8, 12) = 219, 35, 35, 255 exact; (40, 12) =
// 255, 255, 253, 255 — the three near-whites merged into one palette entry (three
// decoded colours in total, largest per-channel change from the PNG decode was 2).
// Width 24 (height blank) gave 24 × 12 px, 140 bytes in the same probe, with
// (4, 6) = 219, 35, 35, 255. A 4032 × 3024 px phone HEIC (1,033,000 bytes, ICC present,
// so the ICC-to-sRGB transform branch applies) became a 4,733,494-byte GIF with a
// 256-entry palette (packed byte 0xf7) in the same probe; that file is not replayed here.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts, not
// native browser HEIC decode, so lack of HEIC support in a browser preview does not gate
// the conversion result; it can only affect the in-page preview. The desktop-chromium
// project therefore asserts byte length and byte equality with the probe GIF strictly.
// Other projects assert header, format, dimensions and pixels, but not the exact encoded
// byte count (recorded in the probe log as the one quantity not proven identical across
// runtimes), so Chromium assertions are never weakened.
const stillHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url));
const publishedHeic = fileURLToPath(new URL('./fixtures/examples/heic-to-gif/still.heic', import.meta.url));
const publishedGif = fileURLToPath(new URL('./fixtures/examples/heic-to-gif/still.gif', import.meta.url));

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

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the
// run button carries data-run and the label "Convert HEIC to GIF"; [data-wb-run] is the
// WorkbenchWorkflow selector and does not exist on this page. The locator therefore
// accepts either attribute, leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 180_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('heic-to-gif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/heic-to-gif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/heic-to-gif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert HEIC to GIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'palette-transparency', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.hg-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The published HEIC really is the copied fixture, and its GIF pair is the probe output.
  const heicBytes = await readFile(publishedHeic);
  const gifBytes = await readFile(publishedGif);
  expect(heicBytes.equals(await readFile(stillHeic))).toBe(true);
  expect(heicBytes.length).toBe(514);
  expect(heicBytes.subarray(8, 12).toString('ascii')).toBe('heic');
  await expect(sharp(heicBytes).metadata()).resolves.toMatchObject({
    width: 48, height: 24, hasAlpha: false, mediaType: 'image/heic',
  });

  expect(gifBytes.length).toBe(148);
  expect(gifBytes.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  expect(gifBytes.readUInt16LE(6)).toBe(48);
  expect(gifBytes.readUInt16LE(8)).toBe(24);
  expect(gifBytes[10]).toBe(0xf2); // GCT present, 2^((0xf2 & 7) + 1) = 8 entries
  await expect(sharp(gifBytes).metadata()).resolves.toMatchObject({
    format: 'gif', width: 48, height: 24, pages: 1, hasAlpha: false, isPalette: true,
  });
  expect(await pixel(gifBytes, 8, 12)).toEqual([219, 35, 35, 255]); // red preserved exactly
  expect(await pixel(gifBytes, 40, 12)).toEqual([255, 255, 253, 255]); // near-whites merged

  // Steps quote the real controls; there is no quality field for GIF output.
  const steps = page.locator('.hg-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose HEIC');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality field');
  await expect(steps).toContainText('Convert HEIC to GIF');
  await expect(steps).toContainText('photo.gif');

  // Worked example carries the probe-verified dimensions, bytes and pixel outcomes.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('48 × 24');
  await expect(worked).toContainText('514 bytes');
  await expect(worked).toContainText('148-byte GIF89a');
  await expect(worked).toContainText('219, 35, 35, 255');
  await expect(worked).toContainText('255, 255, 253, 255');
  await expect(worked).toContainText('24 × 12');
  await expect(worked).toContainText('140 bytes');
  await expect(worked).toContainText('4,733,494');
  await expect(worked).toContainText('1,033,000');

  // Palette/transparency section: 256-entry ceiling, binary alpha, sRGB mapping, PNG sibling.
  const palette = page.locator('section[aria-labelledby="palette-transparency"]');
  await expect(palette).toContainText('up to 256');
  await expect(palette).toContainText('binary');
  await expect(palette).toContainText('8-bit sRGB');
  await expect(palette).toContainText('primary still image');
  await expect(page.locator('a[href="/image-tools/heic-to-png/"]').first()).toBeVisible();

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.hg-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('hevc');
  await expect(details).toContainText('Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');

  // Visible FAQs and structured data align 1:1 (6 generated questions for this pair).
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('heic-to-gif test fixture runs through the real controls: GIF89a header, dimensions, merged near-white pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/heic-to-gif/');
  await page.locator('input[type=file]').setInputFiles(publishedHeic);

  // Defaults (both size fields blank): dimensions unchanged, red exact, near-whites merged.
  const full = await convert(page, 'still.gif');
  expect(full.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe bytes.
    expect(full.length).toBe(148);
    expect(full.equals(await readFile(publishedGif))).toBe(true);
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'gif', width: 48, height: 24, pages: 1, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 253, 255]);

  // Width only: fits proportionally to 24 × 12 px, red zone intact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'still.gif');
  expect(fitted.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) expect(fitted.length).toBe(140);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'gif', width: 24, height: 12, pages: 1 });
  expect(await pixel(fitted, 4, 6)).toEqual([219, 35, 35, 255]);
  expect(await pixel(fitted, 20, 6)).toEqual([255, 255, 255, 255]);
});

test('heic-to-gif refusals: non-HEIC bytes and a hevc sequence are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // A non-HEIC named .heic is refused as unreadable, not converted.
  await page.goto('/image-tools/heic-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.heic', mimeType: 'image/heic', buffer: Buffer.from('not a heic') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // A hevc major brand is refused with the still-only message before any decoding:
  // an HEIC image sequence is not reduced to its first frame by this tool.
  const sequence = Buffer.from(await readFile(publishedHeic));
  sequence.write('hevc', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-gif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.heic',
    mimeType: 'image/heic',
    buffer: sequence,
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/heic-to-gif/');
  await expect(runButton(page)).toBeHidden();
});

test('heic-to-gif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/heic-to-gif/');
    await expectPublicGuide(page);
    await expect(page.locator('.hg-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-gif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-gif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hg-steps')).toHaveCount(0);
});
