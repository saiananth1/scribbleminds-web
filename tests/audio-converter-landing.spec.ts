import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixtures (generated in .scratch/audio-converter-probe/probe.mjs):
// tone-440hz-2s.wav is 2.00 s mono at 22,050 Hz (44,100 frames, 88,244 bytes);
// tone-stereo-1s.wav is 1.00 s stereo at 44,100 Hz (44,100 frames per channel,
// 176,444 bytes; left 440 Hz at quarter level, right 880 Hz at half level).
// The probe mirrors encodeWavPcm16 header/frame math in plain JS. Browser
// decoding of compressed formats is code-derived only (decodeAudioData ->
// 16-bit PCM at the decoded buffer's rate/channels); the live runs below use
// WAV inputs and assert duration, channels, bits and header consistency, not
// a particular decoded sample rate, which depends on the decoding context.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/audio-converter/${name}`, import.meta.url));
const mono = example('tone-440hz-2s.wav');
const stereo = example('tone-stereo-1s.wav');

function parseWav(buffer: Buffer) {
  expect(buffer.subarray(0, 4).toString()).toBe('RIFF');
  expect(buffer.subarray(8, 12).toString()).toBe('WAVE');
  const riffSize = buffer.readUInt32LE(4);
  const audioFormat = buffer.readUInt16LE(20);
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const byteRate = buffer.readUInt32LE(28);
  const blockAlign = buffer.readUInt16LE(32);
  const bits = buffer.readUInt16LE(34);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  return { riffSize, audioFormat, channels, sampleRate, byteRate, blockAlign, bits, dataBytes, frames, duration: frames / sampleRate };
}

