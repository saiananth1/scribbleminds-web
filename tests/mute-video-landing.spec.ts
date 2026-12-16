import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('mute-video landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/media-tools/mute-video/');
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
