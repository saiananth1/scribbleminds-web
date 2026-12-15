import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixture (generated in .scratch/dtmf-generator-probe/probe.mjs):
// dtmf-5hashstara.wav mirrors the processor's plain-JS sine render for
// digits '5#*A': sr 22050, per digit 3087 tone samples (140 ms) + 1323 gap
// samples (60 ms), (sin f1 + sin f2) * 0.25 * env with env ramping linearly
// over the first/last 110 samples of each tone. Mono 16-bit PCM, 17,640
// frames, 0.80 s, 35,324 bytes; gaps are exact silence.
const fixturePath = fileURLToPath(new URL('./fixtures/examples/dtmf-generator/dtmf-5hashstara.wav', import.meta.url));

const SR = 22050;
const TONE = 3087;
const GAP = 1323;
const SLOT = TONE + GAP;
const ALL_FREQS = [697, 770, 852, 941, 1209, 1336, 1477, 1633];
const PAIRS: Record<string, [number, number]> = {
  '5': [770, 1336],
  '#': [941, 1477],
  '*': [941, 1209],
  A: [697, 1633],
};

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

async function enterWorkspace(page: Page) {
  // Clicking the run button on the landing stage opens the workspace and
  // renders the prefilled default sequence.
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Generated DTMF sequence for "1234567890#*"', { timeout: 60000 });
}

async function generate(page: Page) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: 'Download dtmf-sequence.wav', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('dtmf-sequence.wav');
  return readFile((await download.path())!);
}

test('dtmf-generator landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/dtmf-generator/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/dtmf-generator\/$/);
  await expect(page.getByRole('heading', { name: 'DTMF Telephone Tone Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-steps', 'worked-example', 'frequency-pairs', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe fixture really is the recorded mono 22,050 Hz render.
  const fixture = await readFile(fixturePath);
  expect(fixture.length).toBe(35324);
  const fixtureWav = parseWav(fixture);
  expect(fixtureWav).toMatchObject({ channels: 1, sampleRate: 22050, bits: 16, frames: 17640, duration: 0.8 });

  // Steps quote the real single field, its default and the fixed output name.
  const steps = page.locator('.dt-steps');
  await expect(steps).toContainText('Digits (0–9, *, #, A–D)');
  await expect(steps).toContainText('1234567890#*');
  await expect(steps).toContainText('no duration, gap or volume control');
  await expect(steps).toContainText('Generate DTMF');
  await expect(steps).toContainText('dtmf-sequence.wav');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('5#*A');
  await expect(worked).toContainText('770 + 1336');
  await expect(worked).toContainText('941 + 1477');
  await expect(worked).toContainText('941 + 1209');
  await expect(worked).toContainText('697 + 1633');
  await expect(worked).toContainText('17,640');
  await expect(worked).toContainText('35,324');
  await expect(worked).toContainText('52,920');
  await expect(worked).toContainText('105,884');
  await expect(worked).toContainText('0.244');
  await expect(worked).toContainText('0.250');
  await expect(worked).toContainText('110 samples');

  // The full 4x4 pair matrix from the code table, plus the sibling tone tool.
  const matrix = page.locator('section[aria-labelledby="frequency-pairs"]');
  await expect(matrix).toContainText('697 Hz row');
  await expect(matrix).toContainText('770 Hz row');
  await expect(matrix).toContainText('852 Hz row');
  await expect(matrix).toContainText('941 Hz row');
  await expect(matrix).toContainText('697 + 1633');
  await expect(matrix).toContainText('941 + 1209');
  await expect(matrix).toContainText('941 + 1633');
  await expect(matrix.locator('a[href="/media-tools/tone-generator/"]')).toBeVisible();

  // Size/level detail stays in a closed disclosure, with the caps inside it.
  const details = page.locator('.dt-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const limitsText = await page.locator('section[aria-labelledby="limits-and-errors"]').textContent();
  expect(limitsText).toContain('8,820');
  expect(limitsText).toContain('104,852,204');
  expect(limitsText).toContain('11,889');
  expect(limitsText).toContain('no volume');

  const failures = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(failures).toContainText('Enter valid DTMF digits (0–9, *, #, A–D).');
  await expect(failures).toContainText('AB3#');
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

test('dtmf-generator runs through the real controls: 5#*A mono WAV with the coded tone pair per segment', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/dtmf-generator/');

  // The single field starts at the registry default.
  await expect(page.locator('input[name="digits"]')).toHaveValue('1234567890#*');

  await enterWorkspace(page);
  await page.locator('input[name="digits"]').fill('5#*A');
  const out = await generate(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Generated DTMF sequence for "5#*A"');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.sampleRate).toBe(22050);
  expect(wav.bits).toBe(16);
  expect(wav.frames).toBe(17640);
  expect(Math.abs(wav.duration - 0.8)).toBeLessThan(0.01);
  expect(out.length).toBe(35324);

  // Each 200 ms slot: its coded pair dominates the steady interior, the
  // following 60 ms gap is exact silence, and peaks sit near 0.5 full scale.
  Object.keys(PAIRS).forEach((digit, idx) => {
    const [low, high] = PAIRS[digit];
    const base = idx * SLOT;
    const start = base + 110;
    const end = base + TONE - 110;
    const pLow = goertzelPower(wav.samples, SR, low, start, end);
    const pHigh = goertzelPower(wav.samples, SR, high, start, end);
    let otherMax = 0;
    for (const f of ALL_FREQS) {
      if (f === low || f === high) continue;
      otherMax = Math.max(otherMax, goertzelPower(wav.samples, SR, f, start, end));
    }
    expect(pLow).toBeGreaterThan(otherMax * 20);
    expect(pHigh).toBeGreaterThan(otherMax * 20);

    let peak = 0;
    for (let i = start; i < end; i += 7) peak = Math.max(peak, Math.abs(wav.samples[i]));
    expect(peak).toBeGreaterThan(12000);
    expect(peak).toBeLessThan(17000);

    for (let i = base + TONE; i < base + SLOT; i += 1) {
      expect(wav.samples[i]).toBe(0);
    }
  });
});

test('dtmf-generator filters invalid characters, falls back on empty, and refuses an all-invalid entry', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/dtmf-generator/');
  await enterWorkspace(page);

  const digits = page.locator('input[name="digits"]');

  // Invalid characters are silently removed and a–d upper-cased: the output
  // line shows only what survived, at 4 digits = 17,640 frames.
  await digits.fill('aB-3 x#');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Generated DTMF sequence for "AB3#"', { timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty field is not an error: the generator substitutes the default
  // sequence (code-verified fallback in media-suite.ts).
  await digits.fill('');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Generated DTMF sequence for "1234567890#*"', { timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An entry with no valid character at all is the one refusal. Wait out the
  // silent live-run pass first, then submit explicitly so the error shows.
  await digits.fill('XYZ ---');
  await page.waitForTimeout(500);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toContainText('Enter valid DTMF digits (0–9, *, #, A–D).', { timeout: 60000 });

  // The shared 100 MB writer ceiling needs 11,889 valid characters
  // (8,820 bytes each); 11,888 still fit.
  expect(44 + 11888 * 8820).toBe(104852204);
  expect(44 + 11888 * 8820).toBeLessThanOrEqual(100 * 1024 * 1024);
  expect(44 + 11889 * 8820).toBeGreaterThan(100 * 1024 * 1024);
});

test('dtmf-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/dtmf-generator/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dtmf-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dtmf-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dt-strip')).toHaveCount(0);
});
