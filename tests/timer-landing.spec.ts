import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
// Installed Playwright types lag the runtime option; the clock starts out
// advancing so the page opens normally, then tests that need an exact
// reading pause it at a stated instant (see freezeAt).
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}

// This timer counts down an entered minutes/seconds duration: its output is
// the live clock text in TimerStudio.astro (the plain-timer branch driving
// tickCountdown on performance.now(), formatted by fmtDur) plus the status
// line. The replay tests hold the page clock at a fixed instant and assert
// the exact first-frame clock text for fixed entered durations. Those
// values replicate the branch arithmetic in .scratch/timer-probe/probe.mjs
// (57 cases, including the zero-duration refusal and pause re-starts).
const ROUTE = '/utilities-tools/timer/';
const FROZEN = '2026-05-20T12:00:00Z';
const ZERO_ERROR = 'Set a duration first.';

const clock = (page: Page) => page.locator('#studio-timer [data-clock]');
const status = (page: Page) => page.locator('#studio-timer [data-status]');
const minutesInput = (page: Page) => page.locator('#studio-timer input[data-minutes]');
const secondsInput = (page: Page) => page.locator('#studio-timer input[data-seconds]');
const startButton = (page: Page) => page.locator('#studio-timer [data-action="start"]');
const pauseButton = (page: Page) => page.locator('#studio-timer [data-action="pause"]');
const resetButton = (page: Page) => page.locator('#studio-timer [data-action="reset"]');

// The workspace Minutes/Seconds fields are hidden on the landing stage until
// the studio opens, so open the stage first and wait for the fields to show.
// Attribute locators avoid collisions with the hero entry fields and with
// guide text quoting the labels.
async function openWorkspace(page: Page) {
  await page.locator('[data-studio-launch]').click();
  await expect(minutesInput(page)).toBeVisible({ timeout: 15000 });
}

// Enter a duration exactly as the branch reads it: raw field strings, so
// empty strings exercise the `value || 0` path too.
async function setDuration(page: Page, minutes: string, seconds: string) {
  await minutesInput(page).fill(minutes);
  await secondsInput(page).fill(seconds);
}

async function freezeAt(page: Page, time: string) {
  // Install a minute early with the clock advancing so the page can load, then
  // pause at the exact frozen instant (pauseAt to the install instant errors
  // once real time has elapsed past it).
  const early = new Date(new Date(time).getTime() - 60_000).toISOString();
  await installFrozenClock(page, early);
  await page.goto(ROUTE);
  await page.clock.pauseAt(new Date(time));
}

test('timer landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/timer/');
});

test('timer replay with the clock frozen: exact first-frame displays for fixed entered durations', async ({ page }) => {
  test.setTimeout(90_000);
  await freezeAt(page, FROZEN);
  await openWorkspace(page);
  await expect(clock(page)).toHaveText('00:00.0');
  await expect(status(page)).toHaveText('Ready.');

  // Untouched workspace defaults: Minutes 5, Seconds 0 -> five minutes.
  await expect(minutesInput(page)).toHaveValue('5');
  await expect(secondsInput(page)).toHaveValue('0');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('05:00');
  await expect(status(page)).toHaveText('Timer running.');

  // Reset restores the resting clock and status but leaves the fields alone.
  await resetButton(page).click();
  await expect(clock(page)).toHaveText('00:00.0');
  await expect(status(page)).toHaveText('Reset.');
  await expect(minutesInput(page)).toHaveValue('5');
  await expect(secondsInput(page)).toHaveValue('0');

  // Under an hour: MM:SS.
  await setDuration(page, '0', '30');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('00:30');

  await resetButton(page).click();
  await expect(clock(page)).toHaveText('00:00.0');
  await expect(minutesInput(page)).toHaveValue('0');
  await expect(secondsInput(page)).toHaveValue('30');

  // Just under an hour: still MM:SS.
  await setDuration(page, '59', '59');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('59:59');

  await resetButton(page).click();

  // One hour: the hours figure appears, unpadded.
  await setDuration(page, '60', '0');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('1:00:00');

  await resetButton(page).click();

  // 123 minutes: 2 hours, minutes and seconds padded.
  await setDuration(page, '123', '0');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('2:03:00');

  await resetButton(page).click();

  // Largest combination the field attributes mark (max 999 / max 59).
  await setDuration(page, '999', '59');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('16:39:59');
});

