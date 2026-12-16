import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/audio-pitch-probe/probe.mjs):
// tone-4s.wav is a 4.00 s mono 440 Hz tone at half full scale, 22,050 Hz
// (88,200 frames, 176,444 bytes). The probe mirrors the processor's clamp
// (semitones -24..24), cents = semis x 100, detune-set consumption factor
// 2^(semis/12) and fixed render length (outputLength = input frames), and
// records for +2 semitones: factor 1.12246, 440 Hz -> 493.88 Hz, source end
// at 3.56 s inside the 4.00 s render, middle peak 0.4999 and a silent tail.
const tone = fileURLToPath(new URL('./fixtures/examples/audio-pitch/tone-4s.wav', import.meta.url));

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

async function pitch(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download tone-4s-pitch.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('tone-4s-pitch.wav');
  return readFile((await download.path())!);
}

// Upward-zero-crossing frequency and window peak on channel 0 of the
// downloaded 16-bit WAV. Robust here because the fixture is a pure sine:
// the count over a 1 s window recovers the shifted frequency to ~1 Hz.
function windowStats(buffer: Buffer, fromSec: number, toSec: number) {
  const { channels, sampleRate, frames } = parseWav(buffer);
  const from = Math.floor(fromSec * sampleRate);
  const to = Math.min(frames, Math.floor(toSec * sampleRate));
  let crossings = 0;
  let peak = 0;
  let prev = buffer.readInt16LE(44 + from * channels * 2);
  for (let i = from; i < to; i += 1) {
    const v = buffer.readInt16LE(44 + i * channels * 2);
    peak = Math.max(peak, Math.abs(v));
    if (i > from && prev < 0 && v >= 0) crossings += 1;
    prev = v;
  }
  return { freq: crossings / ((to - from) / sampleRate), peak };
}

test('audio-pitch landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-pitch/');
});

test('audio-pitch fixture runs through the real controls: 4.00 s out, 493.88 Hz sounding, silent tail', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-pitch/');

  // The semitones control starts at the registry default.
  await expect(page.locator('input[name="semitones"]')).toHaveValue('2');

  await page.locator('input[type=file]').setInputFiles(tone);
  await page.locator('input[name="semitones"]').fill('2');
  const out = await pitch(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Pitch shifted +2 semitone(s) (200 cents), duration unchanged.');

  // The render keeps the decoded frame count, so the file is still 4.00 s;
  // its sample rate is the decoding context's, so rates are not asserted.
  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 4)).toBeLessThan(0.05);

  // While the source is sounding (1.50-2.50 s), zero crossings recover
  // 440 x 2^(2/12) = 493.88 Hz from the pure-tone fixture. The source is
  // consumed at that factor, so it ends at ~3.56 s: the 3.80-4.00 s window
  // is silent beside the full-level middle.
  const middle = windowStats(out, 1.5, 2.5);
  expect(Math.abs(middle.freq - 493.8833)).toBeLessThan(5);
  expect(middle.peak).toBeGreaterThan(0.4 * 32767);
  const tail = windowStats(out, 3.8, 4.0);
  expect(tail.peak).toBeLessThan(middle.peak * 0.01);
});

test('audio-pitch refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio file first." is unreachable from
  // this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-pitch/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal is code-verified in the decode helper but not live-tested
  // here: Playwright itself refuses to set a >50 MB in-memory file buffer.)
});

test('audio-pitch landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-pitch/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-pitch stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-pitch/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ap-strip')).toHaveCount(0);
});
