import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Probe fixtures (generated in .scratch/media-info-probe/probe.mjs):
// tone-0.5s.wav is a hand-written 16-bit PCM WAV: 8000 Hz mono, 4000 frames
// of silence, 8000 data bytes, 8044 bytes total; header math gives exactly
// 0.5 s. Every synthetic meta/rows expectation in cases.json comes from
// replicating the media-info branch of src/tools/suite/media-suite.ts
// (lines 224-242) verbatim: isVideo from video.videoWidth > 0, meta
// `${name} · ${duration.toFixed(2)}s`, Duration `${duration.toFixed(3)}
// seconds`, Size `${(size / 1024).toFixed(1)} KB`, Track Kind
// `Video (<w> × <h> px)` or 'Audio only'.
// Equivalence: the processor reads the file through a real <video> element
// (loadVideoMetadata, lines 57-84: muted, preload metadata, waits for
// loadeddata, Infinity durations seek past the end with a 3000 ms fallback),
// so the live replay below asserts the Duration row and meta duration
// numerically within tolerance of the header value instead of byte-for-byte,
// while Filename/Type/Size/Track Kind and the row shapes stay exact.
const ROUTE = '/media-tools/media-info/';
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/media-info/${name}`, import.meta.url));
const casesFile = fixture('cases.json');
const wavFile = fixture('tone-0.5s.wav');

const BANNED_PHRASES = [
  'runs in your browser',
  'no sign-up required',
  'no sign up required',
  'original stays intact',
  'no uploads required',
  'zero uploads',
  'never leaves your browser',
  'not uploaded',
  '100% local',
  'locally',
];

interface ProbeCase {
  name: string;
  file: { name: string; type: string; size: number };
  meta: string;
  rows: string[][];
}

interface CasesBook {
  wav: {
    file: string;
    declaredType: string;
    sampleRate: number;
    channels: number;
    bits: number;
    frames: number;
    dataBytes: number;
    size: number;
    expectedDurationSeconds: number;
  };
  cases: ProbeCase[];
  errors: { undecodable: string; noFile: string };
}

async function loadCases(): Promise<CasesBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CasesBook;
}

function byName(cases: ProbeCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

async function readOutputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => (cell.textContent ?? '').trim())),
  );
}

test('media-info landing presents the guide without sample downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const book = await loadCases();
  const cases = byName(book.cases);
  const worked = cases.get('worked example wav tone-0.5s.wav')!;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/media-tools\/media-info\/$/);
  await expect(page.getByRole('heading', { name: 'Media File Inspector', level: 1 })).toBeVisible();

  for (const id of ['inspect-steps', 'worked-example', 'what-each-row-shows', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .mi-guide: chrome and definition copy outside this section are
  // not part of this landing copy.)
  const guideText = (await page.locator('.mi-guide').textContent())!.toLowerCase();
  for (const banned of BANNED_PHRASES) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.mi-guide a[href^="/examples/"], .mi-guide a[download]')).toHaveCount(0);
  // Detail stays in one closed <details>: how the reading is taken.
  const details = page.locator('.mi-technical');
  await expect(details).toHaveCount(1);
  for (const detail of await details.all()) {
    expect(await detail.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  }

  // The picker is the single audio/video file field from the registry.
  await expect(page.locator('input[data-wb-file]')).toHaveAttribute('accept', 'audio/*,video/*');
  await expect(page.locator('input[data-wb-import]')).toHaveCount(0);
  // multiple is absent for a single-file field.
  expect(await page.locator('input[data-wb-file]').evaluate((el) => (el as HTMLInputElement).multiple)).toBe(false);

  // The WAV fixture really is the probe input, with the quoted header facts.
  const wavBytes = await readFile(wavFile);
  expect(wavBytes.length).toBe(book.wav.size);
  expect(wavBytes.length).toBe(8044);
  expect(wavBytes.subarray(0, 4).toString()).toBe('RIFF');
  expect(wavBytes.subarray(8, 12).toString()).toBe('WAVE');
  expect(wavBytes.readUInt32LE(4)).toBe(8036);
  expect(wavBytes.readUInt16LE(20)).toBe(1);
  expect(wavBytes.readUInt16LE(22)).toBe(book.wav.channels);
  expect(wavBytes.readUInt32LE(24)).toBe(book.wav.sampleRate);
  expect(wavBytes.readUInt32LE(28)).toBe(16000);
  expect(wavBytes.readUInt16LE(32)).toBe(2);
  expect(wavBytes.readUInt16LE(34)).toBe(book.wav.bits);
  expect(wavBytes.readUInt32LE(40)).toBe(book.wav.dataBytes);
  expect(book.wav.frames / book.wav.sampleRate).toBe(book.wav.expectedDurationSeconds);
  expect(book.wav.expectedDurationSeconds).toBe(0.5);
  expect(book.errors.undecodable).toBe('Could not decode this media file in the current browser.');

  expect(worked.meta).toBe('tone-0.5s.wav · 0.50s');
  expect(worked.rows).toEqual([
    ['Property', 'Value'],
    ['Filename', 'tone-0.5s.wav'],
    ['Type', 'audio/wav'],
    ['Size', '7.9 KB'],
    ['Duration', '0.500 seconds'],
    ['Track Kind', 'Audio only'],
  ]);

  // The guide's worked table is that probe output verbatim.
  const guideRows = await page.locator('.mi-table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => (cell.textContent ?? '').trim())),
  );
  expect(guideRows).toEqual(worked.rows);

  // Steps quote the real controls: Choose audio or video file (audio/*,
  // video/*) and the Inspect Media run button, with the meta-line format.
  const steps = page.locator('.mi-steps');
  await expect(steps).toContainText('Choose audio or video file');
  await expect(steps).toContainText('audio/*');
  await expect(steps).toContainText('video/*');
  await expect(steps).toContainText('Inspect Media');
  await expect(steps).toContainText('Property / Value');
  await expect(steps).toContainText('no download');

  // Worked example also carries the video and long-duration outcomes verbatim.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('tone-0.5s.wav · 0.50s');
  await expect(example).toContainText('0.500 seconds');
  await expect(example).toContainText('Audio only');
  await expect(example).toContainText('7.9 KB');
  await expect(example).toContainText('65.400 seconds');
  await expect(example).toContainText('Video (1920 × 1080 px)');
  await expect(example).toContainText('1024.0 KB');
  await expect(example).toContainText('3723.456 seconds');

  // Row truths as coded: Unknown fallback, always-KB size, raw-seconds
  // duration, kind from the element's intrinsic width.
  const rowsSection = page.locator('section[aria-labelledby="what-each-row-shows"]');
  await expect(rowsSection).toContainText('Filename');
  await expect(rowsSection).toContainText('Unknown');
  await expect(rowsSection).toContainText('51200.0 KB');
  await expect(rowsSection).toContainText('65.457 seconds');
  await expect(rowsSection).toContainText('Audio only');
  await expect(rowsSection).toContainText('no separate Width, Height or Resolution row');

  // Limits and errors: the undecodable refusal verbatim, the element-based
  // reading and its 3,000 ms Infinity fallback in the closed disclosure.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Could not decode this media file in the current browser.');
  await expect(limits).toContainText('videoWidth');
  await expect(limits).toContainText('3,000 ms');
  await expect(limits).toContainText('Infinity seconds');
  await expect(limits).toContainText('Audio only');
  await expect(limits).toContainText('No download is produced');

  // No FAQ marketing content exists for this tool: no visible FAQs, and the
  // structured data carries no FAQPage node if present at all.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Media File Inspector', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('media-info replay: the WAV fixture reproduces the probe rows with an element-read duration near 0.5s', async ({ page }) => {
  // Headless WebKit never fires loadeddata for this WAV blob (observed: run stays
  // in flight past 90s with the button disabled and no error), and the processor
  // waits on loadeddata with no timeout, so the decode path is asserted on
  // Chromium only. The refusal tests below still run on every engine.
  test.skip(
    test.info().project.name.includes('webkit'),
    'Headless WebKit does not reach loadeddata for the WAV fixture; see comment above.',
  );
  test.setTimeout(90_000);
  const book = await loadCases();
  const worked = byName(book.cases).get('worked example wav tone-0.5s.wav')!;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);
  // This tool is a WorkbenchWorkflow file tool (registry: single file field
  // accepting audio/* and video/*, makeTool liveRun defaults true), so
  // choosing a file enters the workspace and runs automatically;
  // [data-wb-run] ("Inspect Media") re-runs on the same chosen file.
  await page.locator('input[data-wb-file]').setInputFiles({
    name: worked.file.name,
    mimeType: worked.file.type,
    buffer: await readFile(wavFile),
  });
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-wb-run]').click();

  // Meta line: same form as the probe, duration read by the element so it is
  // asserted numerically within tolerance of the 0.5 s header value.
  await expect
    .poll(async () => ((await page.locator('[data-wb-meta]').textContent()) ?? '').trim(), { timeout: 20_000 })
    .toMatch(/^tone-0\.5s\.wav · \d+\.\d{2}s$/);
  const metaText = (await page.locator('[data-wb-meta]').textContent()) ?? '';
  const metaSeconds = Number.parseFloat(metaText.split('·')[1] ?? '');
  expect(Math.abs(metaSeconds - book.wav.expectedDurationSeconds)).toBeLessThan(0.05);

  await expect.poll(() => readOutputRows(page), { timeout: 20_000 }).toHaveLength(worked.rows.length);
  const rows = await readOutputRows(page);
  expect(rows[0]).toEqual(['Property', 'Value']);
  expect(rows[1]).toEqual(['Filename', 'tone-0.5s.wav']);
  expect(rows[2]).toEqual(['Type', 'audio/wav']);
  expect(rows[3]).toEqual(['Size', '7.9 KB']);
  expect(rows[4]?.[0]).toBe('Duration');
  expect(rows[4]?.[1]).toMatch(/^\d+\.\d{3} seconds$/);
  const durationSeconds = Number.parseFloat(rows[4]?.[1] ?? '');
  expect(Math.abs(durationSeconds - book.wav.expectedDurationSeconds)).toBeLessThan(0.05);
  expect(rows[5]).toEqual(['Track Kind', 'Audio only']);
  // Audio reading: no video dimensions anywhere in the output.
  const outputText = rows.flat().join(' ');
  expect(outputText).not.toContain('px');
  expect(outputText).not.toContain('Resolution');

  await expect(page.locator('[data-wb-error]')).toBeHidden();
  // Rows-only result: no download is offered for it.
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('media-info refuses an undecodable file with the processor message verbatim and no table', async ({ page }) => {
  test.setTimeout(90_000);
  const book = await loadCases();
  await page.goto(ROUTE);
  await page.locator('input[data-wb-file]').setInputFiles({
    name: 'notes.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('not media'),
  });
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(book.errors.undecodable);
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('media-info refuses with no file chosen, on the app workspace where the run button is reachable', async ({ page }) => {
  const book = await loadCases();
  // On the public landing the run button stays hidden in file-hero stage
  // until a file is chosen (liveRun then runs automatically), so the
  // no-file processor message is exercised on /app/ instead.
  await page.goto('/app/media-info/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(book.errors.noFile);
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
});

test('media-info landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for media-info stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/media-info/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mi-guide')).toHaveCount(0);
});