test('timer ticks down with the advancing clock and finishes at 00:00 / Time is up!', async ({ page }) => {
  test.setTimeout(90_000);
  await freezeAt(page, FROZEN);
  await openWorkspace(page);
  await setDuration(page, '1', '0');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('01:00');

  // Let time run: the next whole second shows 00:59 because the remaining
  // time is ceiled, never floored early.
  await page.clock.resume();
  await expect(clock(page)).toHaveText('00:59', { timeout: 15000 });

  // Jump to the end instant and past it. The finish branch fires on the
  // next animation frame; if fastForward alone does not drive that frame in
  // some engine, resuming real advancement fires it instead.
  await page.clock.pauseAt(new Date('2026-05-20T12:01:00Z'));
  await page.clock.fastForward(1000);
  try {
    await expect(clock(page)).toHaveText('00:00', { timeout: 3000 });
  } catch {
    await page.clock.resume();
    await expect(clock(page)).toHaveText('00:00', { timeout: 15000 });
  }
  await expect(status(page)).toHaveText('Time is up!');
});

test('timer refuses a zero total duration and counts an empty field as zero', async ({ page }) => {
  await freezeAt(page, FROZEN);
  await openWorkspace(page);

  // Both fields zero: the start branch refuses before starting anything.
  await setDuration(page, '0', '0');
  await startButton(page).click();
  await expect(status(page)).toHaveText(ZERO_ERROR);
  await expect(clock(page)).toHaveText('00:00.0');

  // Both fields empty take the same branch (`value || 0` per field).
  await setDuration(page, '', '');
  await startButton(page).click();
  await expect(status(page)).toHaveText(ZERO_ERROR);
  await expect(clock(page)).toHaveText('00:00.0');

  // One empty field counts as 0; the other field alone runs.
  await setDuration(page, '', '30');
  await startButton(page).click();
  await expect(status(page)).toHaveText('Timer running.');
  await expect(clock(page)).toHaveText('00:30');
});

test('timer pause freezes the display, Start after Pause restarts the full entered duration, Reset restores 00:00.0', async ({ page }) => {
  test.setTimeout(90_000);
  await freezeAt(page, FROZEN);
  await openWorkspace(page);
  await setDuration(page, '1', '0');
  await startButton(page).click();
  await expect(clock(page)).toHaveText('01:00');

  // Ten seconds elapse: the end-instant arithmetic shows 00:50.
  await page.clock.fastForward(10_000);
  try {
    await expect(clock(page)).toHaveText('00:50', { timeout: 3000 });
  } catch {
    await page.clock.resume();
    await expect(clock(page)).toHaveText('00:50', { timeout: 15000 });
  }

  // Pause freezes the drawn numbers and reads Paused.
  await pauseButton(page).click();
  await expect(status(page)).toHaveText('Paused.');
  const frozenText = await clock(page).textContent();
  await page.waitForTimeout(1300);
  expect(await clock(page).textContent()).toBe(frozenText);

  // Freeze the timeline well past the original end, then press Start Timer
  // with the fields unchanged. The not-running branch re-reads the fields,
  // so the clock restarts at the full 01:00 instead of banking the frozen
  // remaining reading.
  try {
    await page.clock.pauseAt(new Date('2026-05-20T12:02:00Z'));
  } catch {
    // Already advancing (fallback path above): the synchronous first frame
    // after Start still draws the full entered duration, so continue.
  }
  await startButton(page).click();
  await expect(status(page)).toHaveText('Timer running.');
  await expect(clock(page)).toHaveText('01:00', { timeout: 15000 });
  expect(frozenText).not.toBe('01:00');

  // Reset restores the resting clock and status and leaves the fields put.
  await resetButton(page).click();
  await expect(status(page)).toHaveText('Reset.');
  await expect(clock(page)).toHaveText('00:00.0');
  await expect(minutesInput(page)).toHaveValue('1');
  await expect(secondsInput(page)).toHaveValue('0');
});

test('timer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for timer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/timer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tm-section')).toHaveCount(0);
});
