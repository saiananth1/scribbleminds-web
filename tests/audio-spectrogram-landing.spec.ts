import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixtures (generated in .scratch/audio-spectrogram-probe/probe.mjs):
// tone440.wav is 1.00 s mono 440 Hz at half level, 48,000 Hz (48,000 frames,
// 96,044 bytes); steps.wav is 2.00 s mono at 48,000 Hz (96,000 frames,
// 192,044 bytes, 440 Hz for 1 s then 880 Hz for 1 s); stereo.wav is 1.00 s
// stereo at 48,000 Hz (48,000 frames/side, 192,044 bytes, left 440 Hz, right
// 880 Hz); silent.wav is 0.50 s of silence at 48,000 Hz (24,000 frames,
// 48,044 bytes). The probe mirrors the processor (2048-point Hann FFT,
// 1024 hop, 128 log rows) and records, at the nominal 48,000 Hz rate, a
// 45x128 PNG for tone440/stereo with 440 Hz on rows 72-74, a 92x128 PNG for
// steps with 880 Hz near row 60 in the right half, and a uniform dark
// 22x128 PNG for silence.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/audio-spectrogram/${name}`, import.meta.url));
const tone440 = example('tone440.wav');
const steps = example('steps.wav');
const stereo = example('stereo.wav');
const silent = example('silent.wav');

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

function parsePng(buffer: Buffer) {
  expect([...buffer.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(buffer.subarray(12, 16).toString()).toBe('IHDR');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

// Mirror of the processor geometry: cols from the decoded length at the
// decoding context's rate, capped at 1024 wide and 60 s of audio; row for a
// frequency via the same log bin mapping (bins 1..1023 over 128 rows).
function expectedWidth(sampleRate: number, length: number) {
  const usable = Math.min(length, sampleRate * 60);
  const cols = Math.max(1, Math.floor((usable - 2048) / 1024) + 1);
  return Math.min(1024, cols);
}
function rowForFreq(sampleRate: number, freq: number) {
  const rows = 128;
  const target = Math.max(1, Math.floor((freq * 2048) / sampleRate));
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let r = 0; r < rows; r += 1) {
    const bin = Math.min(1023, Math.max(1, Math.floor(Math.exp(((rows - 1 - r) / rows) * Math.log(1024)))));
    const dist = Math.abs(bin - target);
    if (dist < bestDist) { bestDist = dist; best = r; }
  }
  return best;
}

// Decode the fixture the same way the tool does (fresh AudioContext) so the
// expected width/rows follow the decoding context's rate, not the header.
async function decodeShape(page: Page, bytes: Buffer) {
  return page.evaluate(async (values: number[]) => {
    const ctx = new AudioContext();
    try {
      const buf = await ctx.decodeAudioData(new Uint8Array(values).buffer);
      return { sampleRate: buf.sampleRate, length: buf.length, duration: buf.duration };
    } finally {
      await ctx.close();
    }
  }, Array.from(bytes));
}

async function runSpectrogram(page: Page, fixture: string, stem: string) {
  await page.goto('/media-tools/audio-spectrogram/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${stem}-spectrogram.png`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const meta = (await page.locator('[data-wb-meta]').textContent()) ?? '';
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(`${stem}-spectrogram.png`);
  return { meta, png: await readFile((await download.path())!) };
}

// Read the downloaded PNG's blue channel in the page (the tool's brightness
// ramp lives almost entirely in blue: 44 dark to 255 bright).
async function pngBlues(page: Page, png: Buffer) {
  return page.evaluate(async (base64: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes.buffer.slice(0)], { type: 'image/png' }));
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('PNG failed to load'));
        img.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const blue: number[] = [];
      for (let i = 2; i < data.length; i += 4) blue.push(data[i]);
      return { width: canvas.width, height: canvas.height, blue };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, png.toString('base64'));
}

function bandMean(blue: number[], width: number, row: number, colFrom: number, colTo: number) {
  let sum = 0;
  let count = 0;
  for (let r = row - 1; r <= row + 1; r += 1) {
    for (let c = colFrom; c < colTo; c += 1) {
      sum += blue[r * width + c];
      count += 1;
    }
  }
  return sum / count;
}
function topMean(blue: number[], width: number) {
  let sum = 0;
  for (let r = 0; r < 10; r += 1) for (let c = 0; c < width; c += 1) sum += blue[r * width + c];
  return sum / (10 * width);
}

test('audio-spectrogram landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-spectrogram/');
});

