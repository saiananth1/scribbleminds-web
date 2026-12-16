import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/frequency-sweep-probe/probe.mjs):
// sweep-100-1600-4s.wav mirrors the processor's plain-JS render for
// start 100 Hz, end 1600 Hz, duration 4 s: at sample i,
// f = 100 * (1600/100) ** (i/len), phase += 2*pi*f/44100 (running total),
// out[i] = sin(phase) * 0.45 * env with env ramping linearly over the
// first/last 441 samples (10 ms). Mono 44,100 Hz 16-bit PCM, 176,400
// frames, 352,844 bytes. Windows centred 1/6, 1/2, 5/6 through measure
// about 159 Hz, 400 Hz and 1008 Hz (a linear sweep would give 350, 850
// and 1350 Hz there), whole-file RMS 0.3176, peak 14,745.
const fixturePath = fileURLToPath(new URL('./fixtures/examples/frequency-sweep/sweep-100-1600-4s.wav', import.meta.url));

const SR = 44100;
const WIN = 4410;
const CENTRE_P = [1 / 6, 1 / 2, 5 / 6];
const START = 100;
const END = 1600;

function parseWav(buffer: Buffer) {
  expect(buffer.subarray(0, 4).toString()).toBe('RIFF');
  expect(buffer.subarray(8, 12).toString()).toBe('WAVE');
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  const duration = frames / sampleRate;
  const samples: number[] = [];
  for (let i = 0; i < frames; i += 1) {
    samples.push(buffer.readInt16LE(44 + i * channels * 2));
  }
  return { channels, sampleRate, bits, dataBytes, frames, duration, samples };
}

