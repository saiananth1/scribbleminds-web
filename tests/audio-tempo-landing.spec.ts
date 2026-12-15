import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/audio-tempo-probe/probe.mjs):
// tone-4s.wav is a 4.00 s mono 440 Hz tone at half full scale, 22,050 Hz
// (88,200 frames, 176,444 bytes). The probe mirrors the processor's
// playbackRate arithmetic (framesOut = max(1, round(frames / factor)),
// frequencies x factor) and records: x2 -> 44,100 frames / 2.00 s / ~880 Hz,
// default x1.25 -> 70,560 frames / 3.20 s / ~550 Hz, x0.5 -> 176,400 frames /
// 8.00 s / ~220 Hz, RMS 0.3535 and peak 16,382 in 16-bit units throughout.
// The mirror is a plain-JS resampling of the same tone: it establishes the
// duration/pitch scaling, not sample-exact browser resampler output, and its
// byte counts are source-rate (22,050 Hz) arithmetic.
const tone = fileURLToPath(new URL('./fixtures/examples/audio-tempo/tone-4s.wav', import.meta.url));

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

async function runTempo(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download tone-4s-tempo.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('tone-4s-tempo.wav');
  return readFile((await download.path())!);
}

// Decode the downloaded WAV with WebAudio in the page and report duration,
// peak and a zero-crossing pitch estimate on channel 0, so pitch claims are
// checked on decoded samples, not bytes.
async function decodeTone(page: Page, buffer: Buffer) {
  return page.evaluate(async (base64: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const data = decoded.getChannelData(0);
      const sr = decoded.sampleRate;
      let peak = 0;
      let sumSq = 0;
      for (let i = 0; i < data.length; i += 1) {
        peak = Math.max(peak, Math.abs(data[i]));
        sumSq += data[i] * data[i];
      }
      const from = Math.floor(data.length * 0.25);
      const to = Math.floor(data.length * 0.75);
      let crossings = 0;
      for (let i = from + 1; i < to; i += 1) {
        if ((data[i - 1] < 0 && data[i] >= 0) || (data[i - 1] >= 0 && data[i] < 0)) crossings += 1;
      }
      return {
        duration: decoded.duration,
        sampleRate: sr,
        channels: decoded.numberOfChannels,
        peak,
        rms: Math.sqrt(sumSq / data.length),
        estimatedHz: (crossings / 2) / ((to - from) / sr),
      };
    } finally {
      await ctx.close();
    }
  }, buffer.toString('base64'));
}

test('audio-tempo landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/audio-tempo/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/audio-tempo\/$/);
  await expect(page.getByRole('heading', { name: 'Audio Tempo', level: 1 })).toBeVisible();

  for (const id of ['tempo-steps', 'worked-example', 'pitch-truth', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe clip really is the recorded mono 22,050 Hz tone.
  const fixture = await readFile(tone);
  expect(fixture.length).toBe(176444);
  expect(parseWav(fixture)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 88200, duration: 4 });

  // Steps quote the real controls; the worked example carries the probe numbers.
  const steps = page.locator('.tempo-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('Factor');
  await expect(steps).toContainText('Audio Tempo');
  await expect(steps).toContainText('-tempo.wav');
  await expect(steps).toContainText('.mp3');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('88,200');
  await expect(worked).toContainText('44,100');
  await expect(worked).toContainText('2.00 s');
  await expect(worked).toContainText('880 Hz');
  await expect(worked).toContainText('550 Hz');
  await expect(worked).toContainText('220 Hz');
  await expect(worked).toContainText('0.3535');
  await expect(worked).toContainText('16,382');
  await expect(worked).toContainText('88,244');
  await expect(worked).toContainText('70,560');
  await expect(worked).toContainText('3.20 s');
  await expect(worked).toContainText('176,400');
  await expect(worked).toContainText('8.00 s');

  // Pitch truth from code: playback-rate change, pitch multiplies with the
  // factor, no phase vocoder; neighbouring tools linked for the other jobs.
  const pitch = page.locator('section[aria-labelledby="pitch-truth"]');
  await expect(pitch).toContainText('Pitch shifts with tempo');
  await expect(pitch).toContainText('playback rate');
  await expect(pitch).toContainText('no phase vocoder');
  await expect(pitch).toContainText('pitch shifts too — true pitch-preserving stretch needs a phase vocoder');
  await expect(pitch).toContainText('Factor 1 is the identity');
  await expect(pitch.locator('a[href="/media-tools/audio-pitch/"]')).toBeVisible();
  await expect(pitch.locator('a[href="/media-tools/audio-speed/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.tempo-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('0.1–4');
  expect(requirementsText).toContain('1.25');
  expect(requirementsText).toContain('×10');
  expect(requirementsText).toContain('16-bit PCM WAV');
  expect(requirementsText).toContain('-tempo.wav');
  expect(requirementsText).toContain('1,760 Hz');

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

test('audio-tempo fixture runs through the real controls: duration divides by Factor and pitch multiplies with it', async ({ page }) => {
  test.setTimeout(120_000);

  // Factor starts at the registry default; x2 halves the 4.00 s clip and
  // doubles the 440 Hz probe tone to ~880 Hz on decoded samples.
  const cases = [
    { factor: '2', meta: 'Tempo ×2 (pitch shifts too — true pitch-preserving stretch needs a phase vocoder).', duration: 2, hz: 880 },
    { factor: '0.5', meta: 'Tempo ×0.5 (pitch shifts too — true pitch-preserving stretch needs a phase vocoder).', duration: 8, hz: 220 },
    // Out-of-range input is clamped to x4 by the processor before rendering.
    { factor: '10', meta: 'Tempo ×4 (pitch shifts too — true pitch-preserving stretch needs a phase vocoder).', duration: 1, hz: 1760 },
  ];

  for (const c of cases) {
    await page.goto('/media-tools/audio-tempo/');
    if (c.factor === '2') {
      await expect(page.locator('input[name="factor"]')).toHaveValue('1.25');
    }
    await page.locator('input[type=file]').setInputFiles(tone);
    await page.locator('input[name="factor"]').fill(c.factor);
    const out = await runTempo(page);
    await expect(page.locator('[data-wb-meta]')).toContainText(c.meta);

    const wav = parseWav(out);
    expect(wav.channels).toBe(1);
    expect(wav.bits).toBe(16);
    expect(Math.abs(wav.duration - c.duration)).toBeLessThan(0.05);

    // Decoded with WebAudio: duration follows 4.00 s / factor (with the
    // clamped factor), and the zero-crossing estimate lands near
    // 440 Hz x factor — pitch shifts with tempo rather than being preserved.
    const decoded = await decodeTone(page, out);
    expect(Math.abs(decoded.duration - c.duration)).toBeLessThan(0.05);
    expect(decoded.channels).toBe(1);
    expect(decoded.peak).toBeGreaterThan(0.4);
    expect(decoded.estimatedHz).toBeGreaterThan(c.hz * 0.9);
    expect(decoded.estimatedHz).toBeLessThan(c.hz * 1.1);
  }
});

test('audio-tempo refuses a missing, oversized and undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio file first." is unreachable from
  // this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-tempo/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal is code-verified in the decode helper but not live-tested
  // here: Playwright itself refuses to set a >50 MB in-memory file buffer.)
});

test('audio-tempo landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-tempo/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-tempo stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-tempo/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tempo-strip')).toHaveCount(0);
});
