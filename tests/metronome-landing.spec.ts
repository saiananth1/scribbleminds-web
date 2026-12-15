import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The metronome has no file output: its result is the live [data-clock]
// beat text and [data-status] line in TimerStudio.astro, driven by a plain
// setInterval(beat, 60000 / bpm) after an immediate first beat. The accent
// (1568 Hz against 880 Hz) has no DOM marker, so the replay asserts the UI
// state the accent maps to — the "Beat 1 / N" display — and never audibility
// (headless Chromium audio may be silent). Interval and counter values come
// from tests/fixtures/examples/metronome/cases.json, written by replicating
// the start branch in .scratch/metronome-probe/probe.mjs.
const ROUTE = '/utilities-tools/metronome/';

interface TimingCase {
  type?: string;
  bpm?: number;
  intervalMs?: number;
  beats?: number;
  displays?: string[];
}

async function loadCases(): Promise<TimingCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/metronome/cases.json', import.meta.url)), 'utf8'),
  ) as TimingCase[];
}

const clock = (page: Page) => page.locator('#studio-metronome [data-clock]');
const status = (page: Page) => page.locator('#studio-metronome [data-status]');
const bpmInput = (page: Page) => page.locator('#studio-metronome input[data-bpm]');
const bpmOut = (page: Page) => page.locator('#studio-metronome [data-bpm-out]');
const beatsInput = (page: Page) => page.locator('#studio-metronome input[data-beats]');
const startButton = (page: Page) => page.locator('#studio-metronome [data-action="start"]');
const pauseButton = (page: Page) => page.locator('#studio-metronome [data-action="pause"]');
const resetButton = (page: Page) => page.locator('#studio-metronome [data-action="reset"]');

// The workspace controls are hidden on the landing stage until the studio
// opens, so open the stage first and wait for the slider to show.
async function openWorkspace(page: Page) {
  await page.locator('[data-studio-launch]').click();
  await expect(bpmInput(page)).toBeVisible({ timeout: 15000 });
}

// The BPM control is a range slider (min 30, no step attribute), which
// locator.fill does not drive reliably, so set it by keyboard from a known
// anchor: Home jumps to the 30 BPM minimum, then one ArrowRight per BPM
// (the browser default step is 1 when no step attribute is set).
async function setBpmByKeyboard(page: Page, target: number) {
  await bpmInput(page).focus();
  await page.keyboard.press('Home');
  for (let value = 30; value < target; value++) {
    await page.keyboard.press('ArrowRight');
  }
  await expect(bpmInput(page)).toHaveValue(String(target));
  await expect(bpmOut(page)).toHaveText(String(target));
}

// Pause leaves the last Beat reading on screen; prove it stops changing for
// longer than two beat intervals at the current tempo.
async function expectClockStable(page: Page, waitMs: number) {
  const before = await clock(page).textContent();
  await page.waitForTimeout(waitMs);
  expect(await clock(page).textContent()).toBe(before);
  return before;
}

