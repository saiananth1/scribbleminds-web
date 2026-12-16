import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/normalize-audio-probe/probe.mjs):
// quiet-tone-0-5s.wav is a 0.50 s mono 440 Hz tone at quarter full scale,
// 22,050 Hz (11,025 frames, 22,094 bytes). The probe ports the processor's
// gain math verbatim (gain = 0.95/peak, zero-guard gain 1) and records:
// fixture float peak 0.25 -> gain 3.80, meta
// "Normalized peak (0.250 → 0.95, 3.80× gain).", output
// quiet-tone-0-5s-normalized.wav. Gain cases: 0.5 -> 1.9, 1.0 -> 0.95,
// silence -> guard 1, stereo (0.25/0.5) -> one shared gain 1.9.
const tone = fileURLToPath(new URL('./fixtures/examples/normalize-audio/quiet-tone-0-5s.wav', import.meta.url));

function parseWav(buffer: Buffer) {
  expect(buffer.subarray(0, 4).toString()).toBe('RIFF');
  expect(buffer.subarray(8, 12).toString()).toBe('WAVE');
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  return { channels, sampleRate, bits, dataBytes, frames, duration: frames / sampleRate };
}

// Peak from the container bytes (deterministic int16 read), not a WebAudio
// decode, so the assertion is independent of the decoding context's rate.
// Tolerance ±0.01 covers the 0.95 -> int16 31128 quantization step
// (31128/32768 = 0.94995) plus any resampling ripple from the browser
// decoding the 22,050 Hz fixture at the context rate.
function containerPeak(buffer: Buffer) {
  const channels = buffer.readUInt16LE(22);
  const frames = (buffer.length - 44) / (channels * 2);
  let peak = 0;
  for (let i = 0; i < frames * channels; i += 1) {
    peak = Math.max(peak, Math.abs(buffer.readInt16LE(44 + i * 2) / 32768));
  }
  return peak;
}

async function normalize(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download quiet-tone-0-5s-normalized.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('quiet-tone-0-5s-normalized.wav');
  return readFile((await download.path())!);
}

test('normalize-audio landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/normalize-audio/');
});

test('normalize-audio fixture runs through the real controls: 0.50 s out, peak scaled to 0.95', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/normalize-audio/');
  await page.locator('input[type=file]').setInputFiles(tone);
  const out = await normalize(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Normalized peak (');
  await expect(page.locator('[data-wb-meta]')).toContainText('→ 0.95,');
  await expect(page.locator('[data-wb-meta]')).toContainText('× gain).');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 0.5)).toBeLessThan(0.05);

  // The downloaded samples peak at the fixed 0.95 target (see containerPeak
  // tolerance note above): the quarter-scale fixture gains ~3.80x.
  expect(Math.abs(containerPeak(out) - 0.95)).toBeLessThan(0.01);
});

test('normalize-audio refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose a local audio or video file first." is
  // unreachable from this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/normalize-audio/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal is code-verified in the decode helper but not live-tested
  // here: Playwright refuses to set a >50 MB in-memory file buffer.)
});

test('normalize-audio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/normalize-audio/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for normalize-audio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/normalize-audio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.na-strip')).toHaveCount(0);
});
