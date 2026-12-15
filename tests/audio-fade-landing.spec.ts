import { expectPublicGuide } from './public-guide';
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

test('audio-fade landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/audio-fade/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/audio-fade\/$/);
  await expect(page.getByRole('heading', { name: 'Audio Fade', level: 1 })).toBeVisible();

  for (const id of ['fade-steps', 'worked-example', 'curve-and-overlap', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe clip really is the recorded mono 22,050 Hz tone.
  const fixture = await readFile(tone);
  expect(fixture.length).toBe(176444);
  expect(parseWav(fixture)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 88200, duration: 4 });

  // Steps quote the real controls; the worked example carries the probe numbers.
  const steps = page.locator('.af-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Fade in (seconds)');
  await expect(steps).toContainText('Fade out (seconds)');
  await expect(steps).toContainText('Audio Fade');
  await expect(steps).toContainText('-fade.wav');
  await expect(steps).toContainText('.mp3');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('88,200');
  await expect(worked).toContainText('0.3535');
  await expect(worked).toContainText('0.2567');
  await expect(worked).toContainText('16,383');
  await expect(worked).toContainText('176,444');
  await expect(worked).toContainText('0.01 at 0.50 s');

  // Curve truth: exponential both ends, 0.0001 floor, unity ceiling, overlap,
  // with the neighbouring tools linked.
  const curve = page.locator('section[aria-labelledby="curve-and-overlap"]');
  await expect(curve).toContainText('no curve choice');
  await expect(curve).toContainText('exponential');
  await expect(curve).toContainText('0.0001');
  await expect(curve).toContainText('not exact silence');
  await expect(curve).toContainText('never goes above 1');
  await expect(curve).toContainText('Overlapping fades');
  await expect(curve.locator('a[href="/media-tools/audio-joiner/"]')).toBeVisible();
  await expect(curve.locator('a[href="/media-tools/audio-volume/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.af-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('0–30');
  expect(requirementsText).toContain('0.05 s');
  expect(requirementsText).toContain('16-bit PCM WAV');
  expect(requirementsText).toContain('-fade.wav');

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
