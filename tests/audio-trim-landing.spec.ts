import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/audio-trim-probe/probe.mjs):
// tones-4s.wav is a 4.00 s mono clip at 22,050 Hz (88,200 frames, 176,444
// bytes): 397 Hz for 0-1 s, 883 Hz for 1-2 s, 229 Hz for 2-4 s, each at half
// full scale. The probe mirrors the processor's slice arithmetic
// (media-suite.ts, audio-trim): Start 1.10 -> frame 24,255, End 2.60 ->
// frame 57,330, keeping 33,075 frames (1.50 s, 66,194 bytes), with the kept
// samples copied unchanged (no fade), peak 16,383 and RMS 0.3536 preserved.
const tones = fileURLToPath(new URL('./fixtures/examples/audio-trim/tones-4s.wav', import.meta.url));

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

async function trim(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download tones-4s-trimmed.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('tones-4s-trimmed.wav');
  return readFile((await download.path())!);
}

// Decode the downloaded WAV with WebAudio in the page and estimate each
// window's tone by zero crossings, so the kept-span claims are checked on
// decoded samples, not bytes. Output windows: 0.10-0.80 s is inside the
// 883 Hz remainder (0-0.90 s), 1.00-1.40 s inside the 229 Hz part (0.90-1.50 s).
async function decodeTones(page: Page, buffer: Buffer) {
  return page.evaluate(async (base64: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const data = decoded.getChannelData(0);
      const sr = decoded.sampleRate;
      const estimateHz = (fromSec: number, toSec: number) => {
        const from = Math.max(0, Math.floor(fromSec * sr));
        const to = Math.min(data.length, Math.floor(toSec * sr));
        let crossings = 0;
        for (let i = from + 1; i < to; i += 1) {
          if ((data[i - 1] < 0 && data[i] >= 0) || (data[i - 1] >= 0 && data[i] < 0)) crossings += 1;
        }
        return (crossings / 2) / ((to - from) / sr);
      };
      let peak = 0;
      for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
      let head = 0;
      for (let i = 0; i < Math.min(240, data.length); i += 1) head = Math.max(head, Math.abs(data[i]));
      return {
        duration: decoded.duration,
        channels: decoded.numberOfChannels,
        peak,
        headPeak: head,
        firstHz: estimateHz(0.1, 0.8),
        secondHz: estimateHz(1.0, 1.4),
      };
    } finally {
      await ctx.close();
    }
  }, buffer.toString('base64'));
}

test('audio-trim landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-trim/');
});

test('audio-trim fixture runs through the real controls: 1.50 s out, kept tones in order, hard start', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-trim/');

  // Both range controls start at the registry defaults.
  await expect(page.locator('input[name="start"]')).toHaveValue('0');
  await expect(page.locator('input[name="end"]')).toHaveValue('2');

  await page.locator('input[type=file]').setInputFiles(tones);
  await page.locator('input[name="start"]').fill('1.1');
  await page.locator('input[name="end"]').fill('2.6');
  const out = await trim(page);
  await expect(page.locator('[data-wb-meta]')).toContainText(/Trimmed to 1\.50s WAV \(\d+ Hz\)\./);

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 1.5)).toBeLessThan(0.05);

  // Decoded with WebAudio: duration 1.50 s, the 883 Hz remainder first and the
  // 229 Hz tail second (proving the start offset), at source level, starting
  // abruptly rather than fading in.
  const tonesDecoded = await decodeTones(page, out);
  expect(Math.abs(tonesDecoded.duration - 1.5)).toBeLessThan(0.05);
  expect(tonesDecoded.channels).toBe(1);
  expect(Math.abs(tonesDecoded.firstHz - 883)).toBeLessThan(30);
  expect(Math.abs(tonesDecoded.secondHz - 229)).toBeLessThan(15);
  expect(tonesDecoded.peak).toBeGreaterThan(0.45);
  expect(tonesDecoded.headPeak).toBeGreaterThan(0.3);
});

test('audio-trim refuses a reversed range and an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose a local audio or video file first." is
  // unreachable from this UI (guide quotes it from code).

  // A reversed range is refused with the clip duration in the message.
  await page.goto('/media-tools/audio-trim/');
  await page.locator('input[type=file]').setInputFiles(tones);
  await page.locator('input[name="start"]').fill('2.6');
  await page.locator('input[name="end"]').fill('1.1');
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose a valid range within 0–4.00s.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-trim/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB and 100 MB ceiling refusals are code-verified in the decode
  // helper and WAV writer but not live-tested here: Playwright itself refuses
  // to set a >50 MB in-memory file buffer, and the trimmed span here is far
  // below the ceiling.)
});

test('audio-trim clamps an end past the duration to the final frame', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-trim/');
  await page.locator('input[type=file]').setInputFiles(tones);
  await page.locator('input[name="start"]').fill('3.5');
  await page.locator('input[name="end"]').fill('99');
  const out = await trim(page);
  await expect(page.locator('[data-wb-meta]')).toContainText(/Trimmed to 0\.50s WAV \(\d+ Hz\)\./);
  const wav = parseWav(out);
  expect(Math.abs(wav.duration - 0.5)).toBeLessThan(0.05);
});

test('audio-trim landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-trim/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-trim stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-trim/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.at-strip')).toHaveCount(0);
});
