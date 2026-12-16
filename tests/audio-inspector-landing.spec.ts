import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixtures (generated in .scratch/audio-inspector-probe/probe.mjs):
// mono-22050-440hz.wav is 1.00 s mono at 22,050 Hz (22,050 frames, 44,144 bytes, 440 Hz at half level);
// stereo-44100.wav is 1.50 s stereo at 44,100 Hz (66,150 frames, 264,644 bytes, left quarter level,
// right half level); silent-48000.wav is 0.50 s of silence at 48,000 Hz (24,000 frames, 48,044 bytes).
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/audio-inspector/${name}`, import.meta.url));
const mono = example('mono-22050-440hz.wav');
const stereo = example('stereo-44100.wav');
const silent = example('silent-48000.wav');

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

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

// Independent mirror of the processor: decode the same bytes with a fresh
// AudioContext (as the tool does) and recompute peak/RMS from the decoded
// samples. This pins the Sample rate row to the decoding context's rate,
// which may differ from the file header rate after resampling.
async function decodeExpected(page: Page, bytes: Buffer) {
  return page.evaluate(async (values: number[]) => {
    const ctx = new AudioContext();
    try {
      const buf = await ctx.decodeAudioData(new Uint8Array(values).buffer);
      let peak = 0;
      let sumSq = 0;
      let count = 0;
      for (let c = 0; c < buf.numberOfChannels; c += 1) {
        const ch = buf.getChannelData(c);
        for (let i = 0; i < ch.length; i += 1) {
          peak = Math.max(peak, Math.abs(ch[i]));
          sumSq += ch[i] * ch[i];
          count += 1;
        }
      }
      const rms = count ? Math.sqrt(sumSq / count) : 0;
      return {
        duration: `${buf.duration.toFixed(3)} seconds`,
        sampleRate: `${buf.sampleRate} Hz`,
        channels: String(buf.numberOfChannels),
        peak: peak.toFixed(4),
        peakValue: peak,
        rms: rms.toFixed(4),
        rmsValue: rms,
        loudness: rms > 0 ? `${(20 * Math.log10(rms)).toFixed(1)} dB` : '— (silent)',
      };
    } finally {
      await ctx.close();
    }
  }, Array.from(bytes));
}

async function inspect(page: Page, fixture: string) {
  await page.goto('/media-tools/audio-inspector/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output] table')).toBeVisible({ timeout: 60000 });
  const rows = await outputRows(page);
  return Object.fromEntries(rows.slice(1).map(([label, value]) => [label, value]));
}

test('audio-inspector landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-inspector/');
});

test('audio-inspector fixtures run through the real controls: duration, rate and channel rows from the decoded samples', async ({ page }) => {
  test.setTimeout(90_000);

  // Stereo 44,100 Hz probe: pooled peak/RMS across both channels.
  const stereoBytes = await readFile(stereo);
  const stereoRows = await inspect(page, stereo);
  await expect(page.locator('[data-wb-meta]')).toContainText('stereo-44100.wav · 1.50s · peak');
  const stereoExpected = await decodeExpected(page, stereoBytes);
  expect(stereoRows.Duration).toBe('1.500 seconds');
  expect(stereoRows.Duration).toBe(stereoExpected.duration);
  expect(stereoRows.Channels).toBe('2');
  expect(stereoRows.Channels).toBe(stereoExpected.channels);
  expect(stereoRows['Sample rate']).toBe(stereoExpected.sampleRate);
  expect(stereoRows['Sample rate']).toMatch(/^\d+ Hz$/);
  expect(stereoRows['Peak amplitude']).toBe(stereoExpected.peak);
  expect(Math.abs(Number.parseFloat(stereoRows['Peak amplitude']) - 0.5)).toBeLessThan(0.01);
  expect(stereoRows['RMS level']).toBe(stereoExpected.rms);
  expect(Math.abs(Number.parseFloat(stereoRows['RMS level']) - 0.2795)).toBeLessThan(0.01);
  expect(stereoRows['Approx. loudness (dBFS RMS)']).toBe(stereoExpected.loudness);
  expect(stereoRows['File size']).toBe('258.4 KB');
  expect(stereoRows['Declared type']?.length).toBeGreaterThan(0);

  // Mono 22,050 Hz probe.
  const monoBytes = await readFile(mono);
  const monoRows = await inspect(page, mono);
  await expect(page.locator('[data-wb-meta]')).toContainText('mono-22050-440hz.wav · 1.00s · peak');
  const monoExpected = await decodeExpected(page, monoBytes);
  expect(monoRows.Duration).toBe('1.000 seconds');
  expect(monoRows.Duration).toBe(monoExpected.duration);
  expect(monoRows.Channels).toBe('1');
  expect(monoRows['Sample rate']).toBe(monoExpected.sampleRate);
  expect(Math.abs(Number.parseFloat(monoRows['Peak amplitude']) - 0.5)).toBeLessThan(0.01);
  expect(Math.abs(Number.parseFloat(monoRows['RMS level']) - 0.3535)).toBeLessThan(0.01);
  expect(monoRows['File size']).toBe('43.1 KB');

  // Silent probe: zero levels and the silent loudness wording, not an error.
  const silentRows = await inspect(page, silent);
  expect(silentRows.Duration).toBe('0.500 seconds');
  expect(silentRows.Channels).toBe('1');
  expect(silentRows['Peak amplitude']).toBe('0.0000');
  expect(silentRows['RMS level']).toBe('0.0000');
  expect(silentRows['Approx. loudness (dBFS RMS)']).toBe('— (silent)');
  expect(silentRows['File size']).toBe('46.9 KB');
});

test('audio-inspector refuses an undecodable file with no result table', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-inspector/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('not audio'),
  });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode this media file in the current browser.');
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
});

test('audio-inspector landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-inspector/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-inspector stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-inspector/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ai-table')).toHaveCount(0);
});
