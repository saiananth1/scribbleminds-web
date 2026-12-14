import { expectPublicGuide } from './public-guide';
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

test('audio-joiner landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/audio-joiner/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/audio-joiner\/$/);
  await expect(page.getByRole('heading', { name: 'Audio Joiner', level: 1 })).toBeVisible();

  for (const id of ['join-steps', 'worked-example', 'order-and-mismatches', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe clips really are the recorded mono 22,050 Hz tones.
  const p1 = await readFile(part1);
  const p2 = await readFile(part2);
  expect(p1.length).toBe(44144);
  expect(p2.length).toBe(66194);
  expect(parseWav(p1)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 22050, duration: 1 });
  expect(parseWav(p2)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 33075, duration: 1.5 });

  // Steps quote the real controls; the worked example carries the probe arithmetic.
  const steps = page.locator('.aj-steps');
  await expect(steps).toContainText('Choose files');
  await expect(steps).toContainText('Audio Joiner');
  await expect(steps).toContainText('joined-audio.wav');
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('22,050 + 33,075 = 55,125');
  await expect(worked).toContainText('2.50 s');
  await expect(worked).toContainText('110,294');

  // Order and mismatch limits are stated plainly, with the neighbouring tools linked.
  const mismatches = page.locator('section[aria-labelledby="order-and-mismatches"]');
  await expect(mismatches).toContainText('no move or drag reorder control');
  await expect(mismatches).toContainText('no gap or crossfade setting');
  await expect(mismatches).toContainText('silent in the channel it does not have');
  await expect(mismatches).toContainText('not duplicated into both channels');
  await expect(mismatches.locator('a[href="/media-tools/audio-inspector/"]')).toBeVisible();
  await expect(mismatches.locator('a[href="/media-tools/audio-fade/"]')).toBeVisible();
  await expect(steps).toContainText('.mp3');

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.aj-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('first 20');
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('extension list');
  expect(requirementsText).toContain('16-bit PCM WAV');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose two or more audio files to join.');
  await expect(failures).toContainText('Choose an audio/media file up to 50 MB.');
  await expect(failures).toContainText('Could not decode audio in this browser.');
  await expect(failures).toContainText('Joined audio would exceed the 100 MB output ceiling.');

  // The guide itself makes none of the banned trust claims.
  const guideText = (await page.locator('.tool-marketing-stack').textContent()) ?? '';
  expect(guideText).not.toMatch(/runs in your browser|no sign-?up required|original stays intact|no uploads required|zero uploads/i);

  // Visible FAQs and structured data align (this slug currently has no FAQ entries).
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (faqNode) {
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
      await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
    );
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
      await page.locator('.faq-answer p').allTextContents(),
    );
  } else {
    await expect(page.locator('.faq-item')).toHaveCount(0);
  }

  expect(uploads).toEqual([]);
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
