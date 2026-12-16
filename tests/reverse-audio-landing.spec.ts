import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The processor mirrors every decoded channel end to start and exports
// 16-bit WAV as `<stem>-reversed.wav` with meta `Reversed <s>s audio clip.`
// (see processMediaSuite in src/tools/suite/media-suite.ts). There is no
// fixture on disk for this tool, so the run tests below build a small
// asymmetric ramp WAV in Node: a linear ramp reversed is still a linear
// ramp, which stays checkable even if the browser decodes at its own
// sample rate (decodeAudioData may resample).
function makeRampWav(seconds = 0.5, sampleRate = 22050) {
  const len = Math.round(sampleRate * seconds);
  const buffer = Buffer.alloc(44 + len * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + len * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i += 1) {
    const v = Math.round((((i / (len - 1)) * 2 - 1) * 0.5) * 32767);
    buffer.writeInt16LE(v, 44 + i * 2);
  }
  return buffer;
}

function parseWav(buffer: Buffer) {
  expect(buffer.subarray(0, 4).toString()).toBe('RIFF');
  expect(buffer.subarray(8, 12).toString()).toBe('WAVE');
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  const samples: number[] = [];
  for (let i = 0; i < frames; i += 1) samples.push(buffer.readInt16LE(44 + i * channels * 2));
  return { channels, sampleRate, bits, frames, duration: frames / sampleRate, samples };
}

// Pearson correlation of the output against the sample index (equivalent to
// correlating against an ideal ramp, since the index is linear in time):
// rate-independent, so it holds whatever rate the browser decodes at.
function rampCorrelation(samples: number[]) {
  const n = samples.length;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += i;
    sumY += samples[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i += 1) {
    cov += (i - meanX) * (samples[i] - meanY);
    varX += (i - meanX) * (i - meanX);
    varY += (samples[i] - meanY) * (samples[i] - meanY);
  }
  return cov / Math.sqrt(varX * varY);
}

async function reverse(page: Page, name: string, buffer: Buffer, expectedLink: string) {
  await page.locator('[data-wb-file]').setInputFiles({ name, mimeType: 'audio/wav', buffer });
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${expectedLink}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(expectedLink);
  return readFile((await download.path())!);
}

test('reverse-audio landing composes the mirror treatment and matches page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(request.url());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  const response = await page.goto('/media-tools/reverse-audio/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Reverse Audio');
  await expectPublicGuide(page);

  const guide = page.locator('.tool-marketing-stack');

  // Bespoke overview: before/after flip strip, not the standard cards.
  await expect(guide.locator('#ra-mirror-title')).toHaveText('Flip a recording end to start');
  await expect(guide.locator('.ra-mirror .sub-lead')).not.toBeEmpty();
  await expect(guide.locator('.ra-side h3')).toHaveText(['Original order', 'Reversed order']);
  const forward = await guide.locator('.ra-side').first().locator('.ra-chips').innerText();
  const backward = await guide.locator('.ra-side').nth(1).locator('.ra-chips').innerText();
  expect(forward.replace(/\s+/g, ' ')).toContain('One');
  expect(backward.replace(/\s+/g, ' ')).toContain('Three');
  expect(forward.indexOf('One')).toBeLessThan(forward.indexOf('Three'));
  expect(backward.indexOf('Three')).toBeLessThan(backward.indexOf('One'));

  // Bespoke anatomy: what the mirror changes versus what it carries over.
  await expect(guide.locator('#ra-facts-title')).toHaveText('What flips, and what stays the same');
  await expect(guide.locator('.ra-facts-grid h3')).toHaveText(['Mirrored end to start', 'Carried over untouched']);

  // How-to keeps the real field label and run button, plus the workspace shot.
  await expect(guide.locator('.landing-howto h2')).toHaveText('Reverse a recording backwards');
  expect(await guide.locator('.landing-howto ol > li').count()).toBe(3);
  const steps = await guide.locator('.landing-howto ol').innerText();
  expect(steps).toContain('Choose audio file');
  expect(steps).toContain('Reverse Audio');
  await expect(guide.locator('.workspace-shot img')).toHaveAttribute('src', '/tool-previews/reverse-audio.webp');

  // Worked example names the real status line, filename pattern, and limits.
  await expect(guide.locator('#ra-example-title')).toHaveText('Example: a voice memo that counts aloud');
  const example = await guide.locator('.guide-tip').innerText();
  expect(example).toContain('Reversed 2.00s audio clip');
  expect(example).toContain('memo-reversed.wav');
  const copy = await guide.innerText();
  expect(copy.match(/50 MB/g)?.length).toBe(1);
  expect(copy.match(/100 MB/g)?.length).toBe(1);

  // Decisions route to the three real sibling tools.
  await expect(guide.locator('#reverse-audio-decisions')).toBeVisible();
  expect(await guide.locator('section[aria-labelledby="reverse-audio-decisions"] dt').count()).toBe(3);
  for (const slug of ['audio-trim', 'normalize-audio', 'stereo-to-mono']) {
    await expect(guide.locator(`section[aria-labelledby="reverse-audio-decisions"] a[href="/media-tools/${slug}/"]`)).toBeVisible();
  }

  // Related tools, strengths, FAQs, and guides still render from the pattern.
  const related = guide.locator('.landing-related a');
  expect(await related.count()).toBe(3);
  for (const slug of ['audio-trim', 'normalize-audio', 'stereo-to-mono']) {
    await expect(guide.locator(`.landing-related a[href="/media-tools/${slug}/"]`)).toHaveCount(1);
  }
  for (const title of ['Whole-clip reversal', 'Playback preview first', 'Channels kept intact']) {
    await expect(guide.locator('.landing-strengths')).toContainText(title);
  }
  expect(await guide.locator('.faq-item').count()).toBe(4);
  await expect(guide.locator('.faq-item').first()).toHaveAttribute('open', '');
  for (const question of [
    'Will the reversed clip sound like my recording played backwards?',
    'Does reversing change the length or quality of the audio?',
    'Can I flip the reversed file back to normal?',
    'Which recordings can I reverse?',
  ]) {
    await expect(guide.locator('.faq-section')).toContainText(question);
  }
  expect(await guide.locator('.landing-guides a').count()).toBe(2);

  expect(await guide.locator('a[download], details:not(.faq-item)').count()).toBe(0);
  expect(copy.split(/\s+/).length).toBeLessThanOrEqual(900);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(uploads).toEqual([]);
});

