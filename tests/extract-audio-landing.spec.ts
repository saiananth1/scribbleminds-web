import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixtures (generated in .scratch/extract-audio-probe/probe.mjs, which mirrors
// the processor in src/tools/suite/media-extras.ts with the same browser APIs):
// - tone-440hz-2s.wav: 2.00 s mono 440 Hz tone at 22,050 Hz (44,100 frames,
//   88,244 bytes). Declared audio/wav, it takes the decodeAudioData -> WAV path.
//   The probe decoded it in Chromium at a 48,000 Hz context rate with the
//   duration unchanged, so live asserts check duration/channels/bits/header
//   consistency and the tone itself, not a particular decoded rate.
// - clip-audio.webm / clip-silent.webm: 320x180 WebM clips recorded with
//   canvas.captureStream (+ a 440 Hz oscillator track for the first). The probe
//   mirror of the processor's video path stops the silent clip at
//   "This browser could not access the video audio track for extraction." and
//   stops the audio clip at MediaRecorder.start() in Chromium: every mime the
//   processor tries ('audio/webm;codecs=opus' first) throws NotSupportedError
//   there, while a default mime captures the tone fine (decoded peak 0.508).
//   WebM recording sizes vary per run, so only headers/structure are asserted.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/extract-audio/${name}`, import.meta.url));
const tone = example('tone-440hz-2s.wav');
const clipAudio = example('clip-audio.webm');
const clipSilent = example('clip-silent.webm');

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
  const channels = buffer.readUInt16LE(22);
  const frames = (buffer.length - 44) / (2 * channels);
  return Array.from({ length: frames }, (_, i) => buffer.readInt16LE(44 + (i * channels + channel) * 2) / 32768);
}

function goertzel(samples: number[], sampleRate: number, targetFreq: number) {
  const coeff = 2 * Math.cos((2 * Math.PI * targetFreq) / sampleRate);
  let s0 = 0, s1 = 0, s2 = 0;
  for (const v of samples) {
    const s = v + coeff * s1 - s2;
    s2 = s1; s1 = s; s0 = s;
  }
  return Math.sqrt(Math.max(0, s0 * s0 + s1 * s1 - coeff * s0 * s1));
}