test('metronome landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const cases = await loadCases();
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/metronome\/$/);
  await expect(page.getByRole('heading', { name: /Metronome/, level: 1 })).toBeVisible();

  for (const id of ['set-the-tempo', 'worked-examples', 'how-beats-are-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Steps quote the real controls: slider, number field, Start/Pause labels.
  const steps = page.locator('.mn-steps');
  await expect(steps).toContainText('BPM slider');
  await expect(steps).toContainText('30 to 240');
  await expect(steps).toContainText('starts at 100');
  await expect(steps).toContainText('Beats per minute');
  await expect(steps).toContainText('Beats per bar');
  await expect(steps).toContainText('number field, not a dropdown');
  await expect(steps).toContainText('1 to 12');
  await expect(steps).toContainText('Start Metronome');
  await expect(steps).toContainText('Beat 1 / 4');
  await expect(steps).toContainText('120 BPM');
  await expect(steps).toContainText('sound plays through your audio output');
  await expect(steps).toContainText('higher');
  await expect(steps).toContainText('Pause before changing the settings');
  await expect(steps).toContainText('Metronome stopped.');

  // Worked examples carry the probe-verified 60000/BPM intervals (the 100 BPM
  // default interval is phrased as "a beat every 600 ms" below, not listed).
  const worked = page.locator('section[aria-labelledby="worked-examples"]');
  for (const timing of cases.filter((c) => c.type === 'timing' && c.bpm !== 100)) {
    await expect(worked).toContainText(`${timing.intervalMs!.toLocaleString('en-US')} ms between beats`);
  }
  await expect(worked).toContainText('120 BPM, 4 beats per bar');
  await expect(worked).toContainText('One bar lasts 2 seconds');
  await expect(worked).toContainText('600 ms');
  await expect(worked).toContainText('24 seconds');

  const how = page.locator('section[aria-labelledby="how-beats-are-counted"]');
  await expect(how).toContainText('60,000 divided by the BPM');
  await expect(how).toContainText('1,568 Hz');
  await expect(how).toContainText('880 Hz');
  await expect(how).toContainText('0.07 seconds');
  await expect(how).toContainText('no flashing dot row');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('No sound until Start Metronome is pressed');
  await expect(limits).toContainText('audio context is created and resumed');
  await expect(limits).toContainText('no tap tempo');
  await expect(limits).toContainText('— BPM');

  // Scheduling and envelope detail stays in a closed disclosure.
  const details = page.locator('.mn-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details).toContainText('setInterval(beat, 60000 / bpm)');
  await expect(details).toContainText('no lookahead queue');
  await expect(details).toContainText('0.18');
  await expect(details).toContainText('pagehide');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Metronome', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('metronome replay: slider tempo and beats per bar drive the beat counter, Pause freezes it', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  const sequence120x4 = cases.find((c) => c.type === 'sequence' && c.bpm === 120 && c.beats === 4)!;
  const expectedDisplays = sequence120x4.displays!.slice(0, 4);

  await page.goto(ROUTE);
  await openWorkspace(page);

  // Untouched defaults from the markup: slider 100 (output mirrors it), 4 beats.
  await expect(bpmInput(page)).toHaveValue('100');
  await expect(bpmOut(page)).toHaveText('100');
  await expect(beatsInput(page)).toHaveValue('4');
  await expect(clock(page)).toHaveText('00:00.0');
  await expect(status(page)).toHaveText('Ready.');
  await expect(startButton(page)).toHaveText('Start Metronome');
  await expect(pauseButton(page)).toHaveText('Pause');

  // 120 BPM via the slider keyboard anchor, 4 beats per bar in the number field.
  await setBpmByKeyboard(page, 120);
  await beatsInput(page).fill('4');
  await expect(beatsInput(page)).toHaveValue('4');

  await startButton(page).click();
  await expect(status(page)).toHaveText('120 BPM');
  // The first beat plays immediately, before any interval elapses.
  await expect(clock(page)).toHaveText(expectedDisplays[0], { timeout: 15000 });

  // Poll-based progression at 500 ms per beat: no fixed sleeps, generous timeouts.
  for (const display of expectedDisplays.slice(1)) {
    await expect(clock(page)).toHaveText(display, { timeout: 15000 });
  }

  // Changing the slider and Beats per bar mid-run updates the readout only:
  // the running tempo stays 120 BPM and the counter keeps its / 4 denominator,
  // because both settings were read once at Start.
  await bpmInput(page).focus();
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('ArrowRight');
  }
  await expect(bpmOut(page)).toHaveText('130');
  await beatsInput(page).fill('3');
  await expect(status(page)).toHaveText('120 BPM');
  // The accent beat (Beat 1, the 1568 Hz tone in the probe) returns on / 4.
  await expect(clock(page)).toHaveText('Beat 4 / 4', { timeout: 15000 });
  await expect(clock(page)).toHaveText('Beat 1 / 4', { timeout: 15000 });

  // Pause stops the interval: status flips and the counter text is stable
  // for well over two 500 ms intervals.
  await pauseButton(page).click();
  await expect(status(page)).toHaveText('Metronome stopped.');
  const frozen = await expectClockStable(page, 1300);
  expect(frozen).toMatch(/^Beat \d \/ 4$/);

  // Paused settings now apply: 60 BPM (1,000 ms beats) with 3 beats per bar.
  await setBpmByKeyboard(page, 60);
  await beatsInput(page).fill('3');
  await startButton(page).click();
  await expect(status(page)).toHaveText('60 BPM');
  await expect(clock(page)).toHaveText('Beat 1 / 3', { timeout: 15000 });
  await expect(clock(page)).toHaveText('Beat 2 / 3', { timeout: 15000 });
  await expect(clock(page)).toHaveText('Beat 3 / 3', { timeout: 15000 });
  await expect(clock(page)).toHaveText('Beat 1 / 3', { timeout: 15000 });

  await pauseButton(page).click();
  await expect(status(page)).toHaveText('Metronome stopped.');
  const frozen60 = await expectClockStable(page, 2300);
  expect(frozen60).toMatch(/^Beat \d \/ 3$/);

  // Reset restores the resting metronome clock text and status.
  await resetButton(page).click();
  await expect(status(page)).toHaveText('Reset.');
  await expect(clock(page)).toHaveText('— BPM');
});

test('metronome landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for metronome stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/metronome/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mn-section')).toHaveCount(0);
});
