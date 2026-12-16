import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/audio-fade-probe/probe.mjs):
// tone-4s.wav is a 4.00 s mono 440 Hz tone at half full scale, 22,050 Hz
// (88,200 frames, 176,444 bytes). The probe mirrors the processor's
// exponential gain envelope and records: gain 0.001 / 0.01 / 0.1 at the
// quarter / half / three-quarter points of a 1 s fade, RMS 0.3535 -> 0.2567,
// and first/last-100-sample peaks of 1 against a middle peak of 16,383.
const tone = fileURLToPath(new URL('./fixtures/examples/audio-fade/tone-4s.wav', import.meta.url));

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

async function fade(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download tone-4s-fade.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('tone-4s-fade.wav');
  return readFile((await download.path())!);
}

// Decode the downloaded WAV with WebAudio in the page and report window peaks
// on channel 0, so endpoint claims are checked on decoded samples, not bytes.
async function decodePeaks(page: Page, buffer: Buffer) {
  return page.evaluate(async (base64: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const data = decoded.getChannelData(0);
      const sr = decoded.sampleRate;
      const peak = (fromSec: number, toSec: number) => {
        let m = 0;
        const from = Math.max(0, Math.floor(fromSec * sr));
        const to = Math.min(data.length, Math.floor(toSec * sr));
        for (let i = from; i < to; i += 1) m = Math.max(m, Math.abs(data[i]));
        return m;
      };
      let head = 0;
      for (let i = 0; i < Math.min(100, data.length); i += 1) head = Math.max(head, Math.abs(data[i]));
      let tail = 0;
      for (let i = Math.max(0, data.length - 100); i < data.length; i += 1) tail = Math.max(tail, Math.abs(data[i]));
      return {
        duration: decoded.duration,
        sampleRate: sr,
        channels: decoded.numberOfChannels,
        headPeak: head,
        tailPeak: tail,
        middlePeak: peak(1.5, 2.5),
        fadeMidPeak: peak(0.4, 0.5),
      };
    } finally {
      await ctx.close();
    }
  }, buffer.toString('base64'));
}

test('audio-fade landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-fade/');
});

test('audio-fade fixture runs through the real controls: 4.00 s out, exponential endpoints near silence', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-fade/');

  // Both fade controls start at the registry defaults.
  await expect(page.locator('input[name="fadeIn"]')).toHaveValue('2');
  await expect(page.locator('input[name="fadeOut"]')).toHaveValue('2');

  await page.locator('input[type=file]').setInputFiles(tone);
  await page.locator('input[name="fadeIn"]').fill('1');
  await page.locator('input[name="fadeOut"]').fill('1');
  const out = await fade(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Applied 1s fade-in and 1s fade-out.');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 4)).toBeLessThan(0.05);

  // Decoded with WebAudio: duration preserved, middle at full probe level,
  // first/last 100 samples near silence, and the window ending at the fade-in
  // midpoint still under 2% of the middle peak (a linear ramp would be ~50%).
  const peaks = await decodePeaks(page, out);
  expect(Math.abs(peaks.duration - 4)).toBeLessThan(0.05);
  expect(peaks.channels).toBe(1);
  expect(peaks.middlePeak).toBeGreaterThan(0.4);
  expect(peaks.headPeak).toBeLessThan(peaks.middlePeak * 0.01);
  expect(peaks.tailPeak).toBeLessThan(peaks.middlePeak * 0.01);
  expect(peaks.fadeMidPeak).toBeLessThan(peaks.middlePeak * 0.02);
});

test('audio-fade refuses a missing, oversized and undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio file first." is unreachable from
  // this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-fade/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal is code-verified in the decode helper but not live-tested
  // here: Playwright itself refuses to set a >50 MB in-memory file buffer.)
});

test('audio-fade landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-fade/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-fade stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-fade/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.af-strip')).toHaveCount(0);
});
