import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixtures (generated in .scratch/audio-joiner-probe/probe.mjs):
// part-1-440hz.wav is 1.00 s mono at 22,050 Hz (22,050 frames, 44,144 bytes);
// part-2-880hz.wav is 1.50 s mono at 22,050 Hz (33,075 frames, 66,194 bytes).
// The tones make the joined order audible in the samples: 440 Hz first, then 880 Hz.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/audio-joiner/${name}`, import.meta.url));
const part1 = example('part-1-440hz.wav');
const part2 = example('part-2-880hz.wav');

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

function monoSamples(buffer: Buffer, sampleRate: number) {
  const frames = (buffer.length - 44) / 2;
  return Array.from({ length: frames }, (_, i) => buffer.readInt16LE(44 + i * 2) / 32768);
}

function goertzel(samples: number[], sampleRate: number, targetFreq: number) {
  const coeff = 2 * Math.cos((2 * Math.PI * targetFreq) / sampleRate);
  let s0 = 0, s1 = 0, s2 = 0;
  for (const v of samples) {
    s0 = v + coeff * s1 - s2;
    s2 = s1; s1 = s0;
  }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2));
}

function segment(samples: number[], sampleRate: number, fromSec: number, toSec: number) {
  return samples.slice(Math.floor(fromSec * sampleRate), Math.floor(toSec * sampleRate));
}

async function join(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download joined-audio.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('joined-audio.wav');
  return readFile((await download.path())!);
}

test('audio-joiner landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-joiner/');
});

test('audio-joiner fixtures run through the real controls: 1.00 s + 1.50 s = 2.50 s, selection order preserved', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-joiner/');
  await page.locator('input[type=file]').setInputFiles([part1, part2]);
  const joined = await join(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Joined 2 file(s) into 1-channel WAV (2.50s).');

  const wav = parseWav(joined);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(wav.dataBytes).toBe(joined.length - 44);
  expect(Math.abs(wav.duration - 2.5)).toBeLessThan(0.05);

  // 440 Hz dominates the first clip and 880 Hz the second, in the chosen order.
  const samples = monoSamples(joined, wav.sampleRate);
  const first = segment(samples, wav.sampleRate, 0.1, 0.9);
  const tail = segment(samples, wav.sampleRate, 1.7, 2.4);
  expect(goertzel(first, wav.sampleRate, 440)).toBeGreaterThan(goertzel(first, wav.sampleRate, 880) * 3);
  expect(goertzel(tail, wav.sampleRate, 880)).toBeGreaterThan(goertzel(tail, wav.sampleRate, 440) * 3);

  // Choosing the same files in the reverse order reverses the segments.
  await page.goto('/media-tools/audio-joiner/');
  await page.locator('input[type=file]').setInputFiles([part2, part1]);
  const reversed = await join(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Joined 2 file(s) into 1-channel WAV (2.50s).');
  const revWav = parseWav(reversed);
  expect(revWav.channels).toBe(1);
  expect(Math.abs(revWav.duration - 2.5)).toBeLessThan(0.05);
  const revSamples = monoSamples(reversed, revWav.sampleRate);
  const revFirst = segment(revSamples, revWav.sampleRate, 0.1, 0.9);
  const revTail = segment(revSamples, revWav.sampleRate, 1.7, 2.4);
  expect(goertzel(revFirst, revWav.sampleRate, 880)).toBeGreaterThan(goertzel(revFirst, revWav.sampleRate, 440) * 3);
  expect(goertzel(revTail, revWav.sampleRate, 440)).toBeGreaterThan(goertzel(revTail, revWav.sampleRate, 880) * 3);
});

test('audio-joiner refuses a single file and an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-joiner/');
  await page.locator('input[type=file]').setInputFiles([part1]);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose two or more audio files to join.');
  await expect(page.getByRole('link', { name: 'Download joined-audio.wav' })).toHaveCount(0);

  // A non-audio payload named .wav is refused as undecodable, even beside a valid clip.
  await page.goto('/media-tools/audio-joiner/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') },
    { name: 'part-2-880hz.wav', mimeType: 'audio/wav', buffer: await readFile(part2) },
  ]);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: 'Download joined-audio.wav' })).toHaveCount(0);
});

test('audio-joiner landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-joiner/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-joiner stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-joiner/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.aj-strip')).toHaveCount(0);
});