function channelSamples(buffer: Buffer, channel: number) {
  const frames = (buffer.length - 44) / (2 * buffer.readUInt16LE(22));
  return Array.from({ length: frames }, (_, i) => buffer.readInt16LE(44 + (i * buffer.readUInt16LE(22) + channel) * 2) / 32768);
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

async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('audio-converter landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/audio-converter/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/audio-converter\/$/);
  await expect(page.getByRole('heading', { name: 'Audio to WAV Converter', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'worked-example', 'size-and-quality', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe clips really are the recorded tones, with the quoted header facts.
  const monoBuf = await readFile(mono);
  const stereoBuf = await readFile(stereo);
  expect(monoBuf.length).toBe(88244);
  expect(stereoBuf.length).toBe(176444);
  expect(parseWav(monoBuf)).toMatchObject({ riffSize: 88236, audioFormat: 1, channels: 1, sampleRate: 22050, byteRate: 44100, blockAlign: 2, bits: 16, dataBytes: 88200, frames: 44100, duration: 2 });
  expect(parseWav(stereoBuf)).toMatchObject({ channels: 2, sampleRate: 44100, byteRate: 176400, blockAlign: 4, bits: 16, dataBytes: 176400, frames: 44100, duration: 1 });

  // Steps quote the real controls; there are no other fields to quote.
  const steps = page.locator('.ac-steps');
  await expect(steps).toContainText('Choose audio or video file');
  await expect(steps).toContainText('Convert to WAV');
  await expect(steps).toContainText('tone-440hz-2s.wav (86.2 KB)');
  await expect(steps).toContainText('song.wav');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('44,100');
  await expect(worked).toContainText('88,200');
  await expect(worked).toContainText('88,244');
  await expect(worked).toContainText('88,236');
  await expect(worked).toContainText('176,400');
  await expect(worked).toContainText('decoded buffer');

  // Size growth and the lossy-source limit are stated plainly, with neighbours linked.
  const size = page.locator('section[aria-labelledby="size-and-quality"]');
  await expect(size).toContainText('10,584,044');
  await expect(size).toContainText('1,440,000');
  await expect(size).toContainText('7.35');
  await expect(size).toContainText('does not gain detail back');
  await expect(size).toContainText('only writes 16-bit PCM');
  await expect(size.locator('a[href="/media-tools/audio-inspector/"]')).toBeVisible();
  await expect(size.locator('a[href="/media-tools/audio-joiner/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.ac-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('26,214,389');
  expect(requirementsText).toContain('105,840,044');
  expect(requirementsText).toContain('16-bit PCM WAV');
  expect(requirementsText).toContain('archive.tar.wav');
  expect(requirementsText).toContain('decodeAudioData');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a local audio or video file first.');
  await expect(failures).toContainText('Choose an audio/media file up to 50 MB.');
  await expect(failures).toContainText('Could not decode audio in this browser.');
  await expect(failures).toContainText('Output WAV exceeds the 100 MB browser memory ceiling.');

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

test('audio-converter fixtures run through the real controls: WAV in, same-name WAV out, decoded facts preserved', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-converter/');
  await page.locator('input[type=file]').setInputFiles(mono);
  const out = await convert(page, 'tone-440hz-2s.wav');
  await expect(page.locator('[data-wb-meta]')).toContainText('Decoded 2.00s (1 ch,');
  await expect(page.locator('[data-wb-meta]')).toContainText('Hz) → 16-bit WAV.');

  const wav = parseWav(out);
  expect(wav.audioFormat).toBe(1);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(wav.blockAlign).toBe(2);
  expect(wav.byteRate).toBe(wav.sampleRate * 2);
  expect(wav.dataBytes).toBe(out.length - 44);
  expect(wav.riffSize).toBe(out.length - 8);
  expect(Math.abs(wav.duration - 2)).toBeLessThan(0.05);

  // The converted samples are still the 440 Hz tone, not silence or another clip.
  const samples = channelSamples(out, 0);
  const middle = samples.slice(Math.floor(0.5 * wav.sampleRate), Math.floor(1.5 * wav.sampleRate));
  expect(goertzel(middle, wav.sampleRate, 440)).toBeGreaterThan(goertzel(middle, wav.sampleRate, 880) * 3);

  // Stereo input stays stereo, with left/right tones in their own channels.
  await page.goto('/media-tools/audio-converter/');
  await page.locator('input[type=file]').setInputFiles(stereo);
  const stereoOut = await convert(page, 'tone-stereo-1s.wav');
  await expect(page.locator('[data-wb-meta]')).toContainText('Decoded 1.00s (2 ch,');

  const stereoWav = parseWav(stereoOut);
  expect(stereoWav.channels).toBe(2);
  expect(stereoWav.bits).toBe(16);
  expect(stereoWav.blockAlign).toBe(4);
  expect(stereoWav.byteRate).toBe(stereoWav.sampleRate * 4);
  expect(stereoWav.dataBytes).toBe(stereoOut.length - 44);
  expect(Math.abs(stereoWav.duration - 1)).toBeLessThan(0.05);

  const left = channelSamples(stereoOut, 0).slice(Math.floor(0.25 * stereoWav.sampleRate), Math.floor(0.75 * stereoWav.sampleRate));
  const right = channelSamples(stereoOut, 1).slice(Math.floor(0.25 * stereoWav.sampleRate), Math.floor(0.75 * stereoWav.sampleRate));
  expect(goertzel(left, stereoWav.sampleRate, 440)).toBeGreaterThan(goertzel(left, stereoWav.sampleRate, 880) * 3);
  expect(goertzel(right, stereoWav.sampleRate, 880)).toBeGreaterThan(goertzel(right, stereoWav.sampleRate, 440) * 3);
});

test('audio-converter refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose a local audio or video file first." is
  // unreachable from this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-converter/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal and the 100 MB output ceiling are code-verified in the
  // decode helper / WAV writer but not live-tested here: Playwright refuses a
  // >50 MB in-memory file buffer, and a decoded file past 100 MB of PCM would
  // need a comparably large fixture.)
});

test('audio-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-converter/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ac-strip')).toHaveCount(0);
});
