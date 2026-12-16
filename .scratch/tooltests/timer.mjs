export default async function run(t) {
  const { page } = t;
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/timer/i.test(heading), `page heading mentions Timer: ${heading}`);

  const studio = page.locator('#studio-timer');
  t.assert(await studio.count() === 1, 'timer studio present (#studio-timer)');

  const mins = page.locator('#studio-timer [data-minutes]');
  const secs = page.locator('#studio-timer [data-seconds]');
  t.assert(await mins.count() === 1, 'Minutes input present');
  t.assert(await secs.count() === 1, 'Seconds input present');
  const startBtn = page.getByRole('button', { name: /start timer/i });
  t.assert(await startBtn.count() >= 1, 'Start Timer button present');
  t.assert(await page.getByRole('button', { name: /^pause$/i }).count() >= 1, 'Pause button present');
  t.assert(await page.getByRole('button', { name: /^reset$/i }).count() >= 1, 'Reset button present');

  const getClock = async () => page.evaluate(() => {
    const el = document.querySelector('#studio-timer [data-clock]');
    return el ? (el.textContent || '').trim() : '';
  });
  const getStatus = async () => page.evaluate(() => {
    const el = document.querySelector('#studio-timer [data-status]');
    return el ? (el.textContent || '').trim() : '';
  });
  const parseClock = (s) => {
    const m = /^(\d+):(\d{2})(?:\.(\d))?$/.exec(String(s).trim());
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 10 : 0);
  };

  t.note(`initial clock=${await getClock()} status=${await getStatus()} mins=${await mins.inputValue().catch(() => '?')}`);

  // PRIMARY custom action: set a short distinctive duration 0 min 7 sec (default is 5:00)
  await mins.fill('0');
  await secs.fill('7');
  t.assert((await mins.inputValue()) === '0', 'custom Minutes=0 set');
  t.assert((await secs.inputValue()) === '7', 'custom Seconds=7 set');

  await t.clickButton(/start timer/i);

  // Poll until clock shows our 7s duration (00:07/00:06) and status is running — not the 5:00 default
  let clock = '';
  let status = '';
  for (let i = 0; i < 20; i++) {
    clock = await getClock();
    status = await getStatus();
    if (/timer running/i.test(status) && /^00:0[67]$/.test(clock)) break;
    await page.waitForTimeout(200);
  }
  t.note(`after start clock=${clock} status=${status}`);
  t.assert(/timer running/i.test(status), `status is "Timer running." after Start (got: ${status})`);
  t.assert(/^00:0[67]$/.test(clock), `clock shows custom 7s duration, not default 05:00 (got: ${clock})`);

  const before = parseClock(clock);
  await page.waitForTimeout(1300);
  const afterTick = await getClock();
  const after = parseClock(afterTick);
  t.note(`clock decremented: ${clock} -> ${afterTick}`);
  t.assert(before !== null && after !== null && after < before, `clock counts down (${clock} -> ${afterTick})`);

  // Pause: status Paused and clock frozen
  await t.clickButton(/pause/i);
  await page.waitForTimeout(300);
  const pausedStatus = await getStatus();
  const pausedClock1 = await getClock();
  t.assert(/paused/i.test(pausedStatus), `status is Paused after Pause (got: ${pausedStatus})`);
  await page.waitForTimeout(1200);
  const pausedClock2 = await getClock();
  t.note(`paused clock frozen: ${pausedClock1} -> ${pausedClock2}`);
  t.assert(pausedClock1 === pausedClock2 && pausedClock1 !== '', `clock frozen while paused (${pausedClock1} == ${pausedClock2})`);

  // Reset: clock 00:00.0, status Reset.
  await t.clickButton(/reset/i);
  await page.waitForTimeout(300);
  const resetClock = await getClock();
  const resetStatus = await getStatus();
  t.note(`after reset clock=${resetClock} status=${resetStatus}`);
  t.assert(resetClock === '00:00.0', `clock reset to 00:00.0 (got: ${resetClock})`);
  t.assert(/reset/i.test(resetStatus), `status is Reset. after Reset (got: ${resetStatus})`);

  // Finish flow with a fresh custom 2-second timer
  await mins.fill('0');
  await secs.fill('2');
  await t.clickButton(/start timer/i);
  let finishStatus = '';
  let finishClock = '';
  for (let i = 0; i < 30; i++) {
    finishStatus = await getStatus();
    finishClock = await getClock();
    if (/time is up/i.test(finishStatus)) break;
    await page.waitForTimeout(250);
  }
  t.note(`finish clock=${finishClock} status=${finishStatus}`);
  t.assert(/time is up/i.test(finishStatus), `2s custom timer finishes with "Time is up!" (got: ${finishStatus})`);
  t.assert(finishClock === '00:00', `clock shows 00:00 at finish (got: ${finishClock})`);
}
