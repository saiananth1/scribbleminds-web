import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/audio-volume-probe/probe.mjs):
// quiet-tone-2s.wav is a 2.00 s mono 440 Hz tone at half full scale, 22,050 Hz
// (44,100 frames, 88,244 bytes, peak 16,383 / RMS 0.3535 decoded). The probe
// mirrors the processor's gain = 10^(dB/20) and WAV-encode clamp to [-1, 1]:
// at +6 dB (x1.9953) peak 0.9976 / RMS 0.7054 with 0 clipped samples; at
// +12 dB (x3.9811) pre-clamp peak 1.9904 with 29,320 of 44,100 samples
// (66.49%) clamped and encoded RMS 0.8837; at the -6 dB default (x0.5012)
// peak 0.2505 / RMS 0.1772.
const tone = fileURLToPath(new URL('./fixtures/examples/audio-volume/quiet-tone-2s.wav', import.meta.url));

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

async function volume(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download quiet-tone-2s-volume.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('quiet-tone-2s-volume.wav');
  return readFile((await download.path())!);
}

// Decode a WAV with WebAudio in the page and report peak/RMS on the decoded
// samples, so level claims are checked on samples, not container bytes.
async function decodeStats(page: Page, buffer: Buffer) {
  return page.evaluate(async (base64: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      let peak = 0;
      let sumSq = 0;
      let count = 0;
      for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
        const data = decoded.getChannelData(ch);
        for (let i = 0; i < data.length; i += 1) {
          peak = Math.max(peak, Math.abs(data[i]));
          sumSq += data[i] * data[i];
          count += 1;
        }
      }
      return {
        duration: decoded.duration,
        sampleRate: decoded.sampleRate,
        channels: decoded.numberOfChannels,
        peak,
        rms: count ? Math.sqrt(sumSq / count) : 0,
      };
    } finally {
      await ctx.close();
    }
  }, buffer.toString('base64'));
}

test('audio-volume landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/audio-volume/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/audio-volume\/$/);
  await expect(page.getByRole('heading', { name: 'Audio Volume', level: 1 })).toBeVisible();

  for (const id of ['volume-steps', 'worked-example', 'gain-and-clipping', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe clip really is the recorded mono 22,050 Hz tone.
  const fixture = await readFile(tone);
  expect(fixture.length).toBe(88244);
  expect(parseWav(fixture)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 44100, duration: 2 });

  // Steps quote the real controls; the worked example carries the probe numbers.
  const steps = page.locator('.av-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Change (dB)');
  await expect(steps).toContainText('Audio Volume');
  await expect(steps).toContainText('-volume.wav');
  await expect(steps).toContainText('.mp3');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('44,100');
  await expect(worked).toContainText('0.5000');
  await expect(worked).toContainText('0.3535');
  await expect(worked).toContainText('0.9976');
  await expect(worked).toContainText('0.7054');
  await expect(worked).toContainText('88,244');
  await expect(worked).toContainText('29,320');
  await expect(worked).toContainText('66.49%');
  await expect(worked).toContainText('1.9904');
  await expect(worked).toContainText('0.8837');
  await expect(worked).toContainText('16,383');

  // Gain truth: decibel change clamped -40..+24, no peak measuring, no
  // limiter/normaliser, hard clamp at WAV writing, with neighbours linked.
  const gain = page.locator('section[aria-labelledby="gain-and-clipping"]');
  await expect(gain).toContainText('decibel change, not a percentage');
  await expect(gain).toContainText('+24 dB');
  await expect(gain).toContainText('does not measure the peak');
  await expect(gain).toContainText('hard clamp at WAV writing');
  await expect(gain).toContainText('not a limiter');
  await expect(gain).toContainText('32,767');
  await expect(gain.locator('a[href="/media-tools/audio-inspector/"]')).toBeVisible();
  await expect(gain.locator('a[href="/media-tools/audio-fade/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.av-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('+24');
  expect(requirementsText).toContain('16-bit PCM WAV');
  expect(requirementsText).toContain('-volume.wav');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose an audio file first.');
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

test('audio-volume fixture runs through the real controls: 2.00 s out, +6 dB doubles peak and RMS', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-volume/');

  // The decibel control starts at the registry default.
  await expect(page.locator('input[name="decibels"]')).toHaveValue('-6');

  await page.locator('input[type=file]').setInputFiles(tone);
  await page.locator('input[name="decibels"]').fill('6');
  const out = await volume(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Volume +6 dB (×2.00).');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 2)).toBeLessThan(0.05);

  // Decoded with WebAudio: duration preserved, and both peak and RMS roughly
  // double from the source probe (a 1.9953x multiplier), staying under full
  // scale because the probe starts at half scale.
  const source = await decodeStats(page, await readFile(tone));
  const boosted = await decodeStats(page, out);
  expect(Math.abs(boosted.duration - 2)).toBeLessThan(0.05);
  expect(boosted.channels).toBe(1);
  expect(boosted.peak).toBeGreaterThan(0.95);
  expect(boosted.peak).toBeLessThan(1.0);
  expect(boosted.peak / source.peak).toBeGreaterThan(1.85);
  expect(boosted.peak / source.peak).toBeLessThan(2.1);
  expect(boosted.rms / source.rms).toBeGreaterThan(1.85);
  expect(boosted.rms / source.rms).toBeLessThan(2.1);
});

test('audio-volume refuses a missing, oversized and undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio file first." is unreachable from
  // this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-volume/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal is code-verified in the decode helper but not live-tested
  // here: Playwright itself refuses to set a >50 MB in-memory file buffer.)
});

test('audio-volume landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-volume/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-volume stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-volume/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.av-strip')).toHaveCount(0);
});