test('reverse-audio run mirrors an asymmetric clip end to start and restores it on a second pass', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/media-tools/reverse-audio/');
  const out = await reverse(page, 'ramp.wav', makeRampWav(), 'ramp-reversed.wav');
  await expect(page.locator('[data-wb-meta]')).toContainText('Reversed 0.50s audio clip.');

  const wav = parseWav(out);
  expect(wav.channels).toBe(1);
  expect(wav.bits).toBe(16);
  expect(Math.abs(wav.duration - 0.5)).toBeLessThan(0.01);
  // A rising ramp must come back falling: strong negative-slope correlation,
  // loud start, quiet mirrored end, and the sign flip past the middle.
  const normalized = wav.samples.map((v) => v / 32768);
  expect(rampCorrelation(wav.samples)).toBeLessThan(-0.999);
  expect(normalized[0]).toBeGreaterThan(normalized[normalized.length - 1]);
  expect(normalized[0]).toBeGreaterThan(0);
  expect(normalized[normalized.length - 1]).toBeLessThan(0);
  expect(normalized[Math.floor(normalized.length * 0.25)]).toBeGreaterThan(normalized[Math.floor(normalized.length * 0.75)]);

  // Running the flipped file again restores the forward order (per the FAQ).
  await page.goto('/media-tools/reverse-audio/');
  const restored = await reverse(page, 'ramp-reversed.wav', out, 'ramp-reversed-reversed.wav');
  await expect(page.locator('[data-wb-meta]')).toContainText('Reversed 0.50s audio clip.');
  const wav2 = parseWav(restored);
  expect(wav2.frames).toBe(wav.frames);
  expect(rampCorrelation(wav2.samples)).toBeGreaterThan(0.999);
  let peak = 0;
  for (let i = 0; i < wav.frames; i += 1) {
    peak = Math.max(peak, Math.abs(wav2.samples[i] - wav.samples[wav.frames - 1 - i]));
  }
  expect(peak).toBeLessThanOrEqual(4);
});

test('reverse-audio refuses an undecodable file with no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/media-tools/reverse-audio/');
  await page.locator('[data-wb-file]').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode audio in this browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('reverse-audio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/reverse-audio/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for reverse-audio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/reverse-audio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ra-mirror')).toHaveCount(0);
});