test('audio-spectrogram fixtures run through the real controls: PNG dims and tone rows from the decoded samples', async ({ page }) => {
  test.setTimeout(120_000);

  // Mono 440 Hz probe: 128-row PNG at the decoded-rate column count, with the
  // 440 Hz band bright against the top rows. Band thresholds carry margin
  // under the probe mirror at 22,050/44,100/48,000 Hz (contrast >= 60).
  await page.goto('/media-tools/audio-spectrogram/');
  const toneBytes = await readFile(tone440);
  const toneShape = await decodeShape(page, toneBytes);
  const toneRun = await runSpectrogram(page, tone440, 'tone440');
  expect(toneRun.meta).toContain('Spectrogram of the first 1.0s (log frequency, 2048-point FFT).');
  expect(parsePng(toneRun.png)).toEqual({ width: expectedWidth(toneShape.sampleRate, toneShape.length), height: 128 });
  const toneImg = await pngBlues(page, toneRun.png);
  expect(toneImg.width).toBe(parsePng(toneRun.png).width);
  expect(toneImg.height).toBe(128);
  const toneRow = rowForFreq(toneShape.sampleRate, 440);
  const toneBand = bandMean(toneImg.blue, toneImg.width, toneRow, 0, toneImg.width);
  expect(toneBand).toBeGreaterThan(150);
  expect(toneBand).toBeGreaterThan(topMean(toneImg.blue, toneImg.width) + 40);

  // Stereo probe: only channel 0 is drawn, so it behaves like the mono tone.
  const stereoBytes = await readFile(stereo);
  const stereoShape = await decodeShape(page, stereoBytes);
  const stereoRun = await runSpectrogram(page, stereo, 'stereo');
  expect(stereoRun.meta).toContain('Spectrogram of the first 1.0s (log frequency, 2048-point FFT).');
  expect(parsePng(stereoRun.png)).toEqual({ width: expectedWidth(stereoShape.sampleRate, stereoShape.length), height: 128 });
  const stereoImg = await pngBlues(page, stereoRun.png);
  const stereoRow = rowForFreq(stereoShape.sampleRate, 440);
  const stereoBand = bandMean(stereoImg.blue, stereoImg.width, stereoRow, 0, stereoImg.width);
  expect(stereoBand).toBeGreaterThan(150);
  expect(stereoBand).toBeGreaterThan(topMean(stereoImg.blue, stereoImg.width) + 40);

  // Steps probe: the 440 Hz band is brighter in the left half (440 Hz) than
  // the right half (880 Hz). Mirror contrast across rates is >= 39.
  const stepsBytes = await readFile(steps);
  const stepsShape = await decodeShape(page, stepsBytes);
  const stepsRun = await runSpectrogram(page, steps, 'steps');
  expect(stepsRun.meta).toContain('Spectrogram of the first 2.0s (log frequency, 2048-point FFT).');
  expect(parsePng(stepsRun.png)).toEqual({ width: expectedWidth(stepsShape.sampleRate, stepsShape.length), height: 128 });
  const stepsImg = await pngBlues(page, stepsRun.png);
  const stepsRow = rowForFreq(stepsShape.sampleRate, 440);
  const half = Math.floor(stepsImg.width / 2);
  const left440 = bandMean(stepsImg.blue, stepsImg.width, stepsRow, 0, half);
  const right440 = bandMean(stepsImg.blue, stepsImg.width, stepsRow, half, stepsImg.width);
  expect(left440).toBeGreaterThan(140);
  expect(left440).toBeGreaterThan(right440 + 25);

  // Silent probe: a valid run whose every pixel stays at the dark end.
  const silentBytes = await readFile(silent);
  const silentShape = await decodeShape(page, silentBytes);
  const silentRun = await runSpectrogram(page, silent, 'silent');
  expect(silentRun.meta).toContain('Spectrogram of the first 0.5s (log frequency, 2048-point FFT).');
  expect(parsePng(silentRun.png)).toEqual({ width: expectedWidth(silentShape.sampleRate, silentShape.length), height: 128 });
  const silentImg = await pngBlues(page, silentRun.png);
  expect(Math.max(...silentImg.blue)).toBeLessThanOrEqual(50);
});

test('audio-spectrogram refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio file first." is unreachable from
  // this UI (guide quotes it from code). The >50 MB refusal is likewise
  // code-verified in the decode helper but not live-tested here: Playwright
  // itself refuses to set a >50 MB in-memory file buffer.

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-spectrogram/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('not audio'),
  });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('audio-spectrogram landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-spectrogram/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-spectrogram stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-spectrogram/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sp-field')).toHaveCount(0);
});
