import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/binaural-beats-probe/probe.mjs):
// binaural-220-235-3s.wav mirrors the processor's plain-JS sine render for
// carrier 220 Hz, beat offset 15 Hz, duration 3 s: left = sin(2π·220·t)·0.35·env,
// right = sin(2π·235·t)·0.35·env, env ramping linearly over the first/last
// 882 samples (20 ms). Stereo 44,100 Hz 16-bit PCM, 132,300 frames,
// 529,244 bytes, middle-second RMS 0.2475, peak ≈0.35 of full scale.
const fixturePath = fileURLToPath(new URL('./fixtures/examples/binaural-beats/binaural-220-235-3s.wav', import.meta.url));

function parseWav(buffer: Buffer) {
  expect(buffer.subarray(0, 4).toString()).toBe('RIFF');
  expect(buffer.subarray(8, 12).toString()).toBe('WAVE');
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  const duration = frames / sampleRate;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < frames; i += 1) {
    left.push(buffer.readInt16LE(44 + i * channels * 2));
    if (channels >= 2) right.push(buffer.readInt16LE(44 + i * channels * 2 + 2));
  }
  return { channels, sampleRate, bits, dataBytes, frames, duration, left, right };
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

async function generate(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download binaural-15hz.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('binaural-15hz.wav');
  return readFile((await download.path())!);
}

