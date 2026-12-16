import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('heic-to-gif landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/heic-to-gif/');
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
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-gif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-gif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hg-steps')).toHaveCount(0);
});
