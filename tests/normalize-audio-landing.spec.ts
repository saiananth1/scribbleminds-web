import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/normalize-audio-probe/probe.mjs):
// quiet-tone-0-5s.wav is a 0.50 s mono 440 Hz tone at quarter full scale,
// 22,050 Hz (11,025 frames, 22,094 bytes). The probe ports the processor's
// gain math verbatim (gain = 0.95/peak, zero-guard gain 1) and records:
// fixture float peak 0.25 -> gain 3.80, meta
// "Normalized peak (0.250 → 0.95, 3.80× gain).", output
// quiet-tone-0-5s-normalized.wav. Gain cases: 0.5 -> 1.9, 1.0 -> 0.95,
// silence -> guard 1, stereo (0.25/0.5) -> one shared gain 1.9.
const tone = fileURLToPath(new URL('./fixtures/examples/normalize-audio/quiet-tone-0-5s.wav', import.meta.url));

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

// Peak from the container bytes (deterministic int16 read), not a WebAudio
// decode, so the assertion is independent of the decoding context's rate.
// Tolerance ±0.01 covers the 0.95 -> int16 31128 quantization step
// (31128/32768 = 0.94995) plus any resampling ripple from the browser
// decoding the 22,050 Hz fixture at the context rate.
function containerPeak(buffer: Buffer) {
  const channels = buffer.readUInt16LE(22);
  const frames = (buffer.length - 44) / (channels * 2);
  let peak = 0;
  for (let i = 0; i < frames * channels; i += 1) {
    peak = Math.max(peak, Math.abs(buffer.readInt16LE(44 + i * 2) / 32768));
  }
  return peak;
}

async function normalize(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download quiet-tone-0-5s-normalized.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('quiet-tone-0-5s-normalized.wav');
  return readFile((await download.path())!);
}

test('normalize-audio landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/normalize-audio/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/normalize-audio\/$/);
  await expect(page.getByRole('heading', { name: 'Normalize Audio Volume', level: 1 })).toBeVisible();

  for (const id of ['normalize-steps', 'worked-example', 'gain-and-format', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe clip really is the recorded quarter-scale 22,050 Hz tone.
  const fixture = await readFile(tone);
  expect(fixture.length).toBe(22094);
  expect(parseWav(fixture)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, dataBytes: 22050, frames: 11025, duration: 0.5 });

  // Steps quote the real controls; there are no other fields to quote.
  const steps = page.locator('.na-steps');
  await expect(steps).toContainText('Choose audio file');
  await expect(steps).toContainText('Normalize Audio');
  await expect(steps).toContainText('quiet-tone-0-5s.wav (21.6 KB)');
  await expect(steps).toContainText('-normalized.wav');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('11,025');
  await expect(worked).toContainText('22,094');
  await expect(worked).toContainText('0.250');
  await expect(worked).toContainText('3.80');
  await expect(worked).toContainText('0.475');
  await expect(worked).toContainText('1.90');
  await expect(worked).toContainText('quiet-tone-0-5s-normalized.wav');

  // Gain truth: constant 0.95 target, one shared gain, silence guard, with neighbours linked.
  const gain = page.locator('section[aria-labelledby="gain-and-format"]');
  await expect(gain).toContainText('0.95');
  await expect(gain).toContainText('−0.45 dB');
  await expect(gain).toContainText('−0.4 dB');
  await expect(gain).toContainText('LUFS');
  await expect(gain).toContainText('0.000 → 0.95, 1.00× gain');
  await expect(gain.locator('a[href="/media-tools/audio-inspector/"]')).toBeVisible();
  await expect(gain.locator('a[href="/media-tools/audio-volume/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.na-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('26,214,389');
  expect(requirementsText).toContain('105,840,044');
  expect(requirementsText).toContain('16-bit PCM WAV');
  expect(requirementsText).toContain('archive.tar-normalized.wav');
  expect(requirementsText).toContain('audio-normalized.wav');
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

test('normalize-audio fixture runs through the real controls: 0.50 s out, peak scaled to 0.95', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/normalize-audio/');
  await page.locator('input[type=file]').setInputFiles(tone);
  const out = await normalize(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Normalized peak (');
  await expect(page.locator('[data-wb-meta]')).toContainText('→ 0.95,');
  await expect(page.locator('[data-wb-meta]')).toContainText('× gain).');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 0.5)).toBeLessThan(0.05);

  // The downloaded samples peak at the fixed 0.95 target (see containerPeak
  // tolerance note above): the quarter-scale fixture gains ~3.80x.
  expect(Math.abs(containerPeak(out) - 0.95)).toBeLessThan(0.01);
});

test('normalize-audio refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose a local audio or video file first." is
  // unreachable from this UI (guide quotes it from code).

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/normalize-audio/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB refusal is code-verified in the decode helper but not live-tested
  // here: Playwright refuses to set a >50 MB in-memory file buffer.)
});

test('normalize-audio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/normalize-audio/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for normalize-audio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/normalize-audio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.na-strip')).toHaveCount(0);
});