async function runAndDownload(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('extract-audio landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/extract-audio/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/extract-audio\/$/);
  await expect(page.getByRole('heading', { name: 'Extract Audio', level: 1 })).toBeVisible();

  for (const id of ['extract-steps', 'worked-example', 'two-outputs', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe fixtures really are the recorded clips, with the quoted header facts.
  const wav = await readFile(tone);
  expect(wav.length).toBe(88244);
  expect(parseWav(wav)).toMatchObject({ riffSize: 88236, audioFormat: 1, channels: 1, sampleRate: 22050, byteRate: 44100, blockAlign: 2, bits: 16, dataBytes: 88200, frames: 44100, duration: 2 });
  for (const clip of [clipAudio, clipSilent]) {
    const bytes = await readFile(clip);
    expect(bytes.length).toBeGreaterThan(1000);
    expect(bytes.subarray(0, 4).toString('hex')).toBe('1a45dfa3'); // EBML: a real WebM container
  }

  // Steps quote the real controls; there are no other fields to quote.
  const steps = page.locator('.ea-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('.mp3');
  await expect(steps).toContainText('.mkv');
  await expect(steps).toContainText('Extract Audio');
  await expect(steps).toContainText('-audio.webm');
  await expect(steps).toContainText('-audio.m4a');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('88,244');
  await expect(worked).toContainText('88,200');
  await expect(worked).toContainText('88,236');
  await expect(worked).toContainText('44,100');
  await expect(worked).toContainText('Exported 2.00s of audio as WAV.');
  await expect(worked).toContainText('decoded buffer');

  // The two paths and their recorder truths, with neighbours linked.
  const two = page.locator('section[aria-labelledby="two-outputs"]');
  await expect(two).toContainText('declared type chooses the path');
  await expect(two).toContainText('audio/webm;codecs=opus');
  await expect(two).toContainText('120 seconds');
  await expect(two).toContainText('not guaranteed to start');
  await expect(two.locator('a[href="/media-tools/mute-video/"]')).toBeVisible();
  await expect(two.locator('a[href="/media-tools/audio-inspector/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.ea-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('120');
  expect(requirementsText).toContain('audio/webm;codecs=opus');
  expect(requirementsText).toContain('-audio.m4a');
  expect(requirementsText).toContain('archive.tar.wav');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose an audio or video file first.');
  await expect(failures).toContainText('Choose an audio/media file up to 50 MB.');
  await expect(failures).toContainText('Could not decode audio in this browser.');
  await expect(failures).toContainText('Output WAV exceeds the 100 MB browser memory ceiling.');
  await expect(failures).toContainText('Could not decode this media file in the current browser.');
  await expect(failures).toContainText('This file has no video track and could not be decoded as audio.');
  await expect(failures).toContainText('This browser could not access the video audio track for extraction.');
  await expect(failures).toContainText('error starting the MediaRecorder');
  await expect(failures).toContainText('Could not seek to 0.00s.');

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

test('extract-audio WAV fixture runs through the real controls: decoded WAV out, tone preserved', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/extract-audio/');
  await page.locator('input[type=file]').setInputFiles(tone);
  const out = await runAndDownload(page, 'tone-440hz-2s.wav');
  await expect(page.locator('[data-wb-meta]')).toContainText('Exported 2.00s of audio as WAV.');

  const wav = parseWav(out);
  expect(wav.audioFormat).toBe(1);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(wav.blockAlign).toBe(2);
  expect(wav.byteRate).toBe(wav.sampleRate * 2);
  expect(wav.dataBytes).toBe(out.length - 44);
  expect(wav.riffSize).toBe(out.length - 8);
  expect(Math.abs(wav.duration - 2)).toBeLessThan(0.05);

  // The exported samples are still the 440 Hz tone, not silence or another clip.
  const samples = channelSamples(out, 0);
  const middle = samples.slice(Math.floor(0.5 * wav.sampleRate), Math.floor(1.5 * wav.sampleRate));
  expect(goertzel(middle, wav.sampleRate, 440)).toBeGreaterThan(goertzel(middle, wav.sampleRate, 880) * 3);

  // (The >50 MB input refusal and the 100 MB output ceiling are code-verified in
  // the decode helper / WAV writer but not live-tested here: Playwright refuses
  // a >50 MB in-memory file buffer, as in the neighbouring audio specs.)
});

test('extract-audio refuses undecodable audio and video payloads with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio or video file first." is
  // unreachable from this UI (guide quotes it from code).

  // A non-audio payload declared audio/wav is refused as undecodable.
  await page.goto('/media-tools/extract-audio/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // A non-video payload declared video/mp4 is refused at the video load step.
  await page.goto('/media-tools/extract-audio/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode this media file in the current browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('extract-audio silent video stops at the audio-track check in Chromium', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'probe mirror verified the captureStream audio-track check in Chromium only');
  test.setTimeout(90_000);
  await page.goto('/media-tools/extract-audio/');
  await page.locator('input[type=file]').setInputFiles(clipSilent);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('This browser could not access the video audio track for extraction.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('extract-audio video with sound either captures decodably or stops at recorder start in Chromium', async ({ page, browserName }) => {
  // Probe-proven Chromium behaviour (.scratch/extract-audio-probe): the processor's
  // first-choice recorder mime throws NotSupportedError at start() on the captured
  // track, so no download is produced. If a Chromium build starts the recorder,
  // the same run must instead deliver a decodable audio file. Either outcome is
  // asserted strictly; a silent or misnamed file fails both branches.
  test.skip(browserName !== 'chromium', 'probe mirror verified the video capture path in Chromium only');
  test.setTimeout(150_000);
  await page.goto('/media-tools/extract-audio/');
  await page.locator('input[type=file]').setInputFiles(clipAudio);
  await page.locator('[data-wb-run]').click();

  const downloadLink = page.getByRole('link', { name: /^Download clip-audio-audio\.(webm|m4a)$/ });
  let captured = true;
  try {
    await expect(downloadLink).toBeVisible({ timeout: 60_000 });
  } catch {
    captured = false;
  }

  if (!captured) {
    await expect(page.getByRole('alert')).toContainText(/MediaRecorder/);
    await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
    return;
  }

  await expect(page.locator('[data-wb-meta]')).toContainText('Extracted the audio track (');
  await expect(page.locator('[data-wb-meta]')).toContainText('s max capture).');
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  const filename = download.suggestedFilename();
  expect(filename).toMatch(/^clip-audio-audio\.(webm|m4a)$/);
  const bytes = await readFile((await download.path())!);
  expect(bytes.length).toBeGreaterThan(1000);
  if (filename.endsWith('.webm')) {
    expect(bytes.subarray(0, 4).toString('hex')).toBe('1a45dfa3'); // EBML container
  } else {
    expect(bytes.subarray(4, 8).toString()).toBe('ftyp'); // MP4/M4A container
  }

  // The captured audio decodes back to the probe tone (peak well above silence).
  const decoded = await page.evaluate(async (base64: string) => {
    const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    try {
      const buf = await ctx.decodeAudioData(data.buffer.slice(0));
      const channel = buf.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < channel.length; i += 1) peak = Math.max(peak, Math.abs(channel[i]));
      return { duration: buf.duration, channels: buf.numberOfChannels, peak };
    } finally {
      await ctx.close();
    }
  }, bytes.toString('base64'));
  expect(decoded.channels).toBeGreaterThanOrEqual(1);
  expect(Math.abs(decoded.duration - 1.55)).toBeLessThan(0.6);
  expect(decoded.peak).toBeGreaterThan(0.1);
});

test('extract-audio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/extract-audio/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for extract-audio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/extract-audio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ea-strip')).toHaveCount(0);
});