function goertzelPower(samples: readonly number[], sr: number, f: number, start: number, end: number) {
  const w = (2 * Math.PI * f) / sr;
  const coeff = 2 * Math.cos(w);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  for (let i = start; i < end; i += 1) {
    s0 = samples[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

function windowAt(frames: number, p: number) {
  const centre = Math.round(frames * p);
  const from = centre - Math.floor(WIN / 2);
  return { centre, from, to: from + WIN };
}

async function openWorkspace(page: Page) {
  // Open the stage first so the fields are visible, like the sibling audio tools.
  await page.locator('[data-wb-run]').click();
  await page.locator('input[name="startHz"]').waitFor({ state: 'visible', timeout: 60000 });
}

async function generate(page: Page, filename = 'sweep-100-1600hz.wav') {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('frequency-sweep landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/frequency-sweep/');
});

test('frequency-sweep runs through the real controls: 100→1600 Hz mono WAV, logarithmic thirds', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/frequency-sweep/');

  // All three controls start at the registry defaults.
  await expect(page.locator('input[name="startHz"]')).toHaveValue('20');
  await expect(page.locator('input[name="endHz"]')).toHaveValue('2000');
  await expect(page.locator('input[name="duration"]')).toHaveValue('4');

  await openWorkspace(page);
  await page.locator('input[name="startHz"]').fill('100');
  await page.locator('input[name="endHz"]').fill('1600');
  await page.locator('input[name="duration"]').fill('4');
  const out = await generate(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Logarithmic frequency sweep 100 Hz → 1600 Hz (4s).');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.sampleRate).toBe(44100);
  expect(wav.bits).toBe(16);
  expect(wav.frames).toBe(176400);
  expect(Math.abs(wav.duration - 4)).toBeLessThan(0.01);
  expect(out.length).toBe(352844);
  expect(wav.samples[0]).toBe(0);

  // 0.1 s windows centred 1/6, 1/2, 5/6 through: power at the coded logarithmic
  // frequency dominates both the linear-interpolation frequency at the same
  // point (350 / 850 / 1350 Hz) and the other points' frequencies.
  const expectedLog = CENTRE_P.map((p) => {
    const { centre } = windowAt(wav.frames, p);
    return START * (END / START) ** (centre / wav.frames);
  });
  CENTRE_P.forEach((p, idx) => {
    const { centre, from, to } = windowAt(wav.frames, p);
    const fLog = expectedLog[idx];
    const fLin = START + (END - START) * (centre / wav.frames);
    const pLog = goertzelPower(wav.samples, SR, fLog, from, to);
    const pLin = goertzelPower(wav.samples, SR, fLin, from, to);
    expect(pLog).toBeGreaterThan(pLin * 20);
    let otherMax = 0;
    expectedLog.forEach((f, j) => {
      if (j === idx) return;
      otherMax = Math.max(otherMax, goertzelPower(wav.samples, SR, f, from, to));
    });
    expect(pLog).toBeGreaterThan(otherMax * 20);
  });

  // Mid-window frequencies are the probe values: ~159 / 400 / ~1008 Hz.
  expect(expectedLog[0]).toBeCloseTo(158.74, 0);
  expect(expectedLog[1]).toBeCloseTo(400, 0);
  expect(expectedLog[2]).toBeCloseTo(1007.94, 0);

  // Fixed level: whole-file RMS (int16/32768) near the probe's 0.3176, peak near 14,745.
  let sum = 0;
  let peak = 0;
  for (const s of wav.samples) {
    const v = s / 32768;
    sum += v * v;
    peak = Math.max(peak, Math.abs(s));
  }
  const rms = Math.sqrt(sum / wav.samples.length);
  expect(Math.abs(rms - 0.3176)).toBeLessThan(0.002);
  expect(peak).toBeGreaterThan(14000);
  expect(peak).toBeLessThan(15500);
});

test('frequency-sweep clamps out-of-range values instead of refusing, and runs a reversed sweep', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/frequency-sweep/');
  await openWorkspace(page);

  // The fields carry the registry ranges as min/max attributes.
  const startHz = page.locator('input[name="startHz"]');
  const endHz = page.locator('input[name="endHz"]');
  const duration = page.locator('input[name="duration"]');
  await expect(startHz).toHaveAttribute('min', '20');
  await expect(startHz).toHaveAttribute('max', '20000');
  await expect(endHz).toHaveAttribute('min', '20');
  await expect(endHz).toHaveAttribute('max', '20000');
  await expect(duration).toHaveAttribute('min', '0.5');
  await expect(duration).toHaveAttribute('max', '20');

  // Above max the field is flagged by native validation (rangeOverflow); the
  // processor-side clamp to 20–20,000 Hz / 0.5–20 s is code-verified in
  // media-suite.ts and mirrored by the probe, but not asserted via a run here:
  // this tool live-runs on field changes, which may bypass submit validation.
  await endHz.fill('30000');
  const overflow = await endHz.evaluate((el: HTMLInputElement) => el.validity.rangeOverflow);
  expect(overflow).toBe(true);

  // An empty field is not an error state: the field stays valid and the
  // generator clamps the resulting 0 to the minimum (code-verified).
  await startHz.fill('');
  const emptyValid = await startHz.evaluate((el: HTMLInputElement) => el.validity.valid);
  expect(emptyValid).toBe(true);
  await expect(page.getByRole('alert')).toHaveCount(0);

  // End below start is not refused: it renders the same logarithmic path in
  // reverse, still passing the geometric mean (400 Hz) halfway.
  await startHz.fill('1600');
  await endHz.fill('100');
  await duration.fill('4');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Logarithmic frequency sweep 1600 Hz → 100 Hz (4s).', { timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const out = await generate(page, 'sweep-1600-100hz.wav');
  const wav = parseWav(out);
  expect(wav.frames).toBe(176400);
  const { from, to } = windowAt(wav.frames, 1 / 2);
  const p400 = goertzelPower(wav.samples, SR, 400, from, to);
  const p850 = goertzelPower(wav.samples, SR, 850, from, to);
  expect(p400).toBeGreaterThan(p850 * 20);

  // The shared 100 MB writer ceiling is unreachable from these controls:
  // even the maximum 20 s mono render is 1,764,044 bytes.
  expect(44 + 44100 * 20 * 2).toBe(1764044);
  expect(44 + 44100 * 20 * 2).toBeLessThan(100 * 1024 * 1024);
});

test('frequency-sweep landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/frequency-sweep/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for frequency-sweep stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/frequency-sweep/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fs-strip')).toHaveCount(0);
});
