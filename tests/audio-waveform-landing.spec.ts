import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixtures (generated in .scratch/audio-waveform-probe/probe.mjs):
// segments-48000.wav is 1.20 s mono at 48,000 Hz (57,600 frames, 115,244 bytes)
// in four 0.30 s quarters at amplitudes 0.25 / 0.50 / 0 / 0.75 (one 1,000 Hz
// cycle per 48-sample column, so every column peaks at exactly +/-quarter).
// stereo-left-48000.wav is 0.60 s stereo at 48,000 Hz (28,800 frames, 115,244
// bytes): left +/-0.25, right +/-0.75. short-600frames.wav is 600 frames
// (0.0125 s, 1,244 bytes), under the 1,200-column width.
const example = (name: string) =>
  fileURLToPath(new URL(`./fixtures/examples/audio-waveform/${name}`, import.meta.url));
const segments = example('segments-48000.wav');
const stereo = example('stereo-left-48000.wav');
const short = example('short-600frames.wav');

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

// Independent mirror of the processor (media-extras.ts 'audio-waveform') on the
// stored PCM: channel 0 only, width 1,200, step = max(1, floor(len/1200)),
// per-column min/max with the processor's 1/-1 initial values, and
// yTop = 120 - max*114 / yBottom = 120 - min*114. The browser may resample on
// decode, so live stroke positions are compared within a few pixels.
function expectedColumn(buffer: Buffer, x: number) {
  const channels = buffer.readUInt16LE(22);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  const ch0: number[] = [];
  for (let i = 0; i < frames; i += 1) {
    ch0.push(buffer.readInt16LE(44 + (i * channels) * 2) / 32768);
  }
  const step = Math.max(1, Math.floor(ch0.length / 1200));
  let min = 1;
  let max = -1;
  let count = 0;
  for (let i = x * step; i < Math.min(ch0.length, (x + 1) * step); i += 1) {
    min = Math.min(min, ch0[i]);
    max = Math.max(max, ch0[i]);
    count += 1;
  }
  return {
    count,
    min,
    max,
    yTop: 120 - max * 114,
    yBottom: 120 - min * 114,
  };
}

// Decode the downloaded PNG in the page and, for each requested column x,
// report the stroke pixels (#2251ff on #051c2c; antialiased blends included
// at half coverage or better): highest/lowest stroke row and the count.
async function columnStrokes(page: Page, png: Buffer, xs: number[]) {
  return page.evaluate(
    async ([b64, columns]: [string, number[]]) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('PNG decode failed'));
          img.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const isStroke = (px: number) => {
          const r = data[px];
          const g = data[px + 1];
          const b = data[px + 2];
          void g;
          return b >= 140 && b - r >= 80;
        };
        const out: Record<number, { minY: number | null; maxY: number | null; count: number }> = {};
        for (const x of columns) {
          let minY: number | null = null;
          let maxY: number | null = null;
          let count = 0;
          for (let y = 0; y < canvas.height; y += 1) {
            if (isStroke((y * canvas.width + x) * 4)) {
              count += 1;
              if (minY === null) minY = y;
              maxY = y;
            }
          }
          out[x] = { minY, maxY, count };
        }
        return { width: canvas.width, height: canvas.height, out };
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [png.toString('base64'), xs] as [string, number[]],
  );
}

async function renderDownload(page: Page, fixture: string, downloadName: string) {
  await page.goto('/media-tools/audio-waveform/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${downloadName}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(downloadName);
  return readFile((await download.path())!);
}

test('audio-waveform landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/audio-waveform/');
});

test('audio-waveform fixtures run through the real controls: 1200x240 PNG with the mirrored column peaks', async ({ page }) => {
  test.setTimeout(120_000);

  // Segments probe: four quarters draw at the mirrored heights.
  const segBytes = await readFile(segments);
  const segPng = await renderDownload(page, segments, 'segments-48000-waveform.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('Waveform of 1.20s audio rendered to PNG.');
  expect(segPng.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  expect(segPng.readUInt32BE(16)).toBe(1200);
  expect(segPng.readUInt32BE(20)).toBe(240);

  const segCols = await columnStrokes(page, segPng, [150, 450, 750, 1050]);
  expect(segCols.width).toBe(1200);
  expect(segCols.height).toBe(240);
  for (const x of [150, 450, 1050]) {
    const exp = expectedColumn(segBytes, x);
    const got = segCols.out[x];
    expect(got.minY).not.toBeNull();
    expect(Math.abs((got.minY ?? -99) - exp.yTop)).toBeLessThanOrEqual(5);
    expect(Math.abs((got.maxY ?? -99) - exp.yBottom)).toBeLessThanOrEqual(5);
  }
  // The silent quarter (columns 600-899) draws no stroke rows at its centre:
  // allow at most a single degenerate pixel at y 120.
  expect(segCols.out[750].count).toBeLessThanOrEqual(1);

  // Stereo probe: only channel 0 (left, +/-0.25) is drawn; the right channel's
  // +/-0.75 would reach y 34.5, so column 600 must stop near y 91.5.
  const stereoBytes = await readFile(stereo);
  const stereoPng = await renderDownload(page, stereo, 'stereo-left-48000-waveform.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('Waveform of 0.60s audio rendered to PNG.');
  expect(stereoPng.readUInt32BE(16)).toBe(1200);
  expect(stereoPng.readUInt32BE(20)).toBe(240);
  const stereoExp = expectedColumn(stereoBytes, 600);
  const stereoCols = await columnStrokes(page, stereoPng, [600]);
  expect(Math.abs((stereoCols.out[600].minY ?? -99) - stereoExp.yTop)).toBeLessThanOrEqual(5);
  expect(stereoCols.out[600].minY).toBeGreaterThan(80);

  // Short probe: 600 decoded samples at most, so the trailing columns past the
  // audio hold no samples and stroke the full height (y 6 to 234).
  const shortPng = await renderDownload(page, short, 'short-600frames-waveform.png');
  const shortCols = await columnStrokes(page, shortPng, [1199]);
  expect(shortCols.out[1199].count).toBeGreaterThan(200);
  expect(shortCols.out[1199].minY).toBeLessThanOrEqual(10);
  expect(shortCols.out[1199].maxY).toBeGreaterThanOrEqual(230);
});

test('audio-waveform refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose an audio file first." is unreachable from
  // this UI (the guide quotes it from code). Likewise the >50 MB refusal is
  // code-verified in the decode helper but not live-tested here: Playwright
  // itself refuses to set a >50 MB in-memory file buffer. "Canvas
  // unavailable." and "PNG export failed." need a canvas-less browser, which
  // this UI cannot reach either.

  // A non-audio payload named .wav is refused as undecodable.
  await page.goto('/media-tools/audio-waveform/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('not audio'),
  });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('audio-waveform landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/audio-waveform/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for audio-waveform stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/audio-waveform/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.aw-table')).toHaveCount(0);
});
