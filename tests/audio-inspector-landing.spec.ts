import { expectPublicGuide } from './public-guide';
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

test('audio-inspector landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/audio-inspector/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/audio-inspector\/$/);
  await expect(page.getByRole('heading', { name: 'Audio Inspector', level: 1 })).toBeVisible();

  for (const id of ['inspect-steps', 'worked-example', 'reading-rows', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe files really are the recorded PCM fixtures.
  const m = await readFile(mono);
  const s = await readFile(stereo);
  const z = await readFile(silent);
  expect(m.length).toBe(44144);
  expect(s.length).toBe(264644);
  expect(z.length).toBe(48044);
  expect(parseWav(m)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 22050, duration: 1 });
  expect(parseWav(s)).toMatchObject({ channels: 2, sampleRate: 44100, bits: 16, frames: 66150, duration: 1.5 });
  expect(parseWav(z)).toMatchObject({ channels: 1, sampleRate: 48000, bits: 16, frames: 24000, duration: 0.5 });

  // Steps quote the real controls and picker extensions.
  const steps = page.locator('.ai-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Audio Inspector');
  await expect(steps).toContainText('.mp3');
  await expect(steps).toContainText('.mkv');

  // The worked example carries the probe arithmetic, honestly including
  // that the Sample rate row repeats the decoded buffer's rate.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('22,050 ÷ 22,050 = 1.000 seconds');
  await expect(worked).toContainText('66,150 ÷ 44,100 = 1.500 seconds');
  await expect(worked).toContainText('0.3535');
  await expect(worked).toContainText('0.2795');
  await expect(worked).toContainText('-11.1 dB');
  await expect(worked).toContainText('— (silent)');
  await expect(worked).toContainText('258.4 KB');
  await expect(worked).toContainText('context rate');

  // What is not reported is stated plainly, with neighbouring tools linked.
  const reading = page.locator('section[aria-labelledby="reading-rows"]');
  await expect(reading).toContainText('bit depth');
  await expect(reading).toContainText('bitrate');
  await expect(reading).toContainText('per-channel');
  await expect(reading).toContainText('LUFS');
  await expect(reading.locator('a[href="/media-tools/audio-waveform/"]')).toBeVisible();
  await expect(reading.locator('a[href="/media-tools/video-inspector/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.ai-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('decodeAudioData');
  expect(requirementsText).toContain('Video fallback');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose an audio or video file first.');
  await expect(failures).toContainText('Could not decode this media file in the current browser.');
  await expect(failures).toContainText('Choose an audio/media file up to 50 MB.');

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
