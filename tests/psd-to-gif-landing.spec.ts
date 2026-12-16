import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: layers.psd is the repo's real Photoshop file (also published beside
// psd-to-jpg): 908 bytes, 8BPS version 1, 4 channels, 48 x 24 px, 8-bit depth,
// RGB colour mode (3), RLE image data. Its saved composite — the single image
// readImages returns with frameCount 1 — is opaque 220, 35, 35 on the left half
// and fully transparent on the right; editable layers stored in the file are
// discarded. The published layers.gif beside it is the code-equivalent Node
// probe output (.scratch/psd-to-gif-probe/probe.mjs, repo @imagemagick/magick-wasm
// x86 build, following image-codecs.ts: frameCount 1, auto-orient, sRGB handling,
// strip, depth 8, no GIF prepareOutput branch): GIF89a, 112 bytes, 48 x 24 px,
// one frame, 2-entry global colour table (LSD packed byte 0xf0 at offset 10).
// Decoded pixels: left 220, 35, 35, 255; right 0, 0, 0, 0 (both exact: 2 colours).
// Width 24 (height blank) gave 24 x 12 px, 72 bytes in the same probe.
// Header gates probed against identify(): depth 16, CMYK colour mode and PSB
// version 2 all fail the gate (psdVariant message); a header width of 4097
// passes identify but throws under the worker limits at ping (dimensions).
//
// Alpha scope (probe-only, NOT published as an example): a hand-built raw
// 4-channel PSD with no layer section decoded with hasAlpha=false (Magick
// ignores the fourth channel there), and a Magick-authored PSD carrying an
// alpha-128 composite pixel (32, 120, 208) round-tripped to 0, 0, 161 at
// alpha 128 before GIF encoding snapped it opaque. So the landing claims only
// the binary endpoints proven on the real Photoshop fixture above (opaque
// exact, fully transparent stays transparent) plus the format-level rule that
// a GIF pixel is transparent or opaque — it never promises a semi-transparent
// colour survives PSD storage.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts,
// so the desktop-chromium project asserts byte length and byte equality with the
// probe GIF strictly. Other projects assert header, format, dimensions and pixels,
// but not the exact encoded byte count (the one quantity not proven identical
// across runtimes), so Chromium assertions are never weakened.
const fixturePsd = fileURLToPath(new URL('./fixtures/image-tools/layers.psd', import.meta.url));
const publishedPsd = fileURLToPath(new URL('./fixtures/examples/psd-to-gif/layers.psd', import.meta.url));
const publishedGif = fileURLToPath(new URL('./fixtures/examples/psd-to-gif/layers.gif', import.meta.url));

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
// run button carries data-run and the label "Convert PSD to GIF"; [data-wb-run] is the
// WorkbenchWorkflow selector and does not exist on this page. The locator therefore
// accepts either attribute, leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('psd-to-gif landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/psd-to-gif/');
});

test('psd-to-gif test fixture runs through the real controls: GIF89a header, dimensions, transparent pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/psd-to-gif/');
  await page.locator('input[type=file]').setInputFiles(publishedPsd);

  // Defaults (both size fields blank): dimensions unchanged, opaque composite colour
  // exact, transparent half stays transparent.
  const full = await convert(page, 'layers.gif');
  expect(full.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe bytes.
    expect(full.length).toBe(112);
    expect(full.equals(await readFile(publishedGif))).toBe(true);
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'gif', width: 48, height: 24, pages: 1, hasAlpha: true });
  expect(await pixel(full, 8, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 24, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 40, 12)).toEqual([0, 0, 0, 0]);

  // Width only: fits proportionally to 24 x 12 px, pixel zones intact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'layers.gif');
  expect(fitted.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) expect(fitted.length).toBe(72);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'gif', width: 24, height: 12, pages: 1 });
  expect(await pixel(fitted, 4, 6)).toEqual([220, 35, 35, 255]);
  expect(await pixel(fitted, 23, 6)).toEqual([0, 0, 0, 0]);
});

test('psd-to-gif refusals: bad bytes and a 16-bit header take the re-save message, over-cap width takes the limits message', async ({ page }) => {
  test.setTimeout(300_000);
  const fixture = await readFile(fixturePsd);
  const patched = (mutate: (view: DataView) => void) => {
    const copy = Buffer.from(fixture);
    mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
    return copy;
  };

  // Non-PSD bytes named .psd: refused with the targeted re-save message, not converted.
  // (The PSD path routes every unreadable variant to psdVariant; the generic invalid
  // message is unreachable here, so the landing quotes only reachable refusals.)
  await page.goto('/image-tools/psd-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: Buffer.from('not a psd at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // 16-bit header (depth 16): identify() rejects it before decode, same re-save message.
  await page.goto('/image-tools/psd-to-gif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint16(22, 16)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Header width 4097 (over the 4,096 px cap): refused at ping under the worker limits.
  await page.goto('/image-tools/psd-to-gif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint32(18, 4097)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/psd-to-gif/');
  await expect(runButton(page)).toBeHidden();
});

test('psd-to-gif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/psd-to-gif/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for psd-to-gif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/psd-to-gif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pg-steps')).toHaveCount(0);
});
