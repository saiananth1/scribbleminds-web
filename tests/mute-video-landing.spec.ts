import { expectPublicGuide } from './public-guide';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe facts come from .scratch/mute-video-probe/probe.mjs, which extracts
// them from the real processor (src/tools/suite/media-extras.ts) and registry
// (src/tools/suite/registry.ts:4050) and writes
// tests/fixtures/examples/mute-video/cases.json:
// - Decode path: a hidden <video> element (muted, preload=auto); frames are
//   drawn to a canvas sized to the picture rounded to even numbers, and the
//   canvas stream (captureStream(30)) is recorded with MediaRecorder while
//   the clip plays at 1x from 0. Recording stops at the clip end or after
//   120 s elapsed, whichever comes first.
// - Recorder mime candidates, in order: video/webm;codecs=vp9,opus,
//   video/webm;codecs=vp8,opus, video/webm, video/mp4 (first supported wins;
//   the download is .mp4 only for the last). Default video bitrate
//   2,500,000 bits per second.
// - The mute branch sets includeAudio:false, so only the canvas track reaches
//   the recorder: the output has no audio track at all. Meta is
//   "Removed the audio track (re-recorded video only)." and the filename is
//   <stem>-mute-video.<ext> (slug.replace('video-', '') leaves "mute-video"
//   unchanged, as the slug contains no "video-" substring).
//
// Live success replay is deliberately NOT run here: ffmpeg/ffprobe are absent
// from PATH in the probe environment, so no decodable mute-video fixture was
// generated (cases.json records ffmpeg.fixtureGenerated=false and the gap).
// When a fixture can be generated, the replay should upload it, run
// [data-wb-run], await the download with a generous timeout (realtime
// recording takes about the clip's length), assert the filename/meta above,
// then probe the downloaded blob in-page through a media element and check
// it plays with no audioTracks and a duration close to the source. Until
// then this spec covers the structure path and the processor's own refusal
// errors only.
const casesPath = fileURLToPath(new URL('./fixtures/examples/mute-video/cases.json', import.meta.url));

interface MuteCases {
  processor: {
    mimeCandidates: string[];
    meta: string;
    maxRecordSeconds: number;
    videoBitsPerSecondDefault: number;
    errors: Record<string, string>;
  };
  workedTrace: {
    inputName: string;
    canvasSize: number[];
    filenameWebm: string;
    filenameMp4: string;
  };
  ffmpeg: { onPath: boolean; fixtureGenerated: boolean };
}

test('mute-video landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/media-tools/mute-video/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/mute-video\/$/);
  await expect(page.getByRole('heading', { name: 'Mute Video', level: 1 })).toBeVisible();

  for (const id of ['mute-steps', 'worked-example', 'no-audio-track', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The probe cases really carry the facts the guide quotes, and record the
  // ffmpeg gap behind the refusal-only live coverage below.
  const cases = JSON.parse(await readFile(casesPath, 'utf8')) as MuteCases;
  expect(cases.processor.mimeCandidates).toEqual([
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ]);
  expect(cases.processor.meta).toBe('Removed the audio track (re-recorded video only).');
  expect(cases.processor.maxRecordSeconds).toBe(120);
  expect(cases.processor.videoBitsPerSecondDefault).toBe(2500000);
  expect(cases.workedTrace.filenameWebm).toBe('clip-mute-video.webm');
  expect(cases.workedTrace.filenameMp4).toBe('clip-mute-video.mp4');
  expect(cases.workedTrace.canvasSize).toEqual([320, 180]);
  expect(cases.ffmpeg.onPath).toBe(false);
  expect(cases.ffmpeg.fixtureGenerated).toBe(false);

  // Steps quote the real controls; there are no other fields to quote.
  const steps = page.locator('.mv-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('.mp4');
  await expect(steps).toContainText('.mkv');
  await expect(steps).toContainText('Mute Video');
  await expect(steps).toContainText('-mute-video.webm');
  await expect(steps).toContainText('-mute-video.mp4');
  await expect(steps).toContainText('Removed the audio track (re-recorded video only).');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('clip.mp4');
  await expect(worked).toContainText('320×180');
  await expect(worked).toContainText('322×182');
  await expect(worked).toContainText('640×480');
  await expect(worked).toContainText('clip-mute-video.webm');
  await expect(worked).toContainText('archive.tar-mute-video.webm');

  // No-audio-track truth: canvas stream only, picture re-encoded at the
  // recorder's fixed bitrate, realtime up to 120 s, already-silent input
  // takes the same path, with neighbours linked.
  const points = page.locator('section[aria-labelledby="no-audio-track"]');
  await expect(points).toContainText('no audio track at all');
  await expect(points).toContainText('never added');
  await expect(points).toContainText('2,500,000 bits per second');
  await expect(points).toContainText('120 seconds');
  await expect(points).toContainText('already-silent');
  await expect(points.locator('a[href="/media-tools/extract-audio/"]')).toBeVisible();
  await expect(points.locator('a[href="/media-tools/video-inspector/"]')).toBeVisible();

  // Requirement detail stays in a closed disclosure, with the verified
  // recorder order and caps inside it.
  const details = page.locator('.mv-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const requirementsText = await page.locator('section[aria-labelledby="file-requirements"]').textContent();
  expect(requirementsText).toContain('video/webm;codecs=vp9,opus');
  expect(requirementsText).toContain('video/webm;codecs=vp8,opus');
  expect(requirementsText).toContain('video/webm');
  expect(requirementsText).toContain('video/mp4');
  expect(requirementsText).toContain('-mute-video.webm');
  expect(requirementsText).toContain('-mute-video.mp4');
  expect(requirementsText).toContain('120');
  expect(requirementsText).toContain('2,500,000');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a video file first.');
  await expect(failures).toContainText('Could not decode this media file in the current browser.');
  await expect(failures).toContainText('Selected file has no video track.');
  await expect(failures).toContainText('This browser has no MediaRecorder — video export needs Chrome, Edge, Firefox, or Safari 17+.');
  await expect(failures).toContainText('Canvas unavailable.');
  await expect(failures).toContainText('Playback was blocked — interact with the page, then run again.');
  await expect(failures).toContainText('Recording produced no data.');
  await expect(failures).toContainText('Could not seek to 0.00s.');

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

test('mute-video refuses non-video payloads with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // No file chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose a video file first." is unreachable from
  // this UI (the guide quotes it from code).

  // A non-video payload named .mp4 is refused at the video load step.
  await page.goto('/media-tools/mute-video/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode this media file in the current browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // A non-video payload named .webm is refused the same way.
  await page.goto('/media-tools/mute-video/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.webm', mimeType: 'video/webm', buffer: Buffer.from('not a video') });
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Could not decode this media file in the current browser.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('mute-video landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/media-tools/mute-video/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for mute-video stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/mute-video/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mv-strip')).toHaveCount(0);
});