test('binaural-beats landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/binaural-beats/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/binaural-beats\/$/);
  await expect(page.getByRole('heading', { name: 'Binaural Beats Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-steps', 'worked-example', 'two-frequencies', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe fixture really is the recorded stereo 44,100 Hz render.
  const fixture = await readFile(fixturePath);
  expect(fixture.length).toBe(529244);
  const fixtureWav = parseWav(fixture);
  expect(fixtureWav).toMatchObject({ channels: 2, sampleRate: 44100, bits: 16, frames: 132300, duration: 3 });

  // Steps quote the real controls and the headphone requirement from the tool instructions.
  const steps = page.locator('.bb-steps');
  await expect(steps).toContainText('Base carrier (Hz)');
  await expect(steps).toContainText('Beat offset (Hz)');
  await expect(steps).toContainText('Duration (s)');
  await expect(steps).toContainText('Generate Binaural WAV');
  await expect(steps).toContainText('binaural-15hz.wav');
  await expect(steps).toContainText('headphones');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('Left · 220 Hz');
  await expect(worked).toContainText('Right · 235 Hz');
  await expect(worked).toContainText('132,300');
  await expect(worked).toContainText('529,244');
  await expect(worked).toContainText('220,500');
  await expect(worked).toContainText('882,044');
  await expect(worked).toContainText('0.2464');
  await expect(worked).toContainText('0.2475');
  await expect(worked).toContainText('882 samples');

  // Acoustic truth only: carrier = pitch, beat = gap, headphones keep channels
  // separate, band labels framed as labels with mixed evidence — no effect claims.
  const twoFreq = page.locator('section[aria-labelledby="two-frequencies"]');
  await expect(twoFreq).toContainText('carrier sets the pitch');
  await expect(twoFreq).toContainText('never becomes a tone in the file');
  await expect(twoFreq).toContainText('1,000 Hz');
  await expect(twoFreq).toContainText('labels, not settings guarantees');
  await expect(twoFreq).toContainText('no mental or health effect');
  await expect(twoFreq.locator('a[href="/media-tools/tone-generator/"]')).toBeVisible();
  await expect(twoFreq.locator('a[href="/media-tools/frequency-sweep/"]')).toBeVisible();

  // Range/clamp/level detail stays in a closed disclosure, with the caps inside it.
  const details = page.locator('.bb-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const limitsText = await page.locator('section[aria-labelledby="limits-and-errors"]').textContent();
  expect(limitsText).toContain('60–1,000 Hz');
  expect(limitsText).toContain('1–40 Hz');
  expect(limitsText).toContain('1–30 s');
  expect(limitsText).toContain('Left 1000 Hz / Right 1040 Hz (40 Hz beat)');
  expect(limitsText).toContain('5,292,044');
  expect(limitsText).toContain('0.35');
  expect(limitsText).toContain('no volume');

  const failures = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(failures).toContainText('Output WAV exceeds the 100 MB browser memory ceiling.');
  await expect(failures).toContainText('cannot be reached from this tool');
  await expect(failures).toContainText('One pulsing tone instead of two steady tones');

  // The guide itself makes none of the banned trust claims and no health claims.
  const guideText = (await page.locator('.tool-marketing-stack').textContent()) ?? '';
  expect(guideText).not.toMatch(/runs in your browser|no sign-?up required|original stays intact|no uploads required|zero uploads/i);
  expect(guideText).not.toMatch(/improve(s|d)? (focus|sleep|concentration|memory)|entrain(s|ment)? (your|the) brain|treat(s|ment)? (for|of)/i);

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

test('binaural-beats runs through the real controls: 220/235 Hz stereo WAV, one tone per channel', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/binaural-beats/');

  // All three controls start at the registry defaults.
  await expect(page.locator('input[name="carrier"]')).toHaveValue('200');
  await expect(page.locator('input[name="beat"]')).toHaveValue('10');
  await expect(page.locator('input[name="duration"]')).toHaveValue('5');

  // Beat/duration are secondary fields: open the workspace first.
  await page.locator('[data-wb-run]').click();
  await page.locator('input[name="carrier"]').waitFor({ state: 'visible' });
  await page.locator('input[name="carrier"]').fill('220');
  await page.locator('input[name="beat"]').fill('15');
  await page.locator('input[name="duration"]').fill('3');
  const out = await generate(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Stereo binaural WAV: Left 220 Hz / Right 235 Hz (15 Hz beat).');

  const wav = parseWav(out);
  expect(wav.channels).toBe(2);
  expect(wav.sampleRate).toBe(44100);
  expect(wav.bits).toBe(16);
  expect(wav.frames).toBe(132300);
  expect(Math.abs(wav.duration - 3)).toBeLessThan(0.05);
  expect(out.length).toBe(529244);

  // Middle second (integer cycles of both tones): left is dominated by 220 Hz,
  // right by 235 Hz, and peaks sit near the fixed 0.35 amplitude.
  const start = wav.sampleRate;
  const end = start + wav.sampleRate;
  const left220 = goertzelPower(wav.left, wav.sampleRate, 220, start, end);
  const left235 = goertzelPower(wav.left, wav.sampleRate, 235, start, end);
  const right220 = goertzelPower(wav.right, wav.sampleRate, 220, start, end);
  const right235 = goertzelPower(wav.right, wav.sampleRate, 235, start, end);
  expect(left220).toBeGreaterThan(left235 * 20);
  expect(right235).toBeGreaterThan(right220 * 20);

  let peakL = 0;
  let peakR = 0;
  for (let i = start; i < end; i += 13) {
    peakL = Math.max(peakL, Math.abs(wav.left[i]));
    peakR = Math.max(peakR, Math.abs(wav.right[i]));
  }
  expect(peakL).toBeGreaterThan(8000);
  expect(peakL).toBeLessThan(16000);
  expect(peakR).toBeGreaterThan(8000);
  expect(peakR).toBeLessThan(16000);
});

test('binaural-beats flags out-of-range typed values at the field and shows no error for an empty field', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/binaural-beats/');

  // The fields carry the registry ranges as min/max attributes.
  const carrier = page.locator('input[name="carrier"]');
  await expect(carrier).toHaveAttribute('min', '60');
  await expect(carrier).toHaveAttribute('max', '1000');
  await expect(page.locator('input[name="beat"]')).toHaveAttribute('min', '1');
  await expect(page.locator('input[name="beat"]')).toHaveAttribute('max', '40');
  await expect(page.locator('input[name="duration"]')).toHaveAttribute('min', '1');
  await expect(page.locator('input[name="duration"]')).toHaveAttribute('max', '30');

  // A carrier above max is flagged by native validation (rangeOverflow).
  // The processor-side clamp to 60–1,000 / 1–40 / 1–30 is code-verified in
  // media-suite.ts and mirrored by the probe, but not asserted via a run
  // here: this tool live-runs on field changes, which may bypass submit
  // validation, so a typed out-of-range run is not a deterministic refusal.
  await carrier.fill('2000');
  const overflow = await carrier.evaluate((el: HTMLInputElement) => el.validity.rangeOverflow);
  expect(overflow).toBe(true);

  // An empty field is not an error state: the field stays valid and the
  // generator clamps the resulting 0 to the minimum (code-verified).
  await carrier.fill('');
  const emptyValid = await carrier.evaluate((el: HTMLInputElement) => el.validity.valid);
  expect(emptyValid).toBe(true);
  await expect(page.getByRole('alert')).toHaveCount(0);

  // The shared 100 MB writer ceiling is unreachable from these controls:
  // even the maximum 30 s stereo render is 5,292,044 bytes.
  expect(44 + 44100 * 30 * 2 * 2).toBe(5292044);
  expect(44 + 44100 * 30 * 2 * 2).toBeLessThan(100 * 1024 * 1024);
});

test('binaural-beats landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/binaural-beats/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for binaural-beats stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/binaural-beats/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bb-strip')).toHaveCount(0);
});
