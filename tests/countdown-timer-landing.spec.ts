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

// The countdown has no download, embed code or copyable result: its output
// is the live clock text in TimerStudio.astro (fmtDur) plus the status line.
// The replay tests hold the page clock at a fixed instant and set the target
// a whole number of minutes later (formatted with the page's local getters,
// so the gap is exact in any zone), then assert the exact clock text the
// first Start Timer frame draws. Those values replicate fmtDur in
// .scratch/countdown-timer-probe/probe.mjs (21 cases, including the exact-now
// refusal and the 90.4s ceiling).
const ROUTE = '/utilities-tools/countdown-timer/';
const FROZEN = '2026-05-20T12:00:00Z';
const EMPTY_ERROR = 'Pick a date and time first.';
const PAST_ERROR = 'That time is already past — choose a future time.';

const clock = (page: Page) => page.locator('#studio-countdown-timer [data-clock]');
const status = (page: Page) => page.locator('#studio-countdown-timer [data-status]');
const targetInput = (page: Page) => page.locator('#studio-countdown-timer input[data-target]');
const startButton = (page: Page) => page.locator('#studio-countdown-timer [data-action="start"]');

// The workspace Ends at field is hidden on the landing stage until the
// studio opens, so open the stage first and wait for the field to show.
// Attribute locators avoid collisions with guide text quoting the labels.
async function openWorkspace(page: Page) {
  await page.locator('[data-studio-launch]').click();
  await expect(targetInput(page)).toBeVisible({ timeout: 15000 });
}

// Local datetime-local string (minute precision) for now + offset, built
// with the page's own local getters. With the clock frozen on a whole
// minute the dropped seconds are zero, so the parsed target is exact.
function localTargetString(page: Page, offsetMs: number) {
  return page.evaluate((off: number) => {
    const d = new Date(Date.now() + off);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }, offsetMs);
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

test('countdown-timer landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/countdown-timer/');
});

test('countdown-timer replay with the clock frozen: exact first-frame displays for fixed gaps', async ({ page }) => {
  test.setTimeout(90_000);
  await freezeAt(page, FROZEN);
  await openWorkspace(page);
  await expect(clock(page)).toHaveText('00:00.0');
  await expect(status(page)).toHaveText('Ready.');

  // 2 hours 3 minutes ahead: hours unpadded, minutes/seconds padded.
  const twoHours = await localTargetString(page, (2 * 60 + 3) * 60_000);
  await targetInput(page).fill(twoHours);
  await startButton(page).click();
  await expect(clock(page)).toHaveText('2:03:00');
  await expect(status(page)).toContainText('Counting down to ');

  // Reset restores the resting clock and status but leaves Ends at untouched.
  await page.locator('#studio-countdown-timer [data-action="reset"]').click();
  await expect(clock(page)).toHaveText('00:00.0');
  await expect(status(page)).toHaveText('Reset.');
  await expect(targetInput(page)).toHaveValue(twoHours);

  // 26 hours ahead: no days figure, the span folds into total hours.
  await targetInput(page).fill(await localTargetString(page, 26 * 3_600_000));
  await startButton(page).click();
  await expect(clock(page)).toHaveText('26:00:00');
  await expect(status(page)).toContainText('Counting down to ');

  await page.locator('#studio-countdown-timer [data-action="reset"]').click();
  await expect(clock(page)).toHaveText('00:00.0');

  // One minute ahead: under an hour, MM:SS.
  await targetInput(page).fill(await localTargetString(page, 60_000));
  await startButton(page).click();
  await expect(clock(page)).toHaveText('01:00');

  await page.locator('#studio-countdown-timer [data-action="reset"]').click();
  await expect(clock(page)).toHaveText('00:00.0');

  // Ten days ahead: 240 total hours.
  await targetInput(page).fill(await localTargetString(page, 10 * 86_400_000));
  await startButton(page).click();
  await expect(clock(page)).toHaveText('240:00:00');
});

test('countdown-timer ticks down with the advancing clock and finishes at 00:00 / Time is up!', async ({ page }) => {
  test.setTimeout(90_000);
  await freezeAt(page, FROZEN);
  await openWorkspace(page);
  await targetInput(page).fill(await localTargetString(page, 60_000));
  await startButton(page).click();
  await expect(clock(page)).toHaveText('01:00');

  // Let real (fake-clock) time run: the next whole second shows 00:59
  // because remaining time is ceiled, never floored early.
  await page.clock.resume();
  await expect(clock(page)).toHaveText('00:59', { timeout: 15000 });

  // Jump to the target instant and past it. The finish branch fires on the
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

test('countdown-timer refuses an empty target and a target at or before now', async ({ page }) => {
  await freezeAt(page, FROZEN);
  await openWorkspace(page);

  await startButton(page).click();
  await expect(status(page)).toHaveText(EMPTY_ERROR);
  await expect(clock(page)).toHaveText('00:00.0');

  // Exactly now: the start branch refuses endStamp <= Date.now().
  await targetInput(page).fill(await localTargetString(page, 0));
  await startButton(page).click();
  await expect(status(page)).toHaveText(PAST_ERROR);
  await expect(clock(page)).toHaveText('00:00.0');

  // One minute in the past takes the same branch.
  await targetInput(page).fill(await localTargetString(page, -60_000));
  await startButton(page).click();
  await expect(status(page)).toHaveText(PAST_ERROR);
  await expect(clock(page)).toHaveText('00:00.0');
});

test('countdown-timer pause freezes the displayed numbers, reset restores 00:00.0, restart recomputes from the target', async ({ page }) => {
  test.setTimeout(90_000);
  // Advancing clock: exact values depend on elapsed real time, so this test
  // asserts structure and frozen-display equality rather than a fixed text.
  await installFrozenClock(page, FROZEN);
  await page.goto(ROUTE);
  await openWorkspace(page);
  await targetInput(page).fill(await localTargetString(page, 3_600_000));
  await startButton(page).click();
  await expect(status(page)).toContainText('Counting down to ');
  await expect(clock(page)).toHaveText(/^\d{2}:\d{2}(:\d{2})?$/, { timeout: 15000 });

  await page.locator('#studio-countdown-timer [data-action="pause"]').click();
  await expect(status(page)).toHaveText('Paused.');
  const frozenText = await clock(page).textContent();
  await page.waitForTimeout(1300);
  expect(await clock(page).textContent()).toBe(frozenText);

  await page.locator('#studio-countdown-timer [data-action="reset"]').click();
  await expect(status(page)).toHaveText('Reset.');
  await expect(clock(page)).toHaveText('00:00.0');

  // Restarting re-reads the same absolute target and recomputes from now,
  // so the paused interval has already elapsed from the remaining time.
  await startButton(page).click();
  await expect(status(page)).toContainText('Counting down to ');
  await expect(clock(page)).toHaveText(/^\d{2}:\d{2}(:\d{2})?$/, { timeout: 15000 });
});

test('countdown-timer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for countdown-timer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/countdown-timer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ct-section')).toHaveCount(0);
});
