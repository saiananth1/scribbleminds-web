import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/audio-trim-probe/probe.mjs):
// tones-4s.wav is a 4.00 s mono clip at 22,050 Hz (88,200 frames, 176,444
// bytes): 397 Hz for 0-1 s, 883 Hz for 1-2 s, 229 Hz for 2-4 s, each at half
// full scale. The probe mirrors the processor's slice arithmetic
// (media-suite.ts, audio-trim): Start 1.10 -> frame 24,255, End 2.60 ->
// frame 57,330, keeping 33,075 frames (1.50 s, 66,194 bytes), with the kept
// samples copied unchanged (no fade), peak 16,383 and RMS 0.3536 preserved.
const tones = fileURLToPath(new URL('./fixtures/examples/audio-trim/tones-4s.wav', import.meta.url));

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

async function trim(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download tones-4s-trimmed.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('tones-4s-trimmed.wav');
  return readFile((await download.path())!);
}

// Decode the downloaded WAV with WebAudio in the page and estimate each
// window's tone by zero crossings, so the kept-span claims are checked on
// decoded samples, not bytes. Output windows: 0.10-0.80 s is inside the
// 883 Hz remainder (0-0.90 s), 1.00-1.40 s inside the 229 Hz part (0.90-1.50 s).
async function decodeTones(page: Page, buffer: Buffer) {
  return page.evaluate(async (base64: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const data = decoded.getChannelData(0);
      const sr = decoded.sampleRate;
      const estimateHz = (fromSec: number, toSec: number) => {
        const from = Math.max(0, Math.floor(fromSec * sr));
        const to = Math.min(data.length, Math.floor(toSec * sr));
        let crossings = 0;
        for (let i = from + 1; i < to; i += 1) {
          if ((data[i - 1] < 0 && data[i] >= 0) || (data[i - 1] >= 0 && data[i] < 0)) crossings += 1;
        }
        return (crossings / 2) / ((to - from) / sr);
      };
      let peak = 0;
      for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
      let head = 0;
      for (let i = 0; i < Math.min(240, data.length); i += 1) head = Math.max(head, Math.abs(data[i]));
      return {
        duration: decoded.duration,
        channels: decoded.numberOfChannels,
        peak,
        headPeak: head,
        firstHz: estimateHz(0.1, 0.8),
        secondHz: estimateHz(1.0, 1.4),
      };
    } finally {
      await ctx.close();
    }
  }, buffer.toString('base64'));
}

test('audio-trim landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/audio-trim/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/audio-trim\/$/);
  await expect(page.getByRole('heading', { name: /audio trimmer/i, level: 1 })).toBeVisible();

  for (const id of ['trim-steps', 'worked-example', 'range-and-edges', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe clip really is the recorded mono 22,050 Hz three-tone source.
  const fixture = await readFile(tones);
  expect(fixture.length).toBe(176444);
  expect(parseWav(fixture)).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 88200, duration: 4 });

  // Steps quote the real controls; the worked example carries the probe numbers.
  const steps = page.locator('.at-steps');
  await expect(steps).toContainText('Choose audio file');
  await expect(steps).toContainText('Start (seconds)');
  await expect(steps).toContainText('End (seconds)');
  await expect(steps).toContainText('Trim Audio');
  await expect(steps).toContainText('-trimmed.wav');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('24,255');
  await expect(worked).toContainText('57,330');
  await expect(worked).toContainText('33,075');
  await expect(worked).toContainText('66,194');
  await expect(worked).toContainText('882.9');
  await expect(worked).toContainText('0.3536');
  await expect(worked).toContainText('16,383');

  // Range truth: nearest-frame rounding, clamping ends, refusal when empty,
  // and hard unfaded edges, with Audio Fade linked for softening afterwards.
  const range = page.locator('section[aria-labelledby="range-and-edges"]');
  await expect(range).toContainText('nearest frame');
  await expect(range).toContainText('clamp');
  await expect(range).toContainText('Choose a valid range within 0–4.00s.');
  await expect(range).toContainText('no fade is applied');
  await expect(range).toContainText('0.4755');
  await expect(range).toContainText('15,580');
  await expect(range.locator('a[href="/media-tools/audio-fade/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.at-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('50 MB');
  expect(requirementsText).toContain('100 MB');
  expect(requirementsText).toContain('-trimmed.wav');
  expect(requirementsText).toContain('16-bit PCM WAV');
  expect(requirementsText).toContain('frame 0');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a local audio or video file first.');
  await expect(failures).toContainText('Choose a valid range within 0–4.00s.');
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

test('audio-trim fixture runs through the real controls: 1.50 s out, kept tones in order, hard start', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-trim/');

  // Both range controls start at the registry defaults.
  await expect(page.locator('input[name="start"]')).toHaveValue('0');
  await expect(page.locator('input[name="end"]')).toHaveValue('2');

  await page.locator('input[type=file]').setInputFiles(tones);
  await page.locator('input[name="start"]').fill('1.1');
  await page.locator('input[name="end"]').fill('2.6');
  const out = await trim(page);
  await expect(page.locator('[data-wb-meta]')).toContainText(/Trimmed to 1\.50s WAV \(\d+ Hz\)\./);

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 1.5)).toBeLessThan(0.05);

  // Decoded with WebAudio: duration 1.50 s, the 883 Hz remainder first and the
  // 229 Hz tail second (proving the start offset), at source level, starting
  // abruptly rather than fading in.
  const tonesDecoded = await decodeTones(page, out);
  expect(Math.abs(tonesDecoded.duration - 1.5)).toBeLessThan(0.05);
  expect(tonesDecoded.channels).toBe(1);
  expect(Math.abs(tonesDecoded.firstHz - 883)).toBeLessThan(30);
  expect(Math.abs(tonesDecoded.secondHz - 229)).toBeLessThan(15);
  expect(tonesDecoded.peak).toBeGreaterThan(0.45);
  expect(tonesDecoded.headPeak).toBeGreaterThan(0.3);
});

test('audio-trim refuses a reversed range and an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose a local audio or video file first." is
  // unreachable from this UI (guide quotes it from code).

  // A reversed range is refused with the clip duration in the message.
  await page.goto('/media-tools/audio-trim/');
  await page.locator('input[type=file]').setInputFiles(tones);
  await page.locator('input[name="start"]').fill('2.6');
  await page.locator('input[name="end"]').fill('1.1');
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose a valid range within 0–4.00s.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-trim/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // (The >50 MB and 100 MB ceiling refusals are code-verified in the decode
  // helper and WAV writer but not live-tested here: Playwright itself refuses
  // to set a >50 MB in-memory file buffer, and the trimmed span here is far
  // below the ceiling.)
});

test('audio-trim clamps an end past the duration to the final frame', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/audio-trim/');
  await page.locator('input[type=file]').setInputFiles(tones);
  await page.locator('input[name="start"]').fill('3.5');
  await page.locator('input[name="end"]').fill('99');
  const out = await trim(page);
  await expect(page.locator('[data-wb-meta]')).toContainText(/Trimmed to 0\.50s WAV \(\d+ Hz\)\./);
  const wav = parseWav(out);
  expect(Math.abs(wav.duration - 0.5)).toBeLessThan(0.05);
});

test('audio-trim landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-trim/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-trim stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-trim/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.at-strip')).toHaveCount(0);
});
