import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/audio-speed-probe/probe.mjs):
// tone-2s.wav is a 2.00 s mono 440 Hz tone at half full scale, 22,050 Hz
// (44,100 frames, 88,244 bytes). The probe mirrors the processor's
// clamp(0.1, 4, factor) and round(frames / factor) arithmetic and records,
// at the default 1.25x: 35,280 frames, 1.60 s, pitch 440 x 1.25 = 550 Hz,
// and 70,604 bytes in probe arithmetic at the fixture rate.
const tone = fileURLToPath(new URL('./fixtures/examples/audio-speed/tone-2s.wav', import.meta.url));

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

async function speed(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download tone-2s-sped.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('tone-2s-sped.wav');
  return readFile((await download.path())!);
}

// Decode the downloaded WAV with WebAudio in the page and report its
// duration plus a zero-crossing pitch estimate from the middle of the
// clip, so the pitch-shift claim is checked on rendered samples.
async function decodeSpeed(page: Page, buffer: Buffer) {
  return page.evaluate(async (base64: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const data = decoded.getChannelData(0);
      const sr = decoded.sampleRate;
      let peak = 0;
      for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
      const from = Math.floor(decoded.duration * 0.1 * sr);
      const to = Math.floor(decoded.duration * 0.9 * sr);
      let crossings = 0;
      for (let i = from + 1; i < to; i += 1) {
        if (data[i - 1] < 0 && data[i] >= 0) crossings += 1;
      }
      const windowSec = (to - from) / sr;
      return {
        duration: decoded.duration,
        sampleRate: sr,
        channels: decoded.numberOfChannels,
        peak,
        pitchHz: windowSec > 0 ? crossings / windowSec : 0,
      };
    } finally {
      await ctx.close();
    }
  }, buffer.toString('base64'));
}

test('audio-speed landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-speed/');
});

test('audio-speed fixture runs through the real controls: 2.00 s at 1.25x out is 1.60 s at 550 Hz', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-speed/');

  // Factor starts at the registry default used in the worked example.
  await expect(page.locator('input[name="factor"]')).toHaveValue('1.25');

  await page.locator('input[type=file]').setInputFiles(tone);
  const out = await speed(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Played at 1.25× speed (pitch shifts with speed).');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 1.6)).toBeLessThan(0.05);

  // Decoded with WebAudio: duration follows 2.00 / 1.25 = 1.60 s and the
  // rendered pitch is 440 x 1.25 = 550 Hz, not the original 440 Hz.
  const decoded = await decodeSpeed(page, out);
  expect(Math.abs(decoded.duration - 1.6)).toBeLessThan(0.05);
  expect(decoded.channels).toBe(1);
  expect(decoded.peak).toBeGreaterThan(0.3);
  expect(Math.abs(decoded.pitchHz - 550)).toBeLessThan(30);
});

test('audio-speed refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio file first." is unreachable from
  // this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-speed/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal is code-verified in the decode helper but not live-tested
  // here: Playwright itself refuses to set a >50 MB in-memory file buffer.)
});

test('audio-speed landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-speed/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-speed stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-speed/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.as-strip')).toHaveCount(0);
});
